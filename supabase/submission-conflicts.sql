begin;
-- Both submission RPCs lock this same state row. Hold it through the insert so
-- two simultaneous submissions cannot both pass the schedule check.
create or replace function clubhub.guard_submission_schedule()
returns trigger language plpgsql set search_path='' as $$
declare
  slots jsonb;
  wanted jsonb;
  conflict jsonb;
begin
  select data->'schedule' into strict slots from clubhub.state where id=1 for update;
  wanted := slots->new.club;
  select case when a.directory_allowed then jsonb_build_object(
      'title', c.info->'title',
      'days', (wanted->>'days')::int & (slots->a.club->>'days')::int,
      'start', greatest(wanted->>'start',slots->a.club->>'start'),
      'end', least(wanted->>'end',slots->a.club->>'end'),
      'pending', a.status='pending'
    ) else '{}'::jsonb end
    into conflict
    from clubhub.applications a
    join clubhub.courses c on c.id=a.club and not c.archived
    where a.pupil=new.pupil and a.club<>new.club
      and a.status in ('pending','approved')
      and ((wanted->>'days')::int & (slots->a.club->>'days')::int)<>0
      and wanted->>'start' < slots->a.club->>'end'
      and slots->a.club->>'start' < wanted->>'end'
    order by a.status, a.submitted, a.id limit 1;
  if found then
    raise sqlstate 'PT409' using message='schedule_conflict', detail=conflict::text;
  end if;
  return new;
end $$;
revoke all on function clubhub.guard_submission_schedule() from public,anon,authenticated;
drop trigger if exists guard_submission_schedule on clubhub.applications;
create trigger guard_submission_schedule before insert on clubhub.applications
  for each row when (new.status in ('pending','approved'))
  execute function clubhub.guard_submission_schedule();
commit;
