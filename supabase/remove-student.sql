begin;
alter table clubhub.applications add column if not exists removed_at timestamptz;

create or replace function public.clubhub_remove_student(access_key text, student_id uuid, target text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare identity_key text;
begin
 if not exists(select 1 from clubhub.sessions
   where fingerprint=sha256(convert_to(access_key,'UTF8')) and expires>now())
 then raise insufficient_privilege; end if;

 -- Serialize with enrollment and review. The admin directory uses one
 -- representative application UUID per pupil, not one per enrollment.
 perform 1 from clubhub.state where id=1 for update;
 select pupil into identity_key from clubhub.applications
 where id=student_id and status='approved';
 if not found then return jsonb_build_object('error','stale'); end if;

 -- Keep the receipt and allow reapplication under the existing unique index.
 update clubhub.applications set status='rejected', removed_at=now()
 where pupil=identity_key and club=target and status='approved';
 if not found then return jsonb_build_object('error','stale'); end if;
 return jsonb_build_object('ok',true);
end $$;
revoke all on function public.clubhub_remove_student(text,uuid,text) from public;
grant execute on function public.clubhub_remove_student(text,uuid,text) to anon,authenticated;

create or replace function public.clubhub_status(codes uuid[]) returns jsonb
language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('club',club,
 'status',case when removed_at is not null then 'removed' else status end,
 'receipt',receipt,'submitted',submitted) order by submitted desc),'[]'::jsonb)
 from clubhub.applications where receipt=any(codes[1:50])
$$;
create or replace function public.clubhub_recent_applications()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'name', a.first_name, 'surname', a.last_name,
    'club', a.club, 'status', a.status
  ) order by a.submitted desc, a.id desc), '[]'::jsonb)
  from (
    select id, submitted, first_name, last_name, club, case when removed_at is not null then 'removed' else status end as status
    from clubhub.applications
    order by submitted desc, id desc
    limit 50
  ) a
$$;
revoke all on function public.clubhub_recent_applications() from public;
grant execute on function public.clubhub_recent_applications() to anon, authenticated;
notify pgrst, 'reload schema';
commit;
