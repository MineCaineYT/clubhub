create table clubhub.directory_consent(
 pupil text primary key,
 recorded_at timestamptz not null default now()
);
alter table clubhub.directory_consent enable row level security;
revoke all on clubhub.directory_consent from public,anon,authenticated;
create function public.clubhub_directory_visibility(access_key text,student_id uuid,visible boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare who text;
begin
 if not exists(select from clubhub.sessions where fingerprint=sha256(convert_to(access_key,'UTF8')) and expires>now()) then raise insufficient_privilege; end if;
 select pupil into strict who from clubhub.applications where id=student_id and status='approved';
 if visible then
  insert into clubhub.directory_consent(pupil) values(who) on conflict(pupil) do nothing;
 else
  delete from clubhub.directory_consent where pupil=who;
 end if;
 return jsonb_build_object('visible',visible);
end $$;

create function clubhub.clean_name(input text) returns text language sql immutable strict set search_path='' as $$
 select replace(lower(trim(regexp_replace(normalize(input,NFC),'[[:space:]]+',' ','g'))),'ё','е')
$$;

create function public.clubhub_directory(full_name text)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare term text;
begin
 if full_name is null or length(full_name)>120 then return '[]'::jsonb;end if;
 term:=clubhub.clean_name(full_name);
 if position(' ' in term)=0 then return '[]'::jsonb;end if;
 return (select coalesce(jsonb_agg(row_data order by row_data->>'grade'),'[]'::jsonb) from (
  select jsonb_build_object('name',min(a.first_name),'surname',min(a.last_name),'grade',min(a.grade),
   'clubs',jsonb_agg(c.info->'title' order by c.position)) row_data
  from clubhub.applications a join clubhub.directory_consent d on a.pupil=d.pupil
  join clubhub.courses c on c.id=a.club and not c.archived
  where a.status='approved' and term in (clubhub.clean_name(a.first_name||' '||a.last_name),clubhub.clean_name(a.last_name||' '||a.first_name))
  group by a.pupil limit 30
 ) q);
end $$;
revoke all on function clubhub.clean_name(text),public.clubhub_directory(text),public.clubhub_directory_visibility(text,uuid,boolean) from public,anon,authenticated;
grant execute on function public.clubhub_directory(text),public.clubhub_directory_visibility(text,uuid,boolean) to anon,authenticated;
create or replace function public.clubhub_admin(access_key text, expected bigint default null, payload jsonb default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare version bigint; expiry timestamptz; settings jsonb; s jsonb;
begin
 select expires into expiry from clubhub.sessions where fingerprint=sha256(convert_to(access_key,'UTF8')) and expires>now();
 if not found then raise insufficient_privilege;end if;
 if payload is not null then
  select data,revision into settings,version from clubhub.state where id=1 for update;
  if expected is distinct from version then raise sqlstate 'PT409' using message='conflict';end if;
  s:=payload->'schedule';
  if jsonb_typeof(s) is distinct from 'object' or jsonb_typeof(payload->'contacts') is distinct from 'array' or jsonb_typeof(payload->'accounts') is distinct from 'array'
   or exists(select from jsonb_object_keys(settings->'schedule') k where not s ? k)
   or exists(select from jsonb_each(s) where not (settings->'schedule') ? key or not coalesce(
    (value->>'days')::int between 1 and 127 and (value->>'capacity')::int between 1 and 500
    and value->>'start' ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' and value->>'end' ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
    and value->>'start'<value->>'end',false))
  then raise exception 'invalid'; end if;
  perform clubhub.check_places(s);
  update clubhub.state set data=jsonb_build_object('schedule',s,'contacts',payload->'contacts','accounts',payload->'accounts'),revision=revision+1 where id=1 returning revision into version;
  return jsonb_build_object('revision',version);
 end if;
 return (select jsonb_build_object('revision',revision,'expires',expiry,'data',data || jsonb_build_object(
 'courses',clubhub.course_list(),'queue',coalesce((select jsonb_agg(jsonb_build_object('id',id,'name',first_name,'surname',last_name,'grade',grade,'club',club,'kind','join','status',status) order by submitted) from clubhub.applications where status='pending'),'[]'::jsonb),
 'students',coalesce((select jsonb_agg(x) from (select min(id::text) id,min(first_name) name,min(last_name) surname,min(grade) grade,jsonb_agg(club) clubs, bool_or(pupil in (select pupil from clubhub.directory_consent)) as visible from clubhub.applications where status='approved' group by pupil) x),'[]'::jsonb)
 )) from clubhub.state where id=1);
end $$;
