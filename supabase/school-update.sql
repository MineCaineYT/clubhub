-- Apply after the school group migrations and hackathon.sql. No existing slots change.
begin;
create or replace function clubhub.validate_school_schedule()
returns trigger language plpgsql set search_path='' as $$
declare slot record; old_slot jsonb; mask int; starts text; ends text;
begin
  for slot in select * from jsonb_each(new.data->'schedule') loop
    old_slot:=old.data->'schedule'->slot.key;
    if old_slot->'days' is not distinct from slot.value->'days'
       and old_slot->'start' is not distinct from slot.value->'start'
       and old_slot->'end' is not distinct from slot.value->'end' then continue; end if;
    mask:=(slot.value->>'days')::int;
    starts:=slot.value->>'start';
    ends:=slot.value->>'end';
    if not coalesce(mask between 1 and 63
      and starts ~ '^1[5-7]:[0-5][0-9]$' and ends ~ '^(1[5-7]:[0-5][0-9]|18:00)$'
      and starts >= (case when (mask & 1)=1 then '16:10' else '15:20' end)
      and starts < ends,false)
    then raise exception 'invalid school schedule' using errcode='PT400'; end if;
  end loop;
  return new;
end $$;
drop trigger if exists school_schedule on clubhub.state;
create trigger school_schedule before update of data on clubhub.state
for each row execute function clubhub.validate_school_schedule();

-- A subject includes archived groups. Never orphan history or account links.
create or replace function public.clubhub_delete_subject(access_key text, expected bigint, course_id text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  version bigint;
  settings jsonb;
  family text;
  members text[];
  contacts jsonb;
  slots jsonb;
begin
  if not exists(select from clubhub.sessions where fingerprint=sha256(convert_to(access_key,'UTF8')) and expires>now())
  then raise insufficient_privilege; end if;
  select data,revision into strict settings,version from clubhub.state where id=1 for update;
  if version is distinct from expected then return jsonb_build_object('error','stale');end if;
  select subject_key into family from clubhub.courses where id=course_id;
  if not found then return jsonb_build_object('error','missing');end if;
  select array_agg(id) into members from clubhub.courses where subject_key=family;
  if exists(select from clubhub.applications where club=any(members))
     or exists(select from jsonb_array_elements(settings->'accounts') a where (a->'club_ids') ?| members)
  then return jsonb_build_object('error','linked');end if;
  select coalesce(jsonb_agg(c),'[]'::jsonb) into contacts
    from jsonb_array_elements(settings->'contacts') c
    where not coalesce(c->>'id'=any(members) or c->>'id'='teacher:'||family,false);
  slots:=(settings->'schedule') - members;
  delete from clubhub.courses where subject_key=family;
  delete from clubhub.subject_terms where subject_key=family;
  update clubhub.state set data=data||jsonb_build_object('schedule',slots,'contacts',contacts),
    revision=revision+1 where id=1 returning revision into version;
  return jsonb_build_object('id',course_id,'revision',version,'courses',clubhub.course_list(),
    'schedule',slots,'contacts',contacts);
end $$;
revoke all on function public.clubhub_delete_subject(text,bigint,text) from public,anon,authenticated;
grant execute on function public.clubhub_delete_subject(text,bigint,text) to anon,authenticated;

-- Optional Telegram worker. Only a one-time, expiring token leaves the site.
create table if not exists clubhub.bot_status(
  singleton boolean primary key check(singleton),
  username text not null, seen timestamptz not null
);
create table if not exists clubhub.bot_links(
  application_id uuid primary key references clubhub.applications(id) on delete cascade,
  digest bytea unique, expires timestamptz not null, locale text not null,
  chat_id bigint, retry_after timestamptz not null default now()
);
alter table clubhub.bot_status enable row level security;
alter table clubhub.bot_links enable row level security;
revoke all on clubhub.bot_links,clubhub.bot_status from public,anon,authenticated;
create or replace function public.clubhub_telegram_available() returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select from clubhub.bot_status where seen>now()-interval '2 minutes')
$$;
create or replace function public.clubhub_telegram_link(ticket uuid,locale text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare token text:=replace(gen_random_uuid()::text,'-',''); bot text; aid uuid;
begin
 select username into bot from clubhub.bot_status where seen>now()-interval '2 minutes';
 select id into aid from clubhub.applications where receipt=ticket and status='pending';
 if bot is null or aid is null then return '{}'::jsonb;end if;
 insert into clubhub.bot_links(application_id,digest,expires,locale)
 values(aid,sha256(convert_to(token,'UTF8')),now()+interval '10 min',case when locale='ky' then 'ky' else 'ru' end)
 on conflict(application_id) do update set digest=excluded.digest,expires=excluded.expires,locale=excluded.locale
 where clubhub.bot_links.chat_id is null;
 if not found then return jsonb_build_object('linked',true);end if;
 return jsonb_build_object('code',token,'bot',bot);
end $$;
revoke all on function public.clubhub_telegram_available(),public.clubhub_telegram_link(uuid,text) from public;
grant execute on function public.clubhub_telegram_available(),public.clubhub_telegram_link(uuid,text) to anon,authenticated;
notify pgrst,'reload schema';
commit;
