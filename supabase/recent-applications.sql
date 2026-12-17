begin;
create or replace function public.clubhub_recent_applications()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'name', a.first_name, 'surname', a.last_name,
    'club', a.club, 'status', a.status
  ) order by a.submitted desc, a.id desc), '[]'::jsonb)
  from (
    select id, submitted, first_name, last_name, club, status
    from clubhub.applications
    order by submitted desc, id desc
    limit 50
  ) a
$$;
revoke all on function public.clubhub_recent_applications() from public;
grant execute on function public.clubhub_recent_applications() to anon, authenticated;
notify pgrst, 'reload schema';
commit;

select jsonb_array_length(public.clubhub_recent_applications()) as visible_applications;
