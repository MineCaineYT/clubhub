begin;

-- Prefer an active group as the default. Preserve distinct locations.
with defaults as (
 select distinct on (subject_key) subject_key,info->'room' as room
 from clubhub.courses order by subject_key,archived,position
)
update clubhub.courses c set info=c.info||jsonb_build_object(
 'subjectRoom',d.room,'roomOverride',(c.info->'room') is distinct from d.room)
from defaults d where c.subject_key=d.subject_key and not (c.info ? 'subjectRoom');

create or replace function clubhub.room_key(label text) returns text
language sql immutable strict set search_path='' as $$
 with cleaned as (
   select regexp_replace(lower(label),'[[:space:]№#.]','','g') as v
 ), normalized as (
   select regexp_replace(regexp_replace(v,'^(кабинет|каб|класс|аудитория|ауд|room)[-]?([0-9])','\2'),
     '([0-9])-?(кабинет|каб|класс|аудитория|ауд)$','\1') as k from cleaned
 )
 select case when k not in ('','-','—','уточняется','такталууда','неуказано','неуказан','онлайн','online')
   then k end from normalized
$$;

-- Both translations name the same physical location.
create or replace function clubhub.room_keys(room jsonb) returns text[]
language sql immutable set search_path='' as $$
 select array_remove(array[clubhub.room_key(room->>'ru'),clubhub.room_key(room->>'ky')],null)
$$;

-- Check the final state after all room, archive and timetable writes.
create or replace function clubhub.guard_rooms() returns trigger
language plpgsql security definer set search_path='' as $$
declare slots jsonb; target text;
begin
 if tg_table_name='courses' then target:=new.id; end if;
 select data->'schedule' into slots from clubhub.state where id=1 for update;
 if exists (
   select from clubhub.courses a join clubhub.courses b on a.id<>b.id
   where not a.archived and not b.archived
    and ((target is null and a.id<b.id) or a.id=target)
    and ((slots->a.id->>'days')::int & (slots->b.id->>'days')::int)<>0
    and slots->a.id->>'start'<slots->b.id->>'end'
    and slots->b.id->>'start'<slots->a.id->>'end'
    and clubhub.room_keys(a.info->'room') && clubhub.room_keys(b.info->'room')
 ) then raise sqlstate 'PT409' using message='room_conflict'; end if;
 return null;
end $$;
revoke all on function clubhub.guard_rooms(),clubhub.room_keys(jsonb),clubhub.room_key(text) from public,anon,authenticated;
drop trigger if exists room_course_change on clubhub.courses;
create constraint trigger room_course_change after update of info,archived on clubhub.courses
 deferrable initially deferred for each row when (new.archived is distinct from old.archived
 or new.info->'room' is distinct from old.info->'room') execute function clubhub.guard_rooms();
drop trigger if exists room_course_insert on clubhub.courses;
create constraint trigger room_course_insert after insert on clubhub.courses
 deferrable initially deferred for each row execute function clubhub.guard_rooms();
drop trigger if exists room_schedule_change on clubhub.state;
create constraint trigger room_schedule_change after update of data on clubhub.state
 deferrable initially deferred for each row when (new.data->'schedule' is distinct from old.data->'schedule')
 execute function clubhub.guard_rooms();

