begin;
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
 if operation in ('create','update') and fields ? 'groupName' then
   update clubhub.courses set info=info||jsonb_build_object('groupName',nullif(trim(fields->>'groupName'),''))
   where id=result->>'id';
 end if;
 update clubhub.courses c set info=jsonb_set(c.info,'{title}',jsonb_build_object(
   'ru', (clubhub.label_group(jsonb_build_object('title',c.info->'baseTitle'),c.grade_levels,null)#>>'{title,ru}')||' · '||(c.info->>'groupName'),
   'ky', (clubhub.label_group(jsonb_build_object('title',c.info->'baseTitle'),c.grade_levels,null)#>>'{title,ky}')||' · '||(c.info->>'groupName')))
 where (case when operation='subject' then c.subject_key=family else c.id=result->>'id' end)
   and c.info->>'groupName' is not null;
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
