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
  function groups(h, course, clubs, lang, t, days, select) {
    const key = subject(course)
    if (!key) return null
    const options = clubs.filter(c => !c.archived && subject(c) === key)
    if (options.length < 2) return null
    return h('label', {className:'school-groups'}, t('Группы','Топтор'),
      h('select', {value:course.id, onChange:e => select(e.target.value)},
        ...options.map(c => h('option', {key:c.id, value:c.id},
          c.title[lang].split(' · ').slice(1).join(' · ') + ' · ' + days(c.days,lang) +
          ' ' + c.start + '–' + c.end + ' · ' + c.free + '/' + c.capacity))))
  }
  function notice(h, t) {
    return h('div', {className:'school-note'},
      h('strong', null, t('Примечание. ', 'Эскертүү. ')),
      t('За каждый пропуск без уважительной причины — штраф 200 сом.',
        'Себепсиз калтырылган ар бир сабак үчүн 200 сом айып пул салынат.'))
  }
  return {image, price, groups, notice, samplePhone}
})()
