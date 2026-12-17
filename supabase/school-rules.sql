begin;
-- Apply the new requirements only to new applications and changed schedules.
create or replace function clubhub.validate_school_application()
returns trigger language plpgsql set search_path='' as $$
declare
  letters constant text := '^[А-Яа-яЁёҮүҢңӨө]+([ ’''-][А-Яа-яЁёҮүҢңӨө]+)*$';
begin
  if new.first_name !~ letters or new.last_name !~ letters
     or new.grade !~ '^([7-9]|10|11)[А-ЯЁҮҢӨ]$' then
    raise exception 'invalid name or grade' using errcode='PT400';
  end if;
  return new;
end $$;
drop trigger if exists school_application on clubhub.applications;
create trigger school_application before insert or update of first_name,last_name,grade
on clubhub.applications for each row execute function clubhub.validate_school_application();

create or replace function clubhub.validate_school_schedule()
returns trigger language plpgsql set search_path='' as $$
declare slot record; old_slot jsonb; mask int; starts text; ends text;
begin
  for slot in select * from jsonb_each(new.data->'schedule') loop
    old_slot:=old.data->'schedule'->slot.key;
    if old_slot->'days' is not distinct from slot.value->'days'
       and old_slot->'start' is not distinct from slot.value->'start'
       and old_slot->'end' is not distinct from slot.value->'end' then continue; end if;
    mask:=(slot.value->>'days')::int;
    starts:=slot.value->>'start';
    ends:=slot.value->>'end';
    if not coalesce(mask between 1 and 15
      and starts ~ '^1[5-7]:[0-5][0-9]$' and ends ~ '^(1[5-7]:[0-5][0-9]|18:00)$'
      and starts >= (case when (mask & 1)=1 then '16:10' else '15:20' end)
      and starts < ends,false)
    then raise exception 'invalid school schedule' using errcode='PT400'; end if;
  end loop;
  return new;
end $$;
drop trigger if exists school_schedule on clubhub.state;
create trigger school_schedule before update of data on clubhub.state
for each row execute function clubhub.validate_school_schedule();
commit;
