-- Owner sets password_hash to the SHA256 of the PBKDF2 proof separately.
alter table clubhub.admins add column password_hash bytea;
alter table clubhub.admins drop column admin_key;
create table clubhub.sessions (
 fingerprint bytea primary key,
 expires timestamptz not null
);
alter table clubhub.sessions enable row level security;
revoke all on clubhub.sessions from public,anon,authenticated;

create function public.clubhub_login(proof text, remember boolean default false)
returns jsonb language plpgsql security definer set search_path='' as $$
declare ticket text; deadline timestamptz;
begin
 perform 1 from clubhub.admins where id=1 and password_hash=sha256(convert_to(proof,'UTF8')) for share;
 if not found then raise insufficient_privilege; end if;
 delete from clubhub.sessions where expires<=now();
 ticket:=encode(extensions.gen_random_bytes(32),'hex');
 deadline:=now()+case when remember then interval '7 days' else interval '8 hours' end;
 insert into clubhub.sessions values(sha256(convert_to(ticket,'UTF8')),deadline);
 return jsonb_build_object('ticket',ticket,'expires',deadline);
end $$;

create function public.clubhub_logout(access_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
 delete from clubhub.sessions where fingerprint=sha256(convert_to(access_key,'UTF8'));
 return jsonb_build_object('ok',true);
end $$;

create function public.clubhub_password(proof text, replacement text)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if replacement is null or replacement !~ '^[0-9a-f]{64}$' then raise exception 'invalid'; end if;
 update clubhub.admins set password_hash=sha256(convert_to(replacement,'UTF8'))
 where id=1 and password_hash=sha256(convert_to(proof,'UTF8'));
 if not found then raise insufficient_privilege; end if;
 delete from clubhub.sessions;
 return jsonb_build_object('ok',true);
end $$;

revoke all on function public.clubhub_login(text,boolean),public.clubhub_logout(text),public.clubhub_password(text,text) from public,anon,authenticated;
grant execute on function public.clubhub_login(text,boolean),public.clubhub_logout(text),public.clubhub_password(text,text) to anon,authenticated;
create or replace function public.clubhub_admin(access_key text, expected bigint default null, payload jsonb default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare version bigint;
begin
  if not exists(select 1 from clubhub.sessions where fingerprint=sha256(convert_to(access_key,'UTF8')) and expires>now()) then
    raise insufficient_privilege;
  end if;
  if payload is null then
    return (select jsonb_build_object('revision',revision,'data',data,'expires',(select expires from clubhub.sessions where fingerprint=sha256(convert_to(access_key,'UTF8')))) from clubhub.state where id=1);
  end if;
  if not coalesce(octet_length(payload::text)<=250000 and
    jsonb_typeof(payload->'schedule')='object' and
    jsonb_typeof(payload->'contacts')='array' and jsonb_typeof(payload->'accounts')='array' and
    jsonb_typeof(payload->'queue')='array' and jsonb_array_length(payload->'students')=3 and
    payload#>>'{students,0,id}'='a' and payload#>>'{students,1,id}'='b' and payload#>>'{students,2,id}'='c' and
    not exists(select from jsonb_array_elements(payload->'students') s where jsonb_typeof(s->'clubs') is distinct from 'array'),false)
    then raise exception 'invalid snapshot'; end if;
  update clubhub.state set data=payload, revision=revision+1 where id=1 and revision=expected returning revision into version;
  if not found then raise sqlstate 'PT409' using message='conflict'; end if;
  return jsonb_build_object('revision',version);
end $$;
revoke all on function public.clubhub_admin(text,bigint,jsonb),public.clubhub_catalog() from public,anon,authenticated;
grant execute on function public.clubhub_catalog() to anon,authenticated;
grant execute on function public.clubhub_admin(text,bigint,jsonb) to anon,authenticated;
