create or replace function public.clubhub_teacher_contact(target text)
returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce((
   select jsonb_strip_nulls(jsonb_build_object(
     'phone', case when entry->>'phone' ~ '^[+][1-9][0-9]{6,14}$' then entry->>'phone' end,
     'whatsapp', case when entry->>'whatsapp' ~ '^[+][1-9][0-9]{6,14}$' then entry->>'whatsapp' end
   ))
   from clubhub.state s
   cross join lateral jsonb_array_elements(s.data->'contacts') entry
   join clubhub.courses c on c.id = entry->>'id'
   where s.id = 1 and c.id = target and c.id <> 'admin' and not c.archived
   limit 1
 ), '{}'::jsonb)
$$;
revoke all on function public.clubhub_teacher_contact(text) from public;
grant execute on function public.clubhub_teacher_contact(text) to anon,authenticated;
notify pgrst, 'reload schema';
