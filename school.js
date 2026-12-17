// Each group has its own course ID, capacity, roster and enrollment history.
const school = (() => {
  const samples = {
    english: '314 782', kyrgyz: '862 405', chemistry: '497 156', volley: '621 904',
    wrestling: '358 472', arab: '769 218', tog: '582 649', football: '903 541'
  }
  function subject(course) {
    const key = /^school-([a-z]+)-\d+$/.exec(course?.id)?.[1]
    return Object.hasOwn(samples, key) ? key : null
  }
  function image(course) {
    const key = subject(course)
    return key && './media/school/' + key + '.webp'
  }
  function price(course, lang) {
    return subject(course) === 'arab'
      ? (lang === 'ru' ? '1 000 сом за четверть' : 'Чейрекке 1 000 сом')
      : (lang === 'ru' ? 'Бесплатно' : 'Акысыз')
  }
  function samplePhone(course, t) {
    const key = subject(course)
    return key && '+996 000 ' + samples[key] + t(' (пример)', ' (үлгү)')
  }
  function title(course, lang) {
    return subject(course) ? course.title[lang].split(' · ')[0] : course.title[lang]
  }
  function heading(course, clubs, lang) {
    const key = subject(course)
    if (!key) return course.title[lang]
    const names = clubs.filter(c=>!c.archived && subject(c)===key).map(c=>title(c,lang))
    return [...new Set(names)].join(' / ')
  }
  // Filter individual schedules before merging so a weekday and a free seat
  // must match the same group.
  function catalog(clubs, all=clubs) {
    const cards = new Map()
    for (const c of clubs) {
      if (c.archived) continue
      const key = subject(c) ? 'school:'+subject(c) : c.id
      if (!cards.has(key)) cards.set(key, {
        ...c, title:{ru:heading(c,all,'ru'),ky:heading(c,all,'ky')}, free:0, days:0, count:0
      })
      const card = cards.get(key)
      card.count++
      card.free += Math.max(0,c.free)
      card.days |= c.days
    }
    return [...cards.values()]
  }
  function summary(card, lang) {
    if (card.count === 1) return card.start + '–' + card.end
    return card.count + (lang === 'ru' ? ' группы' : ' топ')
  }
  function useGroups(React, initial, {state,lang,t}, days) {
    const [grade,setGrade] = React.useState('')
    const [choice,choose] = React.useState('')
    const key = subject(initial)
    const all = key ? state.clubs.filter(c=>!c.archived && subject(c)===key) : [initial]
    const mixed = all.some(c=>title(c,lang)!==title(initial,lang))
    const graded = all.some(c=>c.grades?.length)
    const number = Number(grade.trim().match(/^(1[01]|[789])(?:\s*[a-z])?$/i)?.[1])
    const matching = !graded || !number ? all : all.filter(c=>c.grades?.includes(number))
    const available = matching.filter(c=>c.free>0)
    const selected = available.find(c=>c.id===choice) || (available.length===1 ? available[0] : null)
    const course = selected || available.find(c=>c.id===initial.id) || available[0] || matching[0] || initial
    const ready = !!selected && (!graded || !!number)
    const h = React.createElement
    function schedules(editing, busy, clear) {
      if (all.length===1 && !graded) return null
      if (editing && graded && !number)
        return h('p',{className:'helper'},t('Введи класс, чтобы увидеть подходящие группы.','Топторду көрүү үчүн классыңды жаз.'))
      if (!matching.length)
        return h('p',{role:'status',className:'warning'},t('Для этого класса групп нет.','Бул класс үчүн топтор жок.'))
      return h('fieldset',{className:'group-list',disabled:busy},
        h('legend',null,editing && available.length>1 ? t('Выбери группу','Топту танда') : t('Расписание и места','Жадыбал жана орундар')),
        ...matching.map(c=>{
          const open = c.free>0
          const active = selected?.id===c.id
          const label = mixed ? c.title[lang] : c.title[lang].split(' · ').slice(1).join(' · ') || c.title[lang]
          return h('button',{type:'button',key:c.id,disabled:!open,'aria-pressed':active,
            onClick:()=>{choose(c.id);clear()}},
            h('span',null,h('strong',null,label),h('small',null,days(c.days,lang)+' · '+c.start+'–'+c.end)),
            h('span',null,open ? t('Свободно','Бош орун') : t('Мест нет','Орун жок'),
              h('strong',null,Math.max(0,c.free)+' / '+c.capacity)))
        }))
    }
    return {course,grade,ready,schedules,selected,multiple:all.length>1 || graded,
      any:all.some(c=>c.free>0),setGrade(value) {
        setGrade(value)
        if (graded && number!==parseInt(value,10) && number) choose('')
      }}
  }
  function notice(h, t) {
    return h('div', {className:'school-note'},
      h('strong', null, t('Примечание. ', 'Эскертүү. ')),
      t('За каждый пропуск без уважительной причины — штраф 200 сом.',
        'Себепсиз калтырылган ар бир сабак үчүн 200 сом айып пул салынат.'))
  }
  return {image, price, catalog, heading, summary, useGroups, notice, samplePhone}
})()
