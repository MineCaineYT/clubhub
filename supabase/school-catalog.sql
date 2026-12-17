-- One-time replacement. Keep former courses, rosters and receipts intact.
begin;
-- Archived demo enrollments must not block approval in a new group.
create or replace function clubhub.check_places(s jsonb)
returns void language plpgsql set search_path='' as $$
begin
 if exists(select from clubhub.applications where status='approved'
           group by club having count(*)>(s->club->>'capacity')::int)
 or exists(
   select from clubhub.applications a
   join clubhub.applications b on a.pupil=b.pupil and a.id<b.id
   join clubhub.courses c on c.id=a.club and not c.archived
   join clubhub.courses d on d.id=b.club and not d.archived
   where a.status='approved' and b.status='approved'
     and ((s->a.club->>'days')::int & (s->b.club->>'days')::int)<>0
     and s->a.club->>'start'<s->b.club->>'end'
     and s->b.club->>'start'<s->a.club->>'end'
 ) then raise sqlstate 'PT409' using message='conflict';end if;
end $$;

-- Recheck overlaps if the administrator reopens an archived group.
create or replace function clubhub.check_restored_group()
returns trigger language plpgsql set search_path='' as $$
begin
 perform clubhub.check_places((select data->'schedule' from clubhub.state where id=1));
 return new;
end $$;
revoke all on function clubhub.check_restored_group() from public,anon,authenticated;
create trigger check_restored_group after update of archived on clubhub.courses
 for each row when (old.archived and not new.archived)
 execute function clubhub.check_restored_group();
