begin;
-- Keep the same localized group suffixes when a subject is renamed.
create or replace function clubhub.label_group(meta jsonb, levels int[], num int)
returns jsonb language plpgsql immutable set search_path='' as $$
declare label text; suffix text; lang text;
begin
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
 return meta;
end $$;
revoke all on function clubhub.label_group(jsonb,int[],int) from public,anon,authenticated;

CREATE OR REPLACE FUNCTION public.clubhub_course(access_key text, expected bigint, operation text, course_id text, fields jsonb DEFAULT NULL::jsonb, image_data text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare settings jsonb; version bigint; cid text; sch jsonb; photo bytea; meta jsonb; item text; lang text;
 family text; levels int[]; num int; problem text; source_row clubhub.courses%rowtype; member record;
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
 -- Only a new subject or a shared edit may change common fields.
 if operation in ('create','update') and (operation='update' or fields->>'parentId' is not null) then
   select * into source_row from clubhub.courses where id=case when operation='update' then cid else fields->>'parentId' end;
   if not found then return jsonb_build_object('error','missing');end if;
   fields:=fields||jsonb_build_object(
     'category',source_row.info->'category','description',source_row.info->'description',
     'title',coalesce(source_row.info->'baseTitle',jsonb_build_object(
       'ru',split_part(source_row.info->'title'->>'ru',' · ',1),
       'ky',split_part(source_row.info->'title'->>'ky',' · ',1))));
   image_data:=null;
 end if;
   if image_data is not null and image_data<>'' then
    if length(image_data)>560000 or image_data !~ '^[A-Za-z0-9+/]+=*$' then return jsonb_build_object('error','photo');end if;
    photo:=decode(image_data,'base64');
    if substring(photo from 1 for 4)<>decode('52494646','hex') or substring(photo from 9 for 4)<>decode('57454250','hex') then return jsonb_build_object('error','photo');end if;
   end if;
 if operation='subject' then
   select subject_key into family from clubhub.courses where id=cid;
   if not coalesce(fields->>'category' in ('sport','language','strategy'),false) then
     return jsonb_build_object('error','invalid');
   end if;
   meta:=jsonb_build_object('category',fields->'category');
   foreach item in array array['title','description'] loop
     foreach lang in array array['ru','ky'] loop
       if not coalesce(jsonb_typeof(fields->item->lang)='string' and length(trim(fields->item->>lang))
           between 1 and (case when item='description' then 1600 else 100 end),false)
       then return jsonb_build_object('error','invalid');end if;
     end loop;
     meta:=meta||jsonb_build_object(item,jsonb_build_object('ru',trim(fields->item->>'ru'),'ky',trim(fields->item->>'ky')));
   end loop;
   meta:=meta||jsonb_build_object('baseTitle',meta->'title');
   -- The revision lock above covers every group, including archived groups.
   for member in select id,grade_levels,group_number from clubhub.courses where subject_key=family loop
     update clubhub.courses set info=info||clubhub.label_group(meta,member.grade_levels,member.group_number)
       where id=member.id;
     if image_data is not null then
       update clubhub.courses set cover=photo,cover_id=case when photo is not null then gen_random_uuid() end where id=member.id;
     end if;
     sch:=sch #- array[member.id,'category'];
     if fields->>'specificCategory' is not null then
       sch:=jsonb_set(sch,array[member.id,'category'],fields->'specificCategory');
     end if;
   end loop;
 elsif operation in ('create','update') then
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
     meta:=clubhub.label_group(meta,levels,num);
   elsif operation='update' then
     return jsonb_build_object('error','stale');
   end if;
   sch:=sch||jsonb_build_object(cid,jsonb_build_object('days',(fields->>'days')::int,'capacity',(fields->>'capacity')::int,'start',fields->>'start','end',fields->>'end'));
   if source_row.id is not null and settings->'schedule'->source_row.id ? 'category' then
     sch:=jsonb_set(sch,array[cid,'category'],settings->'schedule'->source_row.id->'category');
   end if;
   perform clubhub.check_places(sch);
   if operation='create' then insert into clubhub.courses(id,info,subject_key,grade_levels,group_number) values(cid,meta,family,levels,num);
   else update clubhub.courses set info=meta,grade_levels=levels,group_number=num where id=cid; end if;
   if operation='create' and source_row.cover is not null then
     update clubhub.courses set cover=source_row.cover,cover_id=gen_random_uuid() where id=cid;
   elsif image_data is not null then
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
commit;
