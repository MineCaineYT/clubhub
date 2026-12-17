begin;
-- Null means the group accepts all school grades (7–11).
create or replace function clubhub.group_grades(course_id text)
returns int[] language sql immutable set search_path='' as $$
 select case
   when course_id in ('school-english-1','school-kyrgyz-1','school-kyrgyz-2') then array[7,8]
   when course_id in ('school-english-2','school-english-3','school-kyrgyz-3','school-chemistry-4') then array[9]
   when course_id in ('school-chemistry-1','school-chemistry-2') then array[7]
   when course_id='school-chemistry-3' then array[8]
 end
$$;
revoke all on function clubhub.group_grades(text) from public,anon,authenticated;

create or replace function clubhub.course_list() returns jsonb
language sql stable set search_path='' as $$
 select coalesce(jsonb_agg(info || jsonb_build_object(
   'id',id,'cover',cover_id,'archived',archived,'grades',clubhub.group_grades(id)
 ) order by position),'[]'::jsonb)
 from clubhub.courses
$$;

create or replace function clubhub.validate_group_grade() returns trigger
language plpgsql set search_path='' as $$
declare allowed int[] := clubhub.group_grades(new.club);
begin
 if allowed is not null and not coalesce(substring(new.grade from '^[0-9]+')::int = any(allowed),false)
 then raise sqlstate 'PT409' using message='group_grade_mismatch'; end if;
 return new;
end $$;
revoke all on function clubhub.validate_group_grade() from public,anon,authenticated;
drop trigger if exists check_group_grade on clubhub.applications;
create trigger check_group_grade before insert or update of grade,club on clubhub.applications
 for each row execute function clubhub.validate_group_grade();
commit;
