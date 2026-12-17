// The legacy course RPC accepts three broad types. More specific categories
// travel with each course's public settings through the same admin save.
const clubCategories = (() => {
  const groups = [
    ['Движение и здоровье','Спорт жана ден соолук','sport','M3 12h4l3-8 4 16 3-8h4',[
      ['sport','Спорт','Спорт'],['team','Командные игры','Командалык оюндар'],
      ['martial','Единоборства','Жекеме-жеке күрөш'],['fitness','Фитнес','Фитнес'],
      ['dance','Танцы','Бий'],['outdoors','Туризм','Туризм'],['health','Здоровье','Ден соолук']]],
    ['Языки и общение','Тилдер жана баарлашуу','language','M4 4h16v12H9l-5 4z M8 8h8 M8 12h5',[
      ['language','Языки','Тилдер'],['debate','Дебаты','Дебаттар'],['speaking','Ораторское искусство','Чечендик өнөр'],
      ['literature','Литература','Адабият'],['writing','Писательский клуб','Жазуучулар клубу']]],
    ['Наука и интеллект','Илим жана ой жүгүртүү','strategy','M9 3h6 M10 3v6L4 19q-1 2 2 2h12q3 0 2-2L14 9V3 M8 14h8',[
      ['strategy','Интеллект','Интеллект'],['math','Математика','Математика'],['physics','Физика','Физика'],
      ['chemistry','Химия','Химия'],['biology','Биология','Биология'],['astronomy','Астрономия','Астрономия'],
      ['research','Исследования','Изилдөө'],['games','Настольные игры','Үстөл оюндары']]],
    ['Технологии','Технологиялар','strategy','M7 7l-5 5 5 5 M17 7l5 5-5 5 M14 4l-4 16',[
      ['coding','Программирование','Программалоо'],['robotics','Робототехника','Робототехника'],
      ['ai','Искусственный интеллект','Жасалма интеллект'],['web','Веб-разработка','Веб-иштеп чыгуу'],
      ['engineering','Инженерия','Инженерия'],['modeling','3D-моделирование','3D-моделдөө'],
      ['electronics','Электроника','Электроника'],['esports','Киберспорт','Киберспорт']]],
    ['Творчество и сцена','Чыгармачылык жана сахна','strategy','M9 17V5l11-2v12 M9 17a3 3 0 1 1-6 0 3 3 0 0 1 6 0 M20 15a3 3 0 1 1-6 0 3 3 0 0 1 6 0',[
      ['art','Рисование','Сүрөт тартуу'],['design','Дизайн','Дизайн'],['music','Музыка','Музыка'],
      ['singing','Вокал','Ырдоо'],['theatre','Театр','Театр'],['crafts','Рукоделие','Кол өнөрчүлүк'],
      ['cooking','Кулинария','Ашпозчулук']]],
    ['Медиа','Медиа','strategy','M3 7h4l2-3h6l2 3h4v13H3z M16 13a4 4 0 1 1-8 0 4 4 0 0 1 8 0',[
      ['photo','Фотография','Фотография'],['film','Кино и видео','Кино жана видео'],
      ['journalism','Журналистика','Журналистика'],['animation','Анимация','Анимация']]],
    ['Общество и проекты','Коом жана долбоорлор','strategy','M12 21S2 15 2 8a5 5 0 0 1 10 0 5 5 0 0 1 10 0c0 7-10 13-10 13Z',[
      ['volunteer','Волонтёрство','Ыктыярчылык'],['ecology','Экология','Экология'],['history','История','Тарых'],
      ['business','Предпринимательство','Ишкердик'],['finance','Финансы','Каржы'],['leadership','Лидерство','Лидерлик'],
      ['career','Профориентация','Кесип тандоо'],['other','Другое','Башка']]]
  ].map(([ru,ky,base,path,items],index)=>({ru,ky,items:items.map(([id,ru,ky])=>({id,ru,ky,base,path,index}))}))
  const byId=Object.fromEntries(groups.flatMap(g=>g.items.map(c=>[c.id,c])))
  const custom={ru:'Свои категории',ky:'Өз багыттарым',items:[]}
  function register(item){
    if (!item?.id || !item.ru || !item.ky) throw Error('invalid_category')
    if (byId[item.id]) return byId[item.id]
    if (!custom.items.length) groups.unshift(custom)
    const entry={...byId.other,...item}
    byId[item.id]=entry
    custom.items.push(entry)
    return entry
  }
  return {groups,byId,register}
})()
