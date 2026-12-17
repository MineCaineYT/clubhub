begin;

-- One row per subject, including its archived and future groups.
create table clubhub.subject_terms (
 subject_key text primary key,
 amount integer not null check (amount between 0 and 999999999),
 period text not null check (period in ('quarter','month','year','lesson','course')),
 note_ru text not null check (length(note_ru)<=1600),
 note_ky text not null check (length(note_ky)<=1600)
);
alter table clubhub.subject_terms enable row level security;
revoke all on clubhub.subject_terms from public,anon,authenticated;

insert into clubhub.subject_terms
 select distinct subject_key,case when subject_key='school-arab' then 1000 else 0 end,'quarter',
 'За каждый пропуск без уважительной причины — штраф 200 сом.',
 'Себепсиз калтырылган ар бир сабак үчүн 200 сом айып пул салынат.'
 from clubhub.courses;

create or replace function clubhub.course_list() returns jsonb
language sql stable set search_path='' as $$
 select coalesce(jsonb_agg(c.info || jsonb_build_object(
   'id',c.id,'cover',c.cover_id,'archived',c.archived,'grades',c.grade_levels,
   'subjectKey',c.subject_key,'groupNumber',c.group_number,
   'terms',case when t.subject_key is not null then jsonb_build_object(
     'amount',t.amount,'period',t.period,'note',jsonb_build_object('ru',t.note_ru,'ky',t.note_ky)) end
 ) order by c.position),'[]'::jsonb)
 from clubhub.courses c left join clubhub.subject_terms t using(subject_key)
$$;

-- The existing save checks the admin session and locks the revision.
-- Save both parts in one transaction, only for a whole subject.
create function public.clubhub_subject(access_key text,expected bigint,operation text,course_id text,
 fields jsonb,image_data text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare spec jsonb:=fields->'terms'; result jsonb; family text;
begin
 if not coalesce((operation='subject' or (operation='create' and fields->>'parentId' is null))
     and jsonb_typeof(spec->'amount')='number'
     and spec->>'amount' ~ '^[0-9]{1,9}$'
     and spec->>'period' in ('quarter','month','year','lesson','course')
     and jsonb_typeof(spec->'note'->'ru')='string'
     and jsonb_typeof(spec->'note'->'ky')='string'
     and length(spec->'note'->>'ru')<=1600 and length(spec->'note'->>'ky')<=1600,false)
 then return jsonb_build_object('error','invalid_terms'); end if;
 result:=public.clubhub_course(access_key,expected,operation,course_id,fields-'terms',image_data);
 if result ? 'error' then return result;end if;
 select subject_key into strict family from clubhub.courses where id=result->>'id';
 insert into clubhub.subject_terms(subject_key,amount,period,note_ru,note_ky)
 values(family,(spec->>'amount')::int,spec->>'period',trim(spec->'note'->>'ru'),trim(spec->'note'->>'ky'))
 on conflict(subject_key) do update set amount=excluded.amount,period=excluded.period,
 note_ru=excluded.note_ru,note_ky=excluded.note_ky;
 return jsonb_set(result,'{courses}',clubhub.course_list());
end $$;
revoke all on function public.clubhub_subject(text,bigint,text,text,jsonb,text) from public;
grant execute on function public.clubhub_subject(text,bigint,text,text,jsonb,text) to anon,authenticated;
notify pgrst,'reload schema';
commit;
