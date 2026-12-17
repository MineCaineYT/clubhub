-- One-time migration. Keep receipts, approval decisions and all enrollments.
begin;
lock table clubhub.state in share row exclusive mode;
lock table clubhub.applications in share row exclusive mode;

create temporary table grade_plan on commit drop as
with normalized as (
 select id, pupil, grade, club, status,
   translate(upper(replace(grade,' ','')), 'АБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШ','ABCDEFGHIJKLMNOPQRSTUVWXYZ') as next_grade,
   first_name,last_name
 from clubhub.applications
)
select *, lower(first_name||'|'||last_name||'|'||next_grade) as next_pupil
from normalized where next_grade ~ '^([7-9]|10|11)[A-Z]$';

-- Leave ambiguous groups untouched instead of automatically cancelling a place.
create temporary table grade_review on commit drop as
select distinct a.next_pupil
from grade_plan a join grade_plan b on a.next_pupil=b.next_pupil and a.id<b.id
cross join (select data->'schedule' as s from clubhub.state where id=1) settings
where a.pupil<>b.pupil and (
 (a.club=b.club and a.status<>'rejected' and b.status<>'rejected')
 or (a.status='approved' and b.status='approved'
     and ((s->a.club->>'days')::int & (s->b.club->>'days')::int)<>0
     and s->a.club->>'start'<s->b.club->>'end'
     and s->b.club->>'start'<s->a.club->>'end'));

-- Older school rules require Cyrillic. Reinstall the current rule after converting
-- existing rows so historic names do not have to pass a new registration form.
drop trigger if exists school_application on clubhub.applications;
update clubhub.applications a set grade=p.next_grade,pupil=p.next_pupil
from grade_plan p where a.id=p.id and p.grade<>p.next_grade
and not exists(select from grade_review r where r.next_pupil=p.next_pupil);

create or replace function clubhub.validate_school_application()
returns trigger language plpgsql set search_path='' as $$
declare
  letters constant text := '^[А-Яа-яЁёҮүҢңӨө]+([ ’''-][А-Яа-яЁёҮүҢңӨө]+)*$';
begin
  if new.first_name !~ letters or new.last_name !~ letters
     or new.grade !~ '^([7-9]|10|11)[A-Z]$' then
    raise exception 'invalid name or grade' using errcode='PT400';
  end if;
  return new;
end $$;
create trigger school_application before insert or update of first_name,last_name,grade
on clubhub.applications for each row execute function clubhub.validate_school_application();

select count(*) filter(where p.grade<>a.grade) as converted,
       count(*) filter(where a.grade !~ '^([7-9]|10|11)[A-Z]$') as needs_review
from clubhub.applications a left join grade_plan p using(id);
commit;
