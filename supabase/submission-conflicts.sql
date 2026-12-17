begin;
-- Both submission RPCs lock this same state row. Hold it through the insert so
-- two simultaneous submissions cannot both pass the schedule check.
create or replace function clubhub.guard_submission_schedule()
returns trigger language plpgsql set search_path='' as $$
declare
  slots jsonb;
  wanted jsonb;
  conflict jsonb;
  reversed_key text := lower(new.last_name||'|'||new.first_name||'|'||new.grade);
begin
  select data->'schedule' into strict slots from clubhub.state where id=1 for update;
  wanted := slots->new.club;
  -- Allow choosing one of two pre-existing pending requests during review.
  if exists(select from clubhub.applications a
    where a.id<>new.id and a.club=new.club and a.pupil in (new.pupil,reversed_key)
      and (a.status='approved' or (tg_op='INSERT' and a.status='pending')))
  then raise sqlstate 'PT409' using message='duplicate_application'; end if;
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
    where a.pupil in (new.pupil,reversed_key) and a.club<>new.club
      and (a.status='approved' or (tg_op='INSERT' and a.status='pending'))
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
drop trigger if exists guard_approval_schedule on clubhub.applications;
create trigger guard_approval_schedule before update of status on clubhub.applications
  for each row when (new.status='approved' and old.status<>'approved')
  execute function clubhub.guard_submission_schedule();

-- For schedule edits, compare the two permutations only for changed slots.
-- This leaves unrelated changes possible even if legacy conflicts exist.
create or replace function clubhub.check_reversed_schedule()
returns trigger language plpgsql set search_path='' as $$
declare
  slots jsonb := new.data->'schedule';
  previous jsonb := old.data->'schedule';
begin
  if exists(
    select from clubhub.applications a
    join clubhub.applications b
      on b.pupil=lower(a.last_name||'|'||a.first_name||'|'||a.grade)
      and a.id<>b.id and a.club<>b.club
    join clubhub.courses c on c.id=a.club and not c.archived
    join clubhub.courses d on d.id=b.club and not d.archived
    where a.status='approved' and b.status='approved'
      and (slots->a.club->'days',slots->a.club->'start',slots->a.club->'end')
        is distinct from (previous->a.club->'days',previous->a.club->'start',previous->a.club->'end')
      and ((slots->a.club->>'days')::int & (slots->b.club->>'days')::int)<>0
      and slots->a.club->>'start'<slots->b.club->>'end'
      and slots->b.club->>'start'<slots->a.club->>'end'
  ) then raise sqlstate 'PT409' using message='schedule_conflict'; end if;
  return new;
end $$;
revoke all on function clubhub.check_reversed_schedule() from public,anon,authenticated;
drop trigger if exists check_reversed_schedule on clubhub.state;
create trigger check_reversed_schedule before update of data on clubhub.state
  for each row when (new.data->'schedule' is distinct from old.data->'schedule')
  execute function clubhub.check_reversed_schedule();
commit;
