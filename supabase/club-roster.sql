begin;
-- Families confirmed public listing for students already approved at this cutoff.
update clubhub.applications
set directory_allowed = true
where status = 'approved' and not directory_allowed
  and coalesce(decided, submitted) <= timestamptz '2026-12-16 14:50:35+00';

create or replace function public.clubhub_roster(target text)
returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object(
   'surname',a.last_name,'name',a.first_name,'grade',a.grade
 ) order by a.last_name,a.first_name,a.grade),'[]'::jsonb)
 from clubhub.applications a join clubhub.courses c on c.id=a.club
 where a.club=target and not c.archived and a.status='approved' and a.directory_allowed
$$;
revoke all on function public.clubhub_roster(text) from public;
grant execute on function public.clubhub_roster(text) to anon,authenticated;
notify pgrst, 'reload schema';
commit;
