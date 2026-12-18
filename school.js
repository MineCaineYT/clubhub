// Each group has its own course ID, capacity, roster and enrollment history.
const school = (() => {
  const samples = {
    english: '314 782', kyrgyz: '862 405', chemistry: '497 156', volley: '621 904',
    wrestling: '358 472', arab: '769 218', tog: '582 649', football: '903 541'
  }
  function family(course) {
    return course?.subjectKey || course?.id?.replace(/^(school-[a-z]+)-[0-9]+$/, '$1')
  }
  function subject(course) {
    const key = /^school-([a-z]+)$/.exec(family(course))?.[1]
    return Object.hasOwn(samples, key) ? key : null
  }
  function image(course) {
    const key = subject(course)
    return key && './media/school/' + key + '.webp'
  }
  const periods = {
    quarter:['За четверть','Чейрекке'],
    month:['За месяц','Айына'],
    lesson:['За занятие','Бир сабакка'],
    year:['За год','Жылына'],
    course:['За весь курс','Бүт курс үчүн']
  }
  function terms(course) {
    return course.terms ?? {
      amount:subject(course)==='arab'?1000:0, period:'quarter',
      note:{ru:'За каждый пропуск без уважительной причины — штраф 200 сом.',
        ky:'Себепсиз калтырылган ар бир сабак үчүн 200 сом айып пул салынат.'}
    }
  }
  function price(course, lang) {
    const {amount,period}=terms(course)
    if(!amount)return lang==='ru'?'Бесплатно':'Акысыз'
    const sum=String(amount).replace(/\B(?=(\d{3})+(?!\d))/g,' ')+' сом'
    const [ru,ky]=periods[period]
    return lang==='ru'?sum+' '+ru.toLowerCase():ky+' '+sum
  }
  function samplePhone(course, t) {
    if(course.teacherConfigured)return null
    const key = subject(course)
    return key && '+996 000 ' + samples[key] + t(' (пример)', ' (үлгү)')
  }
  function title(course, lang) {
    if (course.baseTitle) return course.baseTitle[lang]
    return subject(course) ? course.title[lang].split(' · ')[0] : course.title[lang]
  }
  function heading(course, clubs, lang) {
    const key = family(course)
    const names = clubs.filter(c=>!c.archived && family(c)===key).map(c=>title(c,lang))
    return [...new Set(names)].join(' / ')
  }
  // Filter individual schedules before merging so a weekday and a free seat
  // must match the same group.
  function catalog(clubs, all=clubs) {
    const cards = new Map()
    for (const c of clubs) {
      if (c.archived) continue
      const key = family(c)
      if (!cards.has(key)) cards.set(key, {
        ...c, title:{ru:heading(c,all,'ru'),ky:heading(c,all,'ky')}, free:0, days:0, count:0
      })
      const card = cards.get(key)
      if(card.teacher!==c.teacher&&!card.teacher.split(' · ').includes(c.teacher))card.teacher+=' · '+c.teacher
      card.count++
      card.free += Math.max(0,c.free)
      card.days |= c.days
    }
    return [...cards.values()]
  }
  function summary(card, lang) {
    if (card.count === 1) return card.start + '–' + card.end
    return card.count + (lang === 'ru' ? (card.count < 5 ? ' группы' : ' групп') : ' топ')
  }
  function members(initial, clubs) {
    const key = family(initial)
    return key ? clubs.filter(c=>!c.archived && family(c)===key) : [initial]
  }
  function groupNumber(c) {
    if (c.groupNumber !== undefined) return c.groupNumber
    return c.title.ru.match(/Группа\s+(\d+)/i)?.[1]
  }
  function roomKey(label) {
    const key=(label||'').toLowerCase().replace(/[\s№#.]/g,'')
      .replace(/^(кабинет|каб|класс|аудитория|ауд|room)-?([0-9])/,'$2')
      .replace(/([0-9])-?(кабинет|каб|класс|аудитория|ауд)$/,'$1')
    return ['','-','—','уточняется','такталууда','неуказано','неуказан','онлайн','online'].includes(key)?'':key
  }
  function sameRoom(a,b) {
    const keys=[roomKey(a?.ru),roomKey(a?.ky)].filter(Boolean)
    return keys.includes(roomKey(b?.ru))||keys.includes(roomKey(b?.ky))
  }
  function resourceConflict(clubs,operation,course,fields,resource,matches) {
    const active=clubs.filter(c=>!c.archived)
    let targets=[]
    if(operation==='subject') {
      targets=active.filter(c=>family(c)===family(course)&&!c[resource+'Override'])
        .map(c=>({...c,[resource]:fields[resource]}))
    } else if(operation==='restore') targets=[course]
    else if(operation==='create'||(operation==='update'&&!course.archived)) {
      targets=[{...course,...fields,id:course.id}]
    }
    const changed=new Set(targets.map(c=>c.id))
    const others=active.filter(c=>!changed.has(c.id))
    for(const a of targets){
      for(const b of others){
        const days=a.days&b.days
        const start=a.start>b.start?a.start:b.start
        const end=a.end<b.end?a.end:b.end
        if(days && start<end && matches(a[resource],b[resource]))return {a,b,days,start,end}
      }
      others.push(a)
    }
    return null
  }
  function roomConflict(clubs,operation,course,fields) {
    return resourceConflict(clubs,operation,course,fields,'room',sameRoom)
  }
  function sameTeacher(a,b) {
    const key=value=>(value||'').normalize('NFC').trim().replace(/\s+/g,' ').toLowerCase()
    return !!key(a)&&key(a)===key(b)
  }
  function teacherConflict(clubs,operation,course,fields) {
    return resourceConflict(clubs,operation,course,fields,'teacher',sameTeacher)
  }
  // Half-open intervals: an end time equal to the next start is allowed.
  function schedulePairs(courses){
    const pairs=[]
    const groups=courses.filter(c=>!c.archived)
    for(let i=0;i<groups.length;i++){
      const a=groups[i]
      for(let j=i+1;j<groups.length;j++){
        const b=groups[j],days=a.days&b.days
        if(!days||a.start>=b.end||b.start>=a.end)continue
        pairs.push({a,b,days,start:a.start>b.start?a.start:b.start,end:a.end<b.end?a.end:b.end,
          room:sameRoom(a.room,b.room),teacher:sameTeacher(a.teacher,b.teacher),available:a.free>0&&b.free>0})
      }
    }
    return pairs
  }
  function contactLabel(course,t) {
    const {phone,whatsapp}=course.teacherContact||{}
    if(!phone&&!whatsapp)return samplePhone(course,t)||''
    if(phone===whatsapp)return t('Тел. и WhatsApp','Тел. жана WhatsApp')+' · '+phone
    return [phone,whatsapp&&'WhatsApp · '+whatsapp].filter(Boolean).join(' · ')
  }
  function gradeHint(groups,lang) {
    const grades=[...new Set(groups.flatMap(c=>c.grades??[7,8,9,10,11]))].sort((a,b)=>a-b)
    if(!grades.length)return null
    const first=grades[0],last=grades[grades.length-1]
    const range=grades.length>1 && last-first+1===grades.length ? first+'–'+last : grades.join(', ')
    const label=grades.length===1
      ? (lang==='ky'?first+'-класс (A–Z)':first+'-й класс (буква A–Z)')
      : 'Класс ('+range+(lang==='ky'?', A–Z)':', буква A–Z)')
    const sample=grades.length>3?[first,grades[Math.floor(grades.length/2)],last]:grades
    return {label,range,example:first+'A',placeholder:sample.map((n,i)=>n+'ABC'[i]).join(', ')}
  }
  function useGroups(React, initial, {state,lang,t}, days) {
    const [grade,setGrade] = React.useState('')
    const [choice,choose] = React.useState('')
    const all = members(initial,state.clubs)
    const separateRooms=all.some(c=>c.room?.[lang]!==initial.room?.[lang])
    const perGroup=all.some(c=>c.teacher!==initial.teacher ||
      c.teacherContact?.phone!==initial.teacherContact?.phone ||
      c.teacherContact?.whatsapp!==initial.teacherContact?.whatsapp ||
      !!c.teacherConfigured!==!!initial.teacherConfigured)
    const mixed = all.some(c=>title(c,lang)!==title(initial,lang))
    const graded = all.some(c=>c.grades?.length)
    const hint = gradeHint(all,lang)
    const number = Number(grade.trim().match(/^(1[01]|[789])(?:\s*[a-z])?$/i)?.[1])
    const matching = !graded || !number ? all : all.filter(c=>!c.grades || c.grades.includes(number))
    const available = matching.filter(c=>c.free>0)
    // A numbered group always requires an explicit choice, even if its sibling is full.
    const manual = matching.length>1 || matching.some(groupNumber)
    const selected = available.find(c=>c.id===choice) || (!manual && available[0]) || null
    const course = selected || available.find(c=>c.id===initial.id) || available[0] || matching[0] || initial
    const ready = !!selected && (!graded || !!number)
    const h = React.createElement
    function schedules(editing, busy, clear) {
      if (all.length===1 && !graded && !manual) return null
      if (!matching.length)
        return h('p',{role:'status',className:'warning'},t('Для этого класса групп нет.','Бул класс үчүн топтор жок.')+t(' Доступные классы — ',' Жеткиликтүү класстар — ')+hint.range+'.')
      return h('fieldset',{className:'group-list',disabled:busy},
        h('legend',null,editing && manual && available.length>0 ? t('Выбери группу','Топту танда') : t('Расписание и места','Жадыбал жана орундар')),
        graded && !number && h('small',null,t('При записи покажем группы твоего класса.','Катталууда классыңа ылайыктуу топтор көрсөтүлөт.')),
        ...matching.map(c=>{
          const open = c.free>0
          const active = editing && selected?.id===c.id
          const label = mixed ? c.title[lang] : c.title[lang].split(' · ').slice(1).join(' · ') || c.title[lang]
          return h(editing?'button':'div',editing?{type:'button',key:c.id,disabled:!open,'aria-pressed':active,
            onClick:()=>{choose(c.id);clear()}}:{key:c.id,className:'group-preview'},
            h('span',null,h('strong',null,active?'✓ '+label:label),h('small',null,days(c.days,lang)+' · '+c.start+'–'+c.end),
              separateRooms&&h('small',{className:'group-location'},t('Место','Өтүүчү жер')+' · '+c.room[lang]),
              perGroup&&h('small',{className:'group-instructor'},c.teacher),
              perGroup&&contactLabel(c,t)&&h('small',null,contactLabel(c,t))),
            h('span',null,open ? t('Свободно','Бош орун') : t('Мест нет','Орун жок'),
              h('strong',null,Math.max(0,c.free)+' / '+c.capacity)))
        }))
    }
    return {course,grade,perGroup,separateRooms,hint,ready,schedules,selected,multiple:all.length>1 || graded || manual,
      any:all.some(c=>c.free>0),setGrade(value) {
        setGrade(value)
        if (graded && number!==parseInt(value,10) && number) choose('')
      }}
  }
  function notice(h, t, course) {
    const {note}=terms(course)
    const text=t(note.ru,note.ky||note.ru)
    if(!text)return null
    return h('div', {className:'school-note'},
      h('strong', null, t('Примечание. ', 'Эскертүү. ')),text)
  }
  return {schedulePairs,sameTeacher,teacherConflict,gradeHint, roomKey, sameRoom, roomConflict, family, title, image, terms, periods, price, catalog, heading, summary, members, groupNumber, useGroups, notice, samplePhone}
})()