do $catalog$
declare
  entries jsonb := $items$[
{"id": "school-volley-1", "info": {"title": {"ru": "Волейбол", "ky": "Волейбол"}, "teacher": "Айдана Керимова", "category": "sport", "description": {"ru": "Отрабатываем подачу, приём и передачу мяча. Учимся играть в команде.", "ky": "Топту оюнга киргизип, тосуп жана өткөрүп берүүнү үйрөнөбүз. Команда менен ойнойбуз."}, "room": {"ru": "Уточняется", "ky": "Такталууда"}}, "slot": {"days": 10, "start": "15:25", "end": "16:15", "capacity": 25, "teacherContact": {}}},
{"id": "school-tog-1", "info": {"title": {"ru": "Тогуз коргоол", "ky": "Тогуз коргоол"}, "teacher": "Эрмек Садыков", "category": "strategy", "description": {"ru": "Разбираем правила, учимся считать ходы и играем учебные партии.", "ky": "Эрежелерди талдап, жүрүштөрдү эсептегенди үйрөнөбүз жана машыгуу оюндарын өткөрөбүз."}, "room": {"ru": "Уточняется", "ky": "Такталууда"}}, "slot": {"days": 5, "start": "16:10", "end": "17:00", "capacity": 25, "teacherContact": {}}},
{"id": "school-english-1", "info": {"title": {"ru": "Английский язык (дополнительные уроки) · 7–8 классы", "ky": "Англис тили (кошумча сабак) · 7–8-класстар"}, "teacher": "Алина Бекова", "category": "language", "description": {"ru": "Практикуем разговорную речь, повторяем грамматику и разбираем школьные задания.", "ky": "Англисче сүйлөшүп, грамматиканы кайталайбыз жана мектеп тапшырмаларын талдайбыз."}, "room": {"ru": "Уточняется", "ky": "Такталууда"}}, "slot": {"days": 10, "start": "15:20", "end": "16:10", "capacity": 25, "teacherContact": {}}},
{"id": "school-english-2", "info": {"title": {"ru": "Английский язык (дополнительные уроки) · 9 класс · Группа 1", "ky": "Англис тили (кошумча сабак) · 9-класс · 1-топ"}, "teacher": "Алина Бекова", "category": "language", "description": {"ru": "Практикуем разговорную речь, повторяем грамматику и разбираем школьные задания.", "ky": "Англисче сүйлөшүп, грамматиканы кайталайбыз жана мектеп тапшырмаларын талдайбыз."}, "room": {"ru": "Уточняется", "ky": "Такталууда"}}, "slot": {"days": 4, "start": "15:20", "end": "16:10", "capacity": 25, "teacherContact": {}}},
{"id": "school-english-3", "info": {"title": {"ru": "Английский язык (дополнительные уроки) · 9 класс · Группа 2", "ky": "Англис тили (кошумча сабак) · 9-класс · 2-топ"}, "teacher": "Алина Бекова", "category": "language", "description": {"ru": "Практикуем разговорную речь, повторяем грамматику и разбираем школьные задания.", "ky": "Англисче сүйлөшүп, грамматиканы кайталайбыз жана мектеп тапшырмаларын талдайбыз."}, "room": {"ru": "Уточняется", "ky": "Такталууда"}}, "slot": {"days": 1, "start": "16:15", "end": "17:00", "capacity": 25, "teacherContact": {}}},
{"id": "school-kyrgyz-1", "info": {"title": {"ru": "Кыргызский язык (дополнительные уроки) · 7–8 классы · Группа 1", "ky": "Кыргыз тили (кошумча сабак) · 7–8-класстар · 1-топ"}, "teacher": "Назгүл Токтосунова", "category": "language", "description": {"ru": "Тренируем устную речь и письмо, читаем и обсуждаем тексты на кыргызском языке.", "ky": "Кыргызча сүйлөп, жазууга машыгабыз. Тексттерди окуп, талкуулайбыз."}, "room": {"ru": "Уточняется", "ky": "Такталууда"}}, "slot": {"days": 4, "start": "15:20", "end": "16:10", "capacity": 25, "teacherContact": {}}},
{"id": "school-kyrgyz-2", "info": {"title": {"ru": "Кыргызский язык (дополнительные уроки) · 7–8 классы · Группа 2", "ky": "Кыргыз тили (кошумча сабак) · 7–8-класстар · 2-топ"}, "teacher": "Назгүл Токтосунова", "category": "language", "description": {"ru": "Тренируем устную речь и письмо, читаем и обсуждаем тексты на кыргызском языке.", "ky": "Кыргызча сүйлөп, жазууга машыгабыз. Тексттерди окуп, талкуулайбыз."}, "room": {"ru": "Уточняется", "ky": "Такталууда"}}, "slot": {"days": 1, "start": "16:15", "end": "17:00", "capacity": 25, "teacherContact": {}}},
{"id": "school-kyrgyz-3", "info": {"title": {"ru": "Кыргызский язык (дополнительные уроки) · 9 класс", "ky": "Кыргыз тили (кошумча сабак) · 9-класс"}, "teacher": "Назгүл Токтосунова", "category": "language", "description": {"ru": "Тренируем устную речь и письмо, читаем и обсуждаем тексты на кыргызском языке.", "ky": "Кыргызча сүйлөп, жазууга машыгабыз. Тексттерди окуп, талкуулайбыз."}, "room": {"ru": "Уточняется", "ky": "Такталууда"}}, "slot": {"days": 10, "start": "15:20", "end": "16:10", "capacity": 25, "teacherContact": {}}},
{"id": "school-chemistry-1", "info": {"title": {"ru": "Химия (дополнительные уроки) · 7 класс · Группа 1", "ky": "Химия (кошумча сабак) · 7-класс · 1-топ"}, "teacher": "Данияр Осмонов", "category": "strategy", "description": {"ru": "Решаем задачи, составляем формулы и учимся уравнивать химические реакции.", "ky": "Маселелерди чыгарып, формулаларды түзөбүз жана химиялык реакцияларды теңдейбиз."}, "room": {"ru": "Уточняется", "ky": "Такталууда"}}, "slot": {"days": 2, "start": "15:20", "end": "16:10", "capacity": 25, "teacherContact": {}, "category": "chemistry"}},
{"id": "school-chemistry-2", "info": {"title": {"ru": "Химия (дополнительные уроки) · 7 класс · Группа 2", "ky": "Химия (кошумча сабак) · 7-класс · 2-топ"}, "teacher": "Данияр Осмонов", "category": "strategy", "description": {"ru": "Решаем задачи, составляем формулы и учимся уравнивать химические реакции.", "ky": "Маселелерди чыгарып, формулаларды түзөбүз жана химиялык реакцияларды теңдейбиз."}, "room": {"ru": "Уточняется", "ky": "Такталууда"}}, "slot": {"days": 4, "start": "16:15", "end": "17:00", "capacity": 25, "teacherContact": {}, "category": "chemistry"}},
{"id": "school-chemistry-3", "info": {"title": {"ru": "Химия (дополнительные уроки) · 8 класс", "ky": "Химия (кошумча сабак) · 8-класс"}, "teacher": "Данияр Осмонов", "category": "strategy", "description": {"ru": "Решаем задачи, составляем формулы и учимся уравнивать химические реакции.", "ky": "Маселелерди чыгарып, формулаларды түзөбүз жана химиялык реакцияларды теңдейбиз."}, "room": {"ru": "Уточняется", "ky": "Такталууда"}}, "slot": {"days": 4, "start": "15:20", "end": "16:10", "capacity": 25, "teacherContact": {}, "category": "chemistry"}},
{"id": "school-chemistry-4", "info": {"title": {"ru": "Химия (дополнительные уроки) · 9 класс", "ky": "Химия (кошумча сабак) · 9-класс"}, "teacher": "Данияр Осмонов", "category": "strategy", "description": {"ru": "Решаем задачи, составляем формулы и учимся уравнивать химические реакции.", "ky": "Маселелерди чыгарып, формулаларды түзөбүз жана химиялык реакцияларды теңдейбиз."}, "room": {"ru": "Уточняется", "ky": "Такталууда"}}, "slot": {"days": 2, "start": "16:15", "end": "17:00", "capacity": 25, "teacherContact": {}, "category": "chemistry"}},
{"id": "school-wrestling-1", "info": {"title": {"ru": "Борьба · Группа 1", "ky": "Күрөш · 1-топ"}, "teacher": "Бакыт Асанов", "category": "sport", "description": {"ru": "Изучаем стойку, захваты и безопасные приёмы борьбы под руководством тренера.", "ky": "Машыктыруучунун жетекчилиги менен туура турууну, кармоону жана коопсуз күрөш ыкмаларын үйрөнөбүз."}, "room": {"ru": "Уточняется", "ky": "Такталууда"}}, "slot": {"days": 10, "start": "15:20", "end": "16:10", "capacity": 25, "teacherContact": {}}},
{"id": "school-wrestling-2", "info": {"title": {"ru": "Борьба · Группа 2", "ky": "Күрөш · 2-топ"}, "teacher": "Бакыт Асанов", "category": "sport", "description": {"ru": "Изучаем стойку, захваты и безопасные приёмы борьбы под руководством тренера.", "ky": "Машыктыруучунун жетекчилиги менен туура турууну, кармоону жана коопсуз күрөш ыкмаларын үйрөнөбүз."}, "room": {"ru": "Уточняется", "ky": "Такталууда"}}, "slot": {"days": 10, "start": "16:15", "end": "17:00", "capacity": 25, "teacherContact": {}}},
{"id": "school-arab-1", "info": {"title": {"ru": "Арабский язык · Группа 1", "ky": "Араб тили · 1-топ"}, "teacher": "Самат Ибраимов", "category": "language", "description": {"ru": "Изучаем арабский алфавит, тренируем произношение и читаем короткие тексты.", "ky": "Араб алфавитин үйрөнүп, туура айтууга машыгабыз жана кыска тексттерди окуйбуз."}, "room": {"ru": "Уточняется", "ky": "Такталууда"}}, "slot": {"days": 5, "start": "16:10", "end": "16:55", "capacity": 25, "teacherContact": {}}},
{"id": "school-arab-2", "info": {"title": {"ru": "Арабский язык · Группа 2", "ky": "Араб тили · 2-топ"}, "teacher": "Самат Ибраимов", "category": "language", "description": {"ru": "Изучаем арабский алфавит, тренируем произношение и читаем короткие тексты.", "ky": "Араб алфавитин үйрөнүп, туура айтууга машыгабыз жана кыска тексттерди окуйбуз."}, "room": {"ru": "Уточняется", "ky": "Такталууда"}}, "slot": {"days": 5, "start": "17:00", "end": "17:45", "capacity": 25, "teacherContact": {}}},
{"id": "school-football-1", "info": {"title": {"ru": "Футбол", "ky": "Футбол"}, "teacher": "Азамат Муратов", "category": "sport", "description": {"ru": "Тренируем ведение мяча, передачи и удары по воротам. Играем короткие матчи.", "ky": "Топту алып жүрүүгө, өткөрүп берүүгө жана дарбазага тебүүгө машыгабыз. Кыска оюндарды өткөрөбүз."}, "room": {"ru": "Уточняется", "ky": "Такталууда"}}, "slot": {"days": 5, "start": "16:10", "end": "17:00", "capacity": 25, "teacherContact": {}}}
  ]$items$;
  slots jsonb;
begin
  perform 1 from clubhub.state where id=1 for update;
  if not found then raise exception 'Missing school state'; end if;
  if exists(select from clubhub.courses where id like 'school-%') then
    raise exception 'School catalog already installed';
  end if;
  update clubhub.courses set archived=true where not archived and id in
    ('table','english','arabic','chess','football','chinese','volleyball','judo',
     'club-bf72b450-dfa8-45d0-b3b5-b4817cd5a4e6');
  insert into clubhub.courses(id,info)
    select item->>'id',item->'info' from jsonb_array_elements(entries) item;
  select jsonb_object_agg(item->>'id',item->'slot') into slots from jsonb_array_elements(entries) item;
  update clubhub.state set data=jsonb_set(data,'{schedule}',(data->'schedule') || slots),
    revision=revision+1 where id=1;
end $catalog$;
commit;