create or replace function public.clubhub_teaching(access_key text,expected bigint,operation text,course_id text,
 fields jsonb,image_data text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 settings jsonb; version bigint; result jsonb; contacts jsonb; sch jsonb;
 family text; base jsonb; profile jsonb; numbers jsonb; member record;
 room_mode text:=fields->>'roomMode'; shared_room jsonb; selected_room jsonb; locale text;
 mode text:=fields->>'teacherMode'; common boolean; is_sample boolean:=false;
begin
 if not exists(select from clubhub.sessions where fingerprint=sha256(convert_to(access_key,'UTF8')) and expires>now())
 then raise insufficient_privilege; end if;
 select data,revision into settings,version from clubhub.state where id=1 for update;
 if expected is distinct from version then return jsonb_build_object('error','stale'); end if;
 contacts:=settings->'contacts';
 common:=operation='subject' or (operation='create' and fields->>'parentId' is null);
 if not coalesce(operation in ('subject','create','update') and
   ((common and mode='shared') or (not common and mode in ('inherit','custom'))),false)
 then return jsonb_build_object('error','invalid'); end if;
 select subject_key into family from clubhub.courses
  where id=case when operation='create' then fields->>'parentId' else course_id end;
 if not coalesce((common and room_mode='shared') or (not common and room_mode in ('inherit','custom')),false)
 then return jsonb_build_object('error','stale'); end if;
 if not common then
   select coalesce(info->'subjectRoom',info->'room') into shared_room from clubhub.courses
    where id=case when operation='create' then fields->>'parentId' else course_id end;
 end if;
 selected_room:=case when room_mode='inherit' then shared_room else fields->'room' end;
 foreach locale in array array['ru','ky'] loop
   if not coalesce(jsonb_typeof(selected_room->locale)='string' and length(trim(selected_room->>locale)) between 1 and 100,false)
   then return jsonb_build_object('error','invalid_room'); end if;
 end loop;
 selected_room:=jsonb_build_object('ru',trim(selected_room->>'ru'),'ky',trim(selected_room->>'ky'));
 fields:=jsonb_set(fields,'{room}',selected_room);
 select e into base from jsonb_array_elements(contacts) e where e->>'id'='teacher:'||family;
 if mode='inherit' and base is null then return jsonb_build_object('error','stale'); end if;
 profile:=case when mode='inherit' then base else fields end;
 numbers:=jsonb_build_object('phone',coalesce(profile->>'phone',''),'whatsapp',coalesce(profile->>'whatsapp',''));
 if exists(select from jsonb_each_text(numbers) where value<>'' and value !~ '^[+][1-9][0-9]{6,14}$')
 then return jsonb_build_object('error','invalid_contact'); end if;
 profile:=numbers||jsonb_build_object('teacher',regexp_replace(trim(profile->>'teacher'),'[[:space:]]+',' ','g'));
 if not coalesce(length(profile->>'teacher') between 1 and 120 and
   profile->>'teacher' ~ '^[А-Яа-яЁёҮүҢңӨө]+([ ’''-][А-Яа-яЁёҮүҢңӨө]+)*$',false)
 then return jsonb_build_object('error','invalid_teacher'); end if;
 is_sample:=mode<>'custom' and coalesce(base->>'sample','false')='true' and base @> profile;
 fields:=fields||profile;
 if common then
   result:=public.clubhub_subject(access_key,expected,operation,course_id,fields,image_data);
 else
   result:=public.clubhub_course(access_key,expected,operation,course_id,fields,image_data);
 end if;
 if result ? 'error' then return result; end if;
 sch:=result->'schedule';
 if common then
   select subject_key into strict family from clubhub.courses where id=result->>'id';
   select coalesce(jsonb_agg(e),'[]'::jsonb) into contacts from jsonb_array_elements(contacts) e
    where e->>'id' is distinct from 'teacher:'||family;
   contacts:=contacts||jsonb_build_array(profile||jsonb_build_object('id','teacher:'||family,'sample',is_sample));
 end if;
 -- A room exception is independent of the teacher assignment.
 if common then
   update clubhub.courses set info=info||jsonb_build_object('subjectRoom',selected_room,
     'room',case when info->>'roomOverride'='true' then info->'room' else selected_room end)
    where subject_key=family;
 else
   update clubhub.courses set info=info||jsonb_build_object('subjectRoom',shared_room,'roomOverride',room_mode='custom')
    where id=result->>'id';
 end if;
 numbers:=jsonb_strip_nulls(jsonb_build_object('phone',nullif(numbers->>'phone',''),'whatsapp',nullif(numbers->>'whatsapp','')));
 for member in select id,archived from clubhub.courses where
   (common and subject_key=family and coalesce(info->>'teacherOverride','false')<>'true')
   or (not common and id=result->>'id')
 loop
   update clubhub.courses set info=info||jsonb_build_object('teacher',profile->>'teacher',
     'teacherOverride',mode='custom','teacherConfigured',not is_sample) where id=member.id;
   select coalesce(jsonb_agg(e),'[]'::jsonb) into contacts from jsonb_array_elements(contacts) e
    where e->>'id' is distinct from member.id;
   if numbers<>'{}'::jsonb then contacts:=contacts||jsonb_build_array(numbers||jsonb_build_object('id',member.id));end if;
   if member.archived then sch:=sch #- array[member.id,'teacherContact'];
   else sch:=jsonb_set(sch,array[member.id,'teacherContact'],numbers);end if;
 end loop;
 update clubhub.state set data=data||jsonb_build_object('contacts',contacts,'schedule',sch) where id=1;
 return result||jsonb_build_object('courses',clubhub.course_list(),'contacts',contacts,'schedule',sch);
end $$;
revoke all on function public.clubhub_teaching(text,bigint,text,text,jsonb,text) from public;
grant execute on function public.clubhub_teaching(text,bigint,text,text,jsonb,text) to anon,authenticated;
notify pgrst,'reload schema';
commit;
