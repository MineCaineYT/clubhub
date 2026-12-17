begin;
-- Categories are independent of individual courses and survive archiving.
create table if not exists clubhub.custom_categories(
 id uuid primary key default gen_random_uuid(),
 ru text not null, ky text not null
);
alter table clubhub.custom_categories enable row level security;
revoke all on clubhub.custom_categories from public,anon,authenticated;
create unique index if not exists category_ru_unique on clubhub.custom_categories(lower(ru));

create or replace function public.clubhub_add_category(access_key text, label_ru text, label_ky text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare item clubhub.custom_categories;
begin
 if not exists(select from clubhub.sessions where fingerprint=sha256(convert_to(access_key,'UTF8')) and expires>now())
 then raise insufficient_privilege;end if;
 label_ru:=regexp_replace(btrim(label_ru),'[[:space:]]+',' ','g');
 label_ky:=coalesce(nullif(regexp_replace(btrim(label_ky),'[[:space:]]+',' ','g'),''),label_ru);
 if not coalesce(length(label_ru) between 1 and 48 and length(label_ky) between 1 and 48,false)
 then raise sqlstate 'PT400' using message='invalid_category';end if;
 insert into clubhub.custom_categories(ru,ky) values(label_ru,label_ky)
 on conflict do nothing returning * into item;
 if not found then select * into strict item from clubhub.custom_categories where lower(ru)=lower(label_ru);end if;
 return to_jsonb(item);
end $$;
create or replace function public.clubhub_catalog() returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('revision',revision,'data',jsonb_build_object(
 'categories',coalesce((select jsonb_agg(to_jsonb(k) order by k.ru) from clubhub.custom_categories k),'[]'::jsonb),
 'courses',clubhub.course_list(),'schedule',data->'schedule','counts',coalesce((select jsonb_object_agg(club,n) from
 (select club,count(*) n from clubhub.applications where status='approved' group by club) q),'{}'::jsonb)))
 from clubhub.state where id=1
$$;

-- Reset only the public feed. Existing decisions, receipts and places stay intact.
alter table clubhub.applications add column if not exists history_hidden boolean not null default false;
alter table clubhub.applications add column if not exists removed_at timestamptz;
create or replace function public.clubhub_clear_history(access_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if not exists(select from clubhub.sessions where fingerprint=sha256(convert_to(access_key,'UTF8')) and expires>now())
 then raise insufficient_privilege;end if;
 perform 1 from clubhub.state where id=1 for update;
 update clubhub.applications set history_hidden=true where not history_hidden;
 return jsonb_build_object('ok',true);
end $$;
revoke all on function public.clubhub_clear_history(text),public.clubhub_add_category(text,text,text) from public,anon,authenticated;
grant execute on function public.clubhub_clear_history(text),public.clubhub_add_category(text,text,text) to anon,authenticated;
create or replace function public.clubhub_recent_applications()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'name', a.first_name, 'surname', a.last_name,
    'club', a.club, 'status', a.status
  ) order by a.submitted desc, a.id desc), '[]'::jsonb)
  from (
    select id, submitted, first_name, last_name, club, case when removed_at is not null then 'removed' else status end as status
    from clubhub.applications where not history_hidden
    order by submitted desc, id desc
    limit 50
  ) a
$$;
revoke all on function public.clubhub_recent_applications() from public;
grant execute on function public.clubhub_recent_applications() to anon, authenticated;

-- Evaluate course metadata and time together after both writes complete.
create or replace function clubhub.check_teacher_slot(course_key text, slots jsonb)
returns void language plpgsql set search_path='' as $$
declare instructor text;
begin
 select info->>'teacher' into instructor from clubhub.courses where id=course_key and not archived;
 if not found then return; end if;
 if not coalesce(instructor ~ '^[А-Яа-яЁёҮүҢңӨө]+([ ’''-][А-Яа-яЁёҮүҢңӨө]+)*$',false)
 then raise sqlstate 'PT400' using message='invalid_teacher'; end if;
 if exists(select 1 from clubhub.courses c
   where c.id<>course_key and not c.archived
   and lower(regexp_replace(btrim(c.info->>'teacher'),'[[:space:]]+',' ','g'))=lower(instructor)
   and ((slots->course_key->>'days')::int & (slots->c.id->>'days')::int)<>0
   and slots->course_key->>'start'<slots->c.id->>'end'
   and slots->c.id->>'start'<slots->course_key->>'end')
 then raise sqlstate 'PT409' using message='teacher_conflict'; end if;
end $$;
create or replace function clubhub.teacher_guard()
returns trigger language plpgsql security definer set search_path='' as $$
declare slot record; prior jsonb;
begin
 if tg_table_name='courses' then
   perform clubhub.check_teacher_slot(new.id,(select data->'schedule' from clubhub.state where id=1));
 else
   for slot in select * from jsonb_each(new.data->'schedule') loop
     prior:=old.data->'schedule'->slot.key;
     if (prior->'days',prior->'start',prior->'end') is distinct from
        (slot.value->'days',slot.value->'start',slot.value->'end') then
       perform clubhub.check_teacher_slot(slot.key,new.data->'schedule');
     end if;
   end loop;
 end if;
 return null;
end $$;
revoke all on function clubhub.teacher_guard(),clubhub.check_teacher_slot(text,jsonb) from public,anon,authenticated;
drop trigger if exists teacher_course_guard on clubhub.courses;
create constraint trigger teacher_course_guard after insert or update of info,archived on clubhub.courses
deferrable initially deferred for each row execute function clubhub.teacher_guard();
drop trigger if exists teacher_schedule_guard on clubhub.state;
create trigger teacher_schedule_guard after update of data on clubhub.state
for each row execute function clubhub.teacher_guard();
notify pgrst, 'reload schema';
commit;
