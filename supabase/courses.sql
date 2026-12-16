create table clubhub.courses (
 id text primary key,
 position bigint generated always as identity,
 info jsonb not null,
 archived boolean not null default false,
 cover_id uuid unique,
 cover bytea
);
alter table clubhub.courses enable row level security;
revoke all on clubhub.courses from public,anon,authenticated;
insert into clubhub.courses(id,info)
 select x->>'id',x-'id' from jsonb_array_elements('[{"id":"table","title":{"ru":"Настольный теннис","ky":"Стол тенниси"},"category":"sport","description":{"ru":"Разбираем подачу и приём мяча, играем в парах и проводим короткие турниры за школьным столом.","ky":"Топту оюнга киргизүүнү жана тосуп алууну үйрөнөбүз, жуп-жуп болуп ойноп, чакан мелдештерди өткөрөбүз."},"room":{"ru":"Спортивный зал","ky":"Спорт зал"},"teacher":"Айбек Осмонов"},{"id":"chess","title":{"ru":"Шахматы","ky":"Шахмат"},"category":"strategy","description":{"ru":"Решаем задачи, играем партии с часами и вместе разбираем интересные позиции.","ky":"Маселе чечип, саат менен шахмат ойнойбуз жана кызыктуу жүрүштөрдү чогуу талдайбыз."},"room":{"ru":"Кабинет 102","ky":"102-кабинет"},"teacher":"Алина Токтосунова"},{"id":"english","title":{"ru":"Английский кружок","ky":"Англис тили ийрими"},"category":"language","description":{"ru":"Обсуждаем фильмы, тренируем произношение и учимся вести разговор на английском.","ky":"Тасмаларды талкуулап, сөздөрдү туура айтууга жана англисче баарлашууга көнүгөбүз."},"room":{"ru":"Кабинет 204","ky":"204-кабинет"},"teacher":"Анна Смирнова"},{"id":"chinese","title":{"ru":"Курс китайского языка","ky":"Кытай тили курсу"},"category":"language","description":{"ru":"Знакомимся с тонами, пишем первые иероглифы и разыгрываем диалоги на бытовые темы.","ky":"Тондорду айырмалап, алгачкы иероглифтерди жазабыз жана күнүмдүк темаларда сүйлөшөбүз."},"room":{"ru":"Кабинет 206","ky":"206-кабинет"},"teacher":"Аида Чен"},{"id":"arabic","title":{"ru":"Курс арабского языка","ky":"Араб тили курсу"},"category":"language","description":{"ru":"Осваиваем арабское письмо, читаем короткие тексты и практикуем устную речь.","ky":"Араб жазмасын үйрөнүп, кыска тексттерди окуйбуз жана сүйлөө жөндөмүн өстүрөбүз."},"room":{"ru":"Кабинет 208","ky":"208-кабинет"},"teacher":"Нурбек Алиев"},{"id":"judo","title":{"ru":"Дзюдо","ky":"Дзюдо ийрими"},"category":"sport","description":{"ru":"Знакомимся с культурой дзюдо, развиваем координацию и учимся работать в паре на татами.","ky":"Дзюдонун маданияты менен таанышып, кыймылдын шайкештигин өнүктүрөбүз жана татамиде жуп менен машыгабыз."},"room":{"ru":"Зал единоборств","ky":"Күрөш залы"},"teacher":"Тимур Садыков"},{"id":"football","title":{"ru":"Футбол","ky":"Футбол"},"category":"sport","description":{"ru":"Отрабатываем пасы и командные комбинации. После разминки делимся на команды и играем матч.","ky":"Топ узатууну жана командалык ыкмаларды машыгабыз. Дене кызыткандан кийин командаларга бөлүнүп ойнойбуз."},"room":{"ru":"Школьный стадион","ky":"Мектеп стадиону"},"teacher":"Алексей Волков"},{"id":"volleyball","title":{"ru":"Волейбол","ky":"Волейбол"},"category":"sport","description":{"ru":"Учимся принимать подачу, передавать мяч и договариваться с командой у сетки.","ky":"Топ тосууну, пас берүүнү жана тордун жанында команда менен бирге ойноону үйрөнөбүз."},"room":{"ru":"Спортивный зал","ky":"Спорт зал"},"teacher":"Бегайым Асанова"}]'::jsonb) x;
create function clubhub.course_list() returns jsonb language sql stable set search_path='' as $$
 select coalesce(jsonb_agg(info || jsonb_build_object('id',id,'cover',cover_id,'archived',archived) order by position),'[]'::jsonb)
 from clubhub.courses
$$;

