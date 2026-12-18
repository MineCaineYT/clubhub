-- Apply after admin-tools, remove-student and the group migrations.
begin;
create or replace function public.clubhub_withdraw(ticket uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
  -- Same lock order as clubhub_review. A public name or application ID is insufficient.
  perform 1 from clubhub.state where id=1 for update;
  update clubhub.applications set status='rejected',removed_at=now(),decided=now()
   where receipt=ticket and status='pending';
  return jsonb_build_object('ok',found);
end $$;

create or replace function public.clubhub_archive_subject(access_key text, expected bigint, course_id text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  version bigint;
  family text;
  slot_id text;
  slots jsonb;
begin
  if not exists(select from clubhub.sessions where fingerprint=sha256(convert_to(access_key,'UTF8')) and expires>now())
  then raise insufficient_privilege; end if;
  select data->'schedule',revision into strict slots,version from clubhub.state where id=1 for update;
  if version is distinct from expected then return jsonb_build_object('error','stale');end if;
  select subject_key into family from clubhub.courses where id=course_id and not archived;
  if not found then return jsonb_build_object('error','missing');end if;
  for slot_id in update clubhub.courses set archived=true
      where subject_key=family and not archived returning id
  loop
    slots:=slots #- array[slot_id,'teacherContact'];
  end loop;
  update clubhub.state set data=jsonb_set(data,'{schedule}',slots),revision=revision+1
    where id=1 returning revision into version;
  return jsonb_build_object('id',course_id,'revision',version,'courses',clubhub.course_list(),'schedule',slots);
end $$;
revoke all on function public.clubhub_withdraw(uuid),public.clubhub_archive_subject(text,bigint,text) from public,anon,authenticated;
grant execute on function public.clubhub_withdraw(uuid),public.clubhub_archive_subject(text,bigint,text) to anon,authenticated;
notify pgrst,'reload schema';
commit;
