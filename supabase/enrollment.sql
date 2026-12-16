create table clubhub.applications (
 id uuid primary key default gen_random_uuid(),
 receipt uuid unique not null,
 club text not null,
 first_name text not null, last_name text not null, grade text not null,
 pupil text not null,
 status text not null default 'pending' check(status in ('pending','approved','rejected')),
 submitted timestamptz not null default now(), decided timestamptz
);
create unique index active_application on clubhub.applications(pupil,club) where status <> 'rejected';
create index club_status on clubhub.applications(club,status);
alter table clubhub.applications enable row level security;
revoke all on clubhub.applications from public,anon,authenticated;
-- Preserve the original snapshot in a private archive.
create table clubhub.pre_enrollment as select * from clubhub.state;
alter table clubhub.pre_enrollment enable row level security;
revoke all on clubhub.pre_enrollment from public,anon,authenticated;
update clubhub.state set revision=revision+1,data=jsonb_build_object(
 'contacts',data->'contacts','accounts',coalesce((select jsonb_agg(x) from jsonb_array_elements(data->'accounts') x where x->>'id' not in ('a','b','c')),'[]'::jsonb),
 'schedule','{"table":{"days":10,"start":"16:00","end":"17:00","capacity":12},"chess":{"days":5,"start":"15:00","end":"16:00","capacity":12},"english":{"days":10,"start":"15:00","end":"16:00","capacity":8},"chinese":{"days":18,"start":"15:30","end":"16:30","capacity":10},"arabic":{"days":12,"start":"14:30","end":"15:30","capacity":10},"judo":{"days":21,"start":"16:00","end":"17:00","capacity":10},"football":{"days":9,"start":"16:00","end":"17:00","capacity":12},"volleyball":{"days":20,"start":"17:00","end":"18:00","capacity":14}}'::jsonb || (data->'schedule')) where id=1;

create or replace function public.clubhub_catalog() returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('revision',revision,'data',jsonb_build_object(
 'schedule',data->'schedule','counts',coalesce((select jsonb_object_agg(club,n) from
 (select club,count(*) n from clubhub.applications where status='approved' group by club) q),'{}'::jsonb)))
 from clubhub.state where id=1
$$;
create function public.clubhub_status(codes uuid[]) returns jsonb
language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('club',club,'status',status,'receipt',receipt,'submitted',submitted) order by submitted desc),'[]'::jsonb)
 from clubhub.applications where receipt=any(codes[1:50])
$$;
create function public.clubhub_apply(target text, given_name text, family_name text, school_class text, code uuid) returns jsonb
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
 if target is null or not schedule ? target then return jsonb_build_object('error','invalid');end if;
 if exists(select from clubhub.applications a where a.receipt=code and a.club=target and a.pupil=identity_key)
 then return jsonb_build_object('ok',true); end if;
 if (select count(*) from clubhub.applications a where a.club=target and a.status='approved') >= (schedule->target->>'capacity')::int
 then return jsonb_build_object('error','full');end if;
 if exists(select from clubhub.applications a where a.pupil=identity_key and a.club=target and a.status<>'rejected')
 then return jsonb_build_object('error','duplicate');end if;
 if (select count(*) from clubhub.applications where pupil=identity_key and submitted>now()-interval '1 hour')>=12 then return jsonb_build_object('error','limit');end if;
 insert into clubhub.applications(receipt,club,first_name,last_name,grade,pupil) values(code,target,given_name,family_name,school_class,identity_key);
 return jsonb_build_object('ok',true);
end $$;

create function clubhub.check_places(s jsonb) returns void language plpgsql set search_path='' as $$
begin
 if exists(select from clubhub.applications where status='approved' group by club having count(*)>(s->club->>'capacity')::int)
 or exists(select from clubhub.applications a join clubhub.applications b on a.pupil=b.pupil and a.id<b.id
 where a.status='approved' and b.status='approved' and ((s->a.club->>'days')::int & (s->b.club->>'days')::int)<>0
 and s->a.club->>'start'<s->b.club->>'end' and s->b.club->>'start'<s->a.club->>'end')
 then raise sqlstate 'PT409' using message='conflict';end if;
end $$;
create function public.clubhub_review(access_key text, application_id uuid, decision text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare schedule jsonb;
begin
 if not exists(select from clubhub.sessions where fingerprint=sha256(convert_to(access_key,'UTF8')) and expires>now()) then raise insufficient_privilege;end if;
 if decision is null or decision not in ('approved','rejected') then raise exception 'invalid';end if;
 select data->'schedule' into schedule from clubhub.state where id=1 for update;
 update clubhub.applications set status=decision,decided=now() where id=application_id and status='pending';
 if not found then return jsonb_build_object('error','processed');end if;
 if decision='approved' then perform clubhub.check_places(schedule);end if;
 return jsonb_build_object('ok',true);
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
 'queue',coalesce((select jsonb_agg(jsonb_build_object('id',id,'name',first_name,'surname',last_name,'grade',grade,'club',club,'kind','join','status',status) order by submitted) from clubhub.applications where status='pending'),'[]'::jsonb),
 'students',coalesce((select jsonb_agg(x) from (select min(id::text) id,min(first_name) name,min(last_name) surname,min(grade) grade,jsonb_agg(club) clubs from clubhub.applications where status='approved' group by pupil) x),'[]'::jsonb)
 )) from clubhub.state where id=1);
end $$;
revoke all on function clubhub.check_places(jsonb),public.clubhub_apply(text,text,text,text,uuid),public.clubhub_status(uuid[]),public.clubhub_review(text,uuid,text) from public,anon,authenticated;
grant execute on function public.clubhub_apply(text,text,text,text,uuid),public.clubhub_status(uuid[]),public.clubhub_review(text,uuid,text) to anon,authenticated;