create function public.clubhub_cover(image_id uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select to_jsonb(replace(encode(cover,'base64'),chr(10),'')) from clubhub.courses where cover_id=image_id
$$;

create function public.clubhub_course(access_key text,expected bigint,operation text,course_id text,fields jsonb default null,image_data text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare settings jsonb; version bigint; cid text; sch jsonb; photo bytea; meta jsonb; item text; lang text;
begin
 if not exists(select from clubhub.sessions where fingerprint=sha256(convert_to(access_key,'UTF8')) and expires>now()) then raise insufficient_privilege;end if;
 select data, revision into settings,version from clubhub.state where id=1 for update;
 if expected is distinct from version then return jsonb_build_object('error','stale');end if;
 sch:=settings->'schedule';
 cid:=course_id;
 if operation='create' then
   cid:='club-'||gen_random_uuid()::text;
 elsif not exists(select from clubhub.courses where id=cid) then
   return jsonb_build_object('error','missing');
 end if;
 if operation in ('create','update') then
   if not coalesce(fields->>'category' in ('sport','language','strategy') and
    jsonb_typeof(fields->'teacher')='string' and length(trim(fields->>'teacher')) between 1 and 120 and
    (fields->>'capacity')::int between 1 and 500 and (fields->>'days')::int between 1 and 127 and
    fields->>'start' ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' and fields->>'end' ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
    and fields->>'start'<fields->>'end',false) then return jsonb_build_object('error','invalid');end if;
   meta:=jsonb_build_object('teacher',trim(fields->>'teacher'),'category',fields->>'category');
   foreach item in array array['title','room','description'] loop
    foreach lang in array array['ru','ky'] loop
     if not coalesce(jsonb_typeof(fields->item->lang)='string' and length(trim(fields->item->>lang)) between 1 and (case when item='description' then 1600 else 100 end),false)
      then return jsonb_build_object('error','invalid');end if;
    end loop;
    meta:=meta||jsonb_build_object(item,jsonb_build_object('ru',trim(fields->item->>'ru'),'ky',trim(fields->item->>'ky')));
   end loop;
   sch:=sch||jsonb_build_object(cid,jsonb_build_object('days',(fields->>'days')::int,'capacity',(fields->>'capacity')::int,'start',fields->>'start','end',fields->>'end'));
   perform clubhub.check_places(sch);
   if image_data is not null and image_data<>'' then
    if length(image_data)>560000 or image_data !~ '^[A-Za-z0-9+/]+=*$' then return jsonb_build_object('error','photo');end if;
    photo:=decode(image_data,'base64');
    if substring(photo from 1 for 4)<>decode('52494646','hex') or substring(photo from 9 for 4)<>decode('57454250','hex') then return jsonb_build_object('error','photo');end if;
   end if;
   if operation='create' then insert into clubhub.courses(id,info) values(cid,meta);
   else update clubhub.courses set info=meta where id=cid; end if;
   if image_data is not null then
    update clubhub.courses set cover=photo,cover_id=case when photo is not null then gen_random_uuid() end where id=cid;
   end if;
 elsif operation='delete' then
   if exists(select from clubhub.applications where club=cid)
    or exists(select from jsonb_array_elements(settings->'contacts') x where x->>'id'=cid)
    or exists(select from jsonb_array_elements(settings->'accounts') x where (x->'club_ids') ? cid)
    then return jsonb_build_object('error','linked');end if;
   delete from clubhub.courses where id=cid;
   sch:=sch-cid;
 elsif operation in ('archive','restore') then
   update clubhub.courses set archived=(operation='archive') where id=cid;
 else return jsonb_build_object('error','invalid');end if;
 update clubhub.state set data=jsonb_set(data,'{schedule}',sch),revision=revision+1 where id=1 returning revision into version;
 return jsonb_build_object('id',cid,'revision',version,'courses',clubhub.course_list(),'schedule',sch);
end $$;
revoke all on function clubhub.course_list(),public.clubhub_cover(uuid),public.clubhub_course(text,bigint,text,text,jsonb,text) from public,anon,authenticated;
grant execute on function public.clubhub_cover(uuid),public.clubhub_course(text,bigint,text,text,jsonb,text) to anon,authenticated;

create or replace function public.clubhub_catalog() returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('revision',revision,'data',jsonb_build_object(
 'courses',clubhub.course_list(),'schedule',data->'schedule','counts',coalesce((select jsonb_object_agg(club,n) from
 (select club,count(*) n from clubhub.applications where status='approved' group by club) q),'{}'::jsonb)))
 from clubhub.state where id=1
$$;

create or replace function public.clubhub_apply(target text, given_name text, family_name text, school_class text, code uuid) returns jsonb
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
 insert into clubhub.applications(receipt,club,first_name,last_name,grade,pupil) values(code,target,given_name,family_name,school_class,identity_key);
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
 'courses',clubhub.course_list(),'queue',coalesce((select jsonb_agg(jsonb_build_object('id',id,'name',first_name,'surname',last_name,'grade',grade,'club',club,'kind','join','status',status) order by submitted) from clubhub.applications where status='pending'),'[]'::jsonb),
 'students',coalesce((select jsonb_agg(x) from (select min(id::text) id,min(first_name) name,min(last_name) surname,min(grade) grade,jsonb_agg(club) clubs from clubhub.applications where status='approved' group by pupil) x),'[]'::jsonb)
 )) from clubhub.state where id=1);
end $$;
