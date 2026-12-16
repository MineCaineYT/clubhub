create function public.clubhub_family(full_name text, codes uuid[])
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare term text;
begin
 if full_name is null or length(full_name)>120 then return '[]'::jsonb; end if;
 term:=clubhub.clean_name(full_name);
 if position(' ' in term)=0 then return '[]'::jsonb; end if;
 return (select coalesce(jsonb_agg(details order by details->>'grade'),'[]'::jsonb) from (
  select jsonb_build_object('name',min(a.first_name),'surname',min(a.last_name),'grade',min(a.grade),
    'clubs',jsonb_agg(c.info->'title' order by c.position)) details
  from clubhub.applications a join clubhub.courses c on c.id=a.club and not c.archived
  where a.status='approved' and (a.receipt=any(codes[1:50]) or a.directory_allowed)
    and term in (clubhub.clean_name(a.first_name||' '||a.last_name),clubhub.clean_name(a.last_name||' '||a.first_name))
  group by a.pupil limit 50
 ) q);
end $$;
revoke all on function public.clubhub_family(text,uuid[]) from public,anon,authenticated;
grant execute on function public.clubhub_family(text,uuid[]) to anon,authenticated;
