// The existing app owns routing, data refresh, filters and enrollment dialogs.
// Inject its React instance and shared components so Pages needs no build step.
window.createClubViews = function (React, { Card, Search, Filters, Grid, icons, categories, days }) {
  const h = React.createElement
  const storageKey = 'clubhub.saved.v1'
  const paths = {
    bookmark: 'M6 3h12v18l-6-4-6 4z',
    calendar: 'M4 5h16v16H4zM4 10h16M8 3v4m8-4v4M8 14h1m3 0h1m3 0h1M8 17h1m3 0h1',
    arrow: 'M4 12h16m-7-7 7 7-7 7',
    down: 'M12 4v16m-7-7 7 7 7-7',
    close: 'M6 6l12 12M18 6 6 18'
  }
  function icon(name, filled = false) {
    return h('svg', {viewBox:'0 0 24 24', width:19, height:19, 'aria-hidden':true,
      stroke:'currentColor', strokeWidth:1.9, strokeLinecap:'round', strokeLinejoin:'round',
      fill:filled ? 'currentColor' : 'none'}, h('path', {d:paths[name]}))
  }

  function readSaved() {
    try {
      const ids = JSON.parse(localStorage.getItem(storageKey))
      if (Array.isArray(ids)) return new Set(ids.filter(id => typeof id === 'string'))
    } catch { /* Storage may be disabled. */ }
    return new Set()
  }
  function useSaved() {
    const [ids, setIds] = React.useState(readSaved)
    const [temporary, setTemporary] = React.useState(false)
    React.useEffect(() => {
      function sync(event) {
        if (event.key === storageKey || event.key === null) setIds(readSaved())
      }
      window.addEventListener('storage', sync)
      return () => window.removeEventListener('storage', sync)
    }, [])
    function toggle(id) {
      const next = new Set(ids)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      setIds(next)
      try {
        localStorage.setItem(storageKey, JSON.stringify([...next]))
        setTemporary(false)
      } catch { setTemporary(true) }
    }
    return {ids, toggle, temporary}
  }

  function Navigation({page, go, t}) {
    const links = [
      ['catalog', t('Каталог','Каталог')],
      ['schedule', t('Расписание','Жадыбал')],
      ['saved', t('Избранное','Тандалгандар')],
      ['students', t('Заявки','Өтүнмөлөр')],
      ['parents', t('Ученики','Окуучулар')]
    ]
    return h('nav', {'aria-label':t('Навигация','Багыттоо')},
      links.map(([key, title]) => h('button', {key, 'aria-current':page === key ? 'page' : undefined,
        onClick:() => go(key)}, title)))
  }

  function Hero({t, browse, go}) {
    return h('section', {className:'billboard'},
      h('img', {className:'still', src:'./media/clubhouse.webp', alt:'', fetchPriority:'high'}),
      h('div', {className:'headline'},
        h('div', {className:'kicker'}, t('Школьные кружки','Мектеп ийримдери')),
        h('h1', null, t('Найди свой','Өз ийримиңди'), ' ', h('em', null, t('кружок','тап')), h('span', null, '.')),
        h('div', {className:'bill-actions'},
          h('button', {className:'browse', onClick:browse}, t('Выбрать кружок','Ийрим тандоо'), icon('down')),
          h('button', {onClick:() => go('schedule')}, icon('calendar'), t('Расписание','Жадыбал')))))
  }

  function Toolbar({t, lang, query, search, category, choose, day, setDay, available, setAvailable, filters}) {
    return h('div', {className:'tools'},
      h('div', {className:'chips'}, ['all','sport','language','strategy'].map(key =>
        h('button', {key, 'aria-pressed':key === category, onClick:() => choose(key)},
          h(key === 'all' ? Grid : icons[key], {size:16}),
          key === 'all' ? t('Все','Баары') : categories[key][lang]))),
      h('label', {className:'search'}, h(Search, {size:18}),
        h('input', {type:'search', value:query, onChange:event => search(event.target.value),
          'aria-label':t('Поиск кружка или преподавателя','Ийримди же мугалимди издөө'),
          placeholder:t('Кружок или преподаватель','Ийрим же мугалим')})),
      h('button', {className:'secondary filter', onClick:filters},
        h(Filters, {size:17}), t('Фильтры','Чыпкалар')),
      (day >= 0 || available) && h('div', {className:'active-filters'},
        day >= 0 && h('button', {onClick:() => setDay(-1)}, days[lang][day], icon('close')),
        available && h('button', {onClick:() => setAvailable(false)}, t('Есть места','Бош орун бар'), icon('close'))))
  }

  function Timetable({clubs, lang, t, day, open, go, page}) {
    const sorted = [...clubs].sort((a,b) => a.start.localeCompare(b.start))
    return h('div', {className:'timetable'},
      days[lang].map((label, index) => {
        if (day >= 0 && day !== index) return null
        const lessons = sorted.filter(club => club.days & (1 << index))
        if (!lessons.length) return null
        return h('section', {key:index, className:'school-day'},
          h('h2', null, label),
          lessons.map(club => {
            const overlaps = page === 'saved' && lessons.some(other =>
              other.id !== club.id && other.start < club.end && club.start < other.end)
            return h('button', {key:club.id, onClick:() => open(club.id)},
            h('time', null, club.start, '–', club.end),
            h('span', null, h('b', null, club.title[lang]), h('small', null, club.teacher),
              overlaps && h('small', {className:'overlap'}, t('Совпадает время занятий','Сабактардын убактысы дал келет'))),
            h('span', null, club.room?.[lang] || club.room?.ru), icon('arrow'))
          }))
      }),
      h('button', {className:'secondary', onClick:() => go('conflicts')},
        t('Все пересечения расписания','Жадыбалдагы бардык дал келүүлөр'), icon('arrow')))
  }

  function select(props) {
    const favorites = props.page === "saved"
    const {saved} = props
    const all = props.clubs.filter(c => !favorites || saved.ids.has(c.id))
    const q = props.query.trim().toLowerCase()
    const clubs = all.filter(c => (props.category === 'all' || props.category === c.category)
      && (props.day < 0 || (c.days & (1 << props.day)))
      && (!props.available || c.free > 0)
      && [c.title.ru,c.title.ky,c.teacher].join(' ').toLowerCase().includes(q))
    return {all, clubs}
  }

  function Catalog(props) {
    const {page, t, lang, go, browse, anchor, open, reset, online, saved} = props
    const favorites = page === 'saved'
    const calendar = page === 'schedule'
    const home = page === 'catalog'
    const [plan, showPlan] = React.useState(false)
    const title = favorites ? t('Избранное','Тандалгандар') : calendar ?
      t('Расписание','Жадыбал') : t('Каталог кружков','Ийримдер каталогу')
    const {all, clubs} = props.results
    const empty = !all.length
    function bookmark(c) {
      const active = saved.ids.has(c.id)
      const label = active ? t('Убрать из избранного','Тандалгандардан алып салуу') : t('В избранное','Тандалгандарга кошуу')
      return h('button', {className:'bookmark', 'aria-pressed':active, title:label,
        'aria-label':label + ' · ' + c.title[lang], onClick:() => saved.toggle(c.id)}, icon('bookmark', active))
    }
    function results() {
      if (!online) return h('div', {className:'empty'},
        h('button', {className:'primary', onClick:() => location.reload()}, t('Повторить загрузку','Кайра жүктөө')))
      if (!clubs.length) return h('div', {className:'empty'},
        h('h2', null, !empty ? t('Ничего не найдено','Эч нерсе табылган жок') :
          favorites ? t('Сохраняй кружки по значку закладки','Ийримдерди кыстарма аркылуу сакта') :
          t('Кружков пока нет','Азырынча ийримдер жок')),
        !empty ? h('button', {className:'secondary', onClick:reset}, t('Сбросить поиск и фильтры','Издөөнү жана чыпкаларды тазалоо')) :
          favorites && h('button', {className:'primary', onClick:browse}, t('К каталогу','Каталогго')))
      if (calendar || (favorites && plan)) return h(Timetable, {...props, clubs})
      return h('div', {className:'catalog-grid'}, clubs.map(c =>
        h('div', {key:c.id, className:'tile'}, h(Card, {c, lang, open:() => open(c.id)}), bookmark(c))))
    }
    return h(React.Fragment, null,
      home && h(Hero, {t, browse, go}),
      h('section', {className:'catalog', ref:anchor},
        h(home ? 'h2' : 'h1', {className:'catalog-heading'}, title,
          online && h('small', {'aria-live':'polite'}, clubs.length)),
        favorites && !empty && h('div', {className:'plan-switch'},
          h('p', {className:'helper'}, plan ?
            t('Сравниваем время только у показанных кружков.', 'Көрсөтүлгөн ийримдердин убактысы гана салыштырылат.') :
            t('Подборка хранится в этом браузере.','Тандоо ушул браузерде сакталат.')),
          h('button', {className:'secondary', onClick:() => showPlan(!plan)}, plan ?
            h(Grid, {size:18}) : icon('calendar'), plan ? t('Карточки','Карточкалар') : t('Сравнить расписание','Жадыбалды салыштыруу'))),
        saved.temporary && h('p', {role:'status'}, t('Закладки доступны до перезагрузки страницы.','Кыстармалар барак жаңыртылганга чейин жеткиликтүү.')),
        online && !empty && h(Toolbar, props), results()),
      home && h('figure', {className:'motto'},
        h('blockquote', null, t('«Иногда любимое дело начинается с одного занятия после уроков».',
          '«Кээде сүйүктүү ишиң сабактан кийинки бир эле ийримден башталат».')),
        h('figcaption', null, t('Девиз ClubHub','ClubHub урааны'))))
  }
  return {Catalog, Navigation, useSaved, select}
}
