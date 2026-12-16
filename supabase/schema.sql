create schema if not exists clubhub;
revoke all on schema clubhub from public, anon, authenticated;
create table clubhub.admins (
  id int primary key check (id=1),
  admin_key text not null default (replace(gen_random_uuid()::text,'-','') || replace(gen_random_uuid()::text,'-',''))
);
insert into clubhub.admins(id) values (1);
create table clubhub.state (
  id int primary key check(id=1),
  revision bigint not null default 0,
  data jsonb
);
alter table clubhub.admins enable row level security;
alter table clubhub.state enable row level security;
revoke all on all tables in schema clubhub from anon,authenticated,public;
insert into clubhub.state(id,revision,data) values(1,1,'{"students":[{"id":"a","name":"Алия","surname":"Тестова","grade":"7А","clubs":["chess","table"]},{"id":"b","name":"Алия","surname":"Тестова","grade":"7Б","clubs":["football"]},{"id":"c","name":"Тимур","surname":"Примеров","grade":"8А","clubs":[]}],"schedule":{},"contacts":[],"queue":[{"id":"aenglish","studentId":"a","name":"Алия","surname":"Тестова","grade":"7А","club":"english","note":"","kind":"join","status":"pending","created":1797426590278},{"id":"cchess","studentId":"c","name":"Тимур","surname":"Примеров","grade":"8А","club":"chess","note":"","kind":"join","status":"pending","created":1797426590278},{"id":"bfootball","studentId":"b","name":"Алия","surname":"Тестова","grade":"7Б","club":"football","note":"Смена расписания","kind":"leave","status":"pending","created":1797426590278}],"accounts":[{"id":"a","name":"Алия Тестова · 7А","role":"student","active":true,"password_set":false,"child_ids":[],"club_ids":[]},{"id":"b","name":"Алия Тестова · 7Б","role":"student","active":true,"password_set":false,"child_ids":[],"club_ids":[]},{"id":"c","name":"Тимур Примеров · 8А","role":"student","active":true,"password_set":false,"child_ids":[],"club_ids":[]}]}');

create function public.clubhub_catalog() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('revision',revision,'data',case when data is not null then
    jsonb_build_object('clubs',jsonb_build_array(data#>'{students,0,clubs}',data#>'{students,1,clubs}',data#>'{students,2,clubs}'),
      'schedule',coalesce((select jsonb_object_agg(key,jsonb_build_object(
        'days',value->'days','capacity',value->'capacity','start',value->'start','end',value->'end'))
      from jsonb_each(data->'schedule')),'{}'::jsonb)) end)
  from clubhub.state where id=1
$$;

create function public.clubhub_admin(access_key text, expected bigint default null, payload jsonb default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare version bigint;
begin
  if not exists(select 1 from clubhub.admins where admin_key=access_key) then
    raise insufficient_privilege;
  end if;
  if payload is null then
    return (select jsonb_build_object('revision',revision,'data',data) from clubhub.state where id=1);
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
