begin;

-- Keep the existing course IDs as enrollment/roster keys.
alter table clubhub.courses
 add column subject_key text,
 add column grade_levels int[],
 add column group_number int check (group_number between 1 and 99);

update clubhub.courses set
 subject_key = case when id ~ '^school-[a-z]+-[0-9]+$' then regexp_replace(id,'-[0-9]+$','') else id end,
 grade_levels = clubhub.group_grades(id),
 group_number = substring(info->'title'->>'ru' from 'Группа ([0-9]+)$')::int;
alter table clubhub.courses alter column subject_key set not null;

create or replace function clubhub.group_grades(course_id text)
returns int[] language sql stable set search_path='' as $$
 select grade_levels from clubhub.courses where id=course_id
$$;
create or replace function clubhub.course_list() returns jsonb
language sql stable set search_path='' as $$
 select coalesce(jsonb_agg(info || jsonb_build_object(
   'id',id,'cover',cover_id,'archived',archived,'grades',grade_levels,
   'subjectKey',subject_key,'groupNumber',group_number
 ) order by position),'[]'::jsonb)
 from clubhub.courses
$$;

create function clubhub.check_group_settings(cid text, family text, levels int[], num int)
returns text language plpgsql set search_path='' as $$
begin
 if family is null or num not between 1 and 99 or
    (levels is not null and (cardinality(levels)=0 or not levels <@ array[7,8,9,10,11])) then
   return 'invalid';
 end if;
 if family in ('school-english','school-kyrgyz','school-chemistry')
    and (levels is null or not levels <@ array[7,8,9]) then return 'invalid_grades'; end if;
 if exists(select from clubhub.courses c where c.subject_key=family and c.id<>cid
    and c.group_number is not distinct from num
    and (levels is null or c.grade_levels is null or levels && c.grade_levels))
 then return 'group_duplicate'; end if;
 if levels is not null and exists(select from clubhub.applications a where a.club=cid
    and a.status in ('approved','pending') and not (substring(a.grade from '^[0-9]+')::int=any(levels)))
 then return 'grade_in_use'; end if;
 return null;
end $$;
revoke all on function clubhub.check_group_settings(text,text,int[],int) from public,anon,authenticated;

CREATE OR REPLACE FUNCTION public.clubhub_course(access_key text, expected bigint, operation text, course_id text, fields jsonb DEFAULT NULL::jsonb, image_data text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare settings jsonb; version bigint; cid text; sch jsonb; photo bytea; meta jsonb; item text; lang text;
 family text; levels int[]; num int; problem text; label text; suffix text;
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
   if operation='create' then
     if fields->>'parentId' is null then family:=cid;
     else
       select subject_key into family from clubhub.courses where id=fields->>'parentId' and not archived;
       if not found then return jsonb_build_object('error','missing');end if;
     end if;
   else
     select subject_key into family from clubhub.courses where id=cid;
   end if;
   if fields ? 'grades' then
     if jsonb_typeof(fields->'grades')<>'array' then return jsonb_build_object('error','invalid');end if;
     levels:=array(select distinct g::int from jsonb_array_elements_text(fields->'grades') g order by 1);
     num:=(fields->>'groupNumber')::int;
     if levels=array[7,8,9,10,11] then levels:=null;end if;
     problem:=clubhub.check_group_settings(cid,family,levels,num);
     if problem is not null then return jsonb_build_object('error',problem);end if;
     meta:=meta||jsonb_build_object('baseTitle',meta->'title');
     foreach lang in array array['ru','ky'] loop
       label:=meta->'title'->>lang;
       if levels is not null then
         suffix:=case when cardinality(levels)=1 then levels[1]::text
           when levels[cardinality(levels)]-levels[1]+1=cardinality(levels)
           then levels[1]||'–'||levels[cardinality(levels)] else array_to_string(levels,', ') end;
         label:=label||' · '||suffix||case when lang='ru' then
           case when cardinality(levels)=1 then ' класс' else ' классы' end
           else case when cardinality(levels)=1 then '-класс' else '-класстар' end end;
       end if;
       if num is not null then label:=label||' · '||case when lang='ru' then 'Группа '||num else num||'-топ' end;end if;
       meta:=jsonb_set(meta,array['title',lang],to_jsonb(label));
     end loop;
   elsif operation='update' then
     return jsonb_build_object('error','stale');
   end if;
   sch:=sch||jsonb_build_object(cid,jsonb_build_object('days',(fields->>'days')::int,'capacity',(fields->>'capacity')::int,'start',fields->>'start','end',fields->>'end'));
   perform clubhub.check_places(sch);
   if image_data is not null and image_data<>'' then
    if length(image_data)>560000 or image_data !~ '^[A-Za-z0-9+/]+=*$' then return jsonb_build_object('error','photo');end if;
    photo:=decode(image_data,'base64');
    if substring(photo from 1 for 4)<>decode('52494646','hex') or substring(photo from 9 for 4)<>decode('57454250','hex') then return jsonb_build_object('error','photo');end if;
   end if;
   if operation='create' then insert into clubhub.courses(id,info,subject_key,grade_levels,group_number) values(cid,meta,family,levels,num);
   else update clubhub.courses set info=meta,grade_levels=levels,group_number=num where id=cid; end if;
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
end $function$
;
update clubhub.state set revision=revision+1 where id=1;
commit;
