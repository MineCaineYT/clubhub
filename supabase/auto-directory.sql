alter table clubhub.applications add column directory_allowed boolean not null default false;
update clubhub.applications a set directory_allowed=true where status='approved' and exists(select from clubhub.directory_consent d where a.pupil=d.pupil);
revoke execute on function public.clubhub_directory_visibility(text,uuid,boolean) from public,anon,authenticated;
create or replace function public.clubhub_submit(target text, given_name text, family_name text, school_class text, code uuid, publish boolean) returns jsonb
language plpgsql security definer set search_path='' as $$
declare schedule jsonb; identity_key text;
begin
 given_name:=regexp_replace(trim(given_name),' +',' ','g');
 family_name:=regexp_replace(trim(family_name),' +',' ','g');
 school_class:=upper(replace(trim(school_class),' ',''));
 if not coalesce(given_name ~ '^[A-Za-zА-Яа-яЁёҮүҢңӨө][A-Za-zА-Яа-яЁёҮүҢңӨө ''’-]{0,49}$'
 and family_name ~ '^[A-Za-zА-Яа-яЁёҮүҢңӨө][A-Za-zА-Яа-яЁёҮүҢңӨө ''’-]{0,49}$'
 and school_class ~ '^([1-9]|1[0-2])[A-ZА-ЯЁҮҢӨ]?$' and code is not null,false)
 then return jsonb_build_object('error','invalid');end if;
 identity_key:=lower(given_name||'|'||family_name||'|'||school_class);
 select data->'schedule' into schedule from clubhub.state where id=1 for update;
 if target is null or not schedule ? target or not exists(select from clubhub.courses where id=target and not archived) then return jsonb_build_object('error','invalid');end if;
 if exists(select from clubhub.applications a where a.receipt=code and a.club=target and a.pupil=identity_key)
 then return jsonb_build_object('ok',true); end if;
 if (select count(*) from clubhub.applications a where a.club=target and a.status='approved') >= (schedule->target->>'capacity')::int
 then return jsonb_build_object('error','full');end if;
 if exists(select from clubhub.applications a where a.pupil=identity_key and a.club=target and a.status<>'rejected')
 then return jsonb_build_object('error','duplicate');end if;
 if (select count(*) from clubhub.applications where pupil=identity_key and submitted>now()-interval '1 hour')>=12 then return jsonb_build_object('error','limit');end if;
 insert into clubhub.applications(receipt,club,first_name,last_name,grade,pupil,directory_allowed) values(code,target,given_name,family_name,school_class,identity_key,coalesce(publish,false));
 return jsonb_build_object('ok',true);
end $$;


revoke all on function public.clubhub_submit(text,text,text,text,uuid,boolean) from public,anon,authenticated;
grant execute on function public.clubhub_submit(text,text,text,text,uuid,boolean) to anon,authenticated;
create or replace function public.clubhub_directory(full_name text)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare term text;
begin
 if full_name is null or length(full_name)>120 then return '[]'::jsonb;end if;
 term:=clubhub.clean_name(full_name);
 if position(' ' in term)=0 then return '[]'::jsonb;end if;
 return (select coalesce(jsonb_agg(row_data order by row_data->>'grade'),'[]'::jsonb) from (
  select jsonb_build_object('name',min(a.first_name),'surname',min(a.last_name),'grade',min(a.grade),
   'clubs',jsonb_agg(c.info->'title' order by c.position)) row_data
  from clubhub.applications a
  join clubhub.courses c on c.id=a.club and not c.archived
  where a.status='approved' and a.directory_allowed and term in (clubhub.clean_name(a.first_name||' '||a.last_name),clubhub.clean_name(a.last_name||' '||a.first_name))
  group by a.pupil limit 30
 ) q);
end $$;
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
 'students',coalesce((select jsonb_agg(x) from (select min(id::text) id,min(first_name) name,min(last_name) surname,min(grade) grade,jsonb_agg(club) clubs from clubhub.applications where status='approved' group by pupil) x),'[]'::jsonb)
 )) from clubhub.state where id=1);
end $$;
