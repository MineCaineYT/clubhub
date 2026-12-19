// The public app and the lazy admin module share a single React instance.
function createClubViews(React, readCodes){
 const {useState,useEffect}=React
 const levels=[7,8,9,10,11]
 const weekdays={ru:['Понедельник','Вторник','Среда','Четверг','Пятница','Суббота'],ky:['Дүйшөмбү','Шейшемби','Шаршемби','Бейшемби','Жума','Ишемби']}
 const active=c=>!c.archived
 const eligible=(c,grade)=>!grade||!c.grades?.length||c.grades.includes(Number(grade))
 const clash=(a,b)=>a.id!==b.id&&(a.days&b.days)!==0&&a.start<b.end&&b.start<a.end
 const title=(c,lang)=>c.title[lang]||c.title.ru
 const time=c=>c.start+'–'+c.end
 const labels=t=>({pending:t('На рассмотрении','Каралууда'),approved:t('Одобрено','Жактырылды'),rejected:t('Отклонено','Четке кагылды'),removed:t('Отменено','Жокко чыгарылды')})
 function ask(message,t,action=t('Подтвердить','Ырастоо')){
  return new Promise(resolve=>{
   const box=document.createElement('dialog')
   box.className='school-dialog panel'
   box.setAttribute('aria-labelledby','question')
   const prompt=document.createElement('h3')
   prompt.id='question'
   prompt.textContent=message
   const buttons=document.createElement('div')
   buttons.className='button-row'
   for(const [name,text] of [['secondary',t('Отмена','Жокко чыгаруу')],['primary',action]]){
    const button=document.createElement('button')
    button.type='button'
    button.className=name
    button.textContent=text
    button.onclick=()=>box.close(name)
    buttons.append(button)
   }
   box.append(prompt,buttons)
   document.body.append(box)
   box.onclose=()=>{box.remove();resolve(box.returnValue==='primary')}
   box.showModal()
  })
 }
 function Grade({t,value,change}){
  return <select className="level-select" aria-label={t('Класс','Класс')} value={value} onChange={e=>change(e.target.value)}>
   <option value="">{t('Все классы','Бардык класстар')}</option>
   {levels.map(n=><option key={n} value={n}>{n+t(' класс','-класс')}</option>)}
  </select>
 }
 function Download({t,rows,file}){
  const [error,fail]=useState(false)
  const [download,setDownload]=useState(null)
  useEffect(()=>{
   if(!download)return
   const timer=setTimeout(()=>setDownload(null),60000)
   return ()=>{clearTimeout(timer);URL.revokeObjectURL(download.href)}
  },[download])
  function save(kind){
   fail(false)
   try{
    const lib=globalThis.ClubHubReport
    const excel=kind==='xlsx'
    const blob=new Blob([excel?lib.workbook(rows):lib.csv(rows)],{type:excel?'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet':'text/csv;charset=utf-8'})
    const href=URL.createObjectURL(blob)
    const name='ClubHub-'+file+'-'+new Date().toISOString().slice(0,10)+'.'+kind
    setDownload({href,name,rows})
    const link=document.createElement('a')
    link.href=href
    link.download=name
    link.hidden=true
    document.body.appendChild(link)
    try{link.click()}finally{link.remove()}
   }catch{fail(true)}
  }
  return <div className="download-row">
   <strong>{t('Скачать','Жүктөп алуу')}</strong>
   {['xlsx','csv'].map(kind=><button type="button" className="secondary" key={kind} onClick={()=>save(kind)}>{kind==='xlsx'?'Excel':'CSV'}</button>)}
   {rows.length<2&&<small>{t('Нет данных. Скачается таблица с заголовками.','Маалымат жок. Аталыштары бар бош таблица жүктөлөт.')}</small>}
   {download?.rows===rows&&<a className="link-button" download={download.name} href={download.href}>{t('Скачать ещё раз','Кайра жүктөө')} · {download.name.split('.').pop().toUpperCase()}</a>}
   {error&&<span role="alert">{t('Не удалось скачать. Повторите попытку.','Жүктөлгөн жок. Кайталаңыз.')}</span>}
  </div>
 }
 function Journal({ui:{t,lang},groups,students}){
  const rows=[[t('Кружок','Ийрим'),t('Группа','Топ'),t('Фамилия','Фамилиясы'),t('Имя','Аты'),t('Класс','Класс'),t('Дни','Күндөр'),t('Время','Убакыт'),t('Кабинет','Кабинет')]]
  for(const c of groups){
   const days=weekdays[lang].filter((_,i)=>c.days&1<<i).join(', ')
   for(const s of students)if(s.clubs.includes(c.id))
    rows.push([school.title(c,lang),c.groupName||title(c,lang),s.surname,s.name,s.grade,days,time(c),c.room[lang]||c.room.ru])
  }
  return <Download rows={rows} file="journal" t={t}/>
 }
 function Statistics({ui:{t,lang,state,students}}){
  const [mode,setMode]=useState('all')
  const clubs=state.clubs.filter(active)
  const counts=new Map(clubs.map(c=>[c.id,0]))
  let unique=0
  // Admin data is grouped by normalized pupil identity in clubhub_admin.
  for(const s of students){
   const ids=[...new Set(s.clubs)].filter(id=>counts.has(id))
   if(ids.length)unique++
   for(const id of ids)counts.set(id,counts.get(id)+1)
  }
  const list=clubs.map(c=>{
   const used=counts.get(c.id)
   return {c,used,ratio:used/c.capacity}
  }).sort((a,b)=>b.ratio-a.ratio)
  const modes={all:t('Все группы','Бардык топтор'),full:t('Мест нет','Бош орун жок'),low:t('Заполнено менее 50%','50%дан аз толгон')}
  const visible=list.filter(x=>mode==='all'||(mode==='full'?x.ratio>=1:x.ratio<.5))
  const total=list.reduce((n,x)=>n+x.c.capacity,0)
  const filled=list.reduce((n,x)=>n+x.used,0)
  const metrics=[[t('Уникальных учеников','Окуучулардын саны'),unique],[t('Занято мест','Ээлеген орундар'),filled+' / '+total],[t('Полных групп','Толгон топтор'),list.filter(x=>x.ratio>=1).length],[t('Заявок в очереди','Кезектеги өтүнмөлөр'),state.queue.length]]
  const rows=[[t('Группа','Топ'),t('Преподаватель','Мугалим'),t('Занято','Ээлеген'),t('Всего мест','Бардык орундар'),t('Свободно','Бош орун'),'%'],
    ...visible.map(({c,used,ratio})=>[title(c,lang),c.teacher,used,c.capacity,c.capacity-used,Math.round(100*ratio)])]
  return <div className="stats">
   <div className="metrics">{metrics.map(([label,n])=><div className="panel" key={label}><span>{label}</span><strong>{n}</strong></div>)}</div>
   <section className="panel">
    <div className="report-top"><h2>{t('Заполняемость групп','Топтордун толушу')}</h2><Download t={t} rows={rows} file="groups"/></div>
    <div className="chips">{Object.entries(modes).map(([k,label])=><button key={k} aria-pressed={mode===k} onClick={()=>setMode(k)}>{label}</button>)}</div>
    {!visible.length&&<p>{t('Таких групп нет.','Мындай топтор жок.')}</p>}
    {visible.map(({c,used,ratio})=><div className="stat-line" key={c.id}>
     <div><strong>{title(c,lang)}</strong><small>{c.teacher} · {time(c)}</small></div>
     <div className="meter"><div style={{width:Math.min(100,ratio*100)+'%'}}/></div>
     <span>{used} / {c.capacity} · {Math.round(100*ratio)}%</span>
    </div>)}
   </section>
  </div>
 }

 const notifyKey='clubhub.device-notifications'
 function alertsEnabled(){
  try{return window.Notification?.permission==='granted'&&localStorage.getItem(notifyKey)==='on'}catch{return false}
 }
 async function systemAlert(text){
  if(!alertsEnabled())return
  const options={body:text,tag:'clubhub-decision',icon:new URL('./favicon.svg',document.baseURI).href}
  try{
   if('serviceWorker' in navigator){
    const registration=await navigator.serviceWorker.register('./notifications.js')
    if(registration.active){await registration.showNotification('ClubHub',options);return}
   }
   new Notification('ClubHub',options)
  }catch{/* The in-page notice remains available. */}
 }
 function AlertSettings({t}){
  const [enabled,set]=useState(alertsEnabled)
  const [error,fail]=useState(false)
  if(!('Notification' in window)||!window.isSecureContext)return null
  async function toggle(){
   try{
    if(!enabled&&await Notification.requestPermission()!=='granted'){fail(true);return}
    localStorage.setItem(notifyKey,enabled?'off':'on')
    set(!enabled);fail(false)
    if(!enabled&&'serviceWorker' in navigator)navigator.serviceWorker.register('./notifications.js').catch(()=>{})
   }catch{fail(true)}
  }
  return <div className="alert-settings">
   <button type="button" className="secondary" aria-pressed={enabled} onClick={toggle}>
    {enabled?t('Уведомления включены','Билдирмелер күйгүзүлдү'):t('Включить уведомления','Билдирмелерди күйгүзүү')}
   </button>
   <small>{error?t('Разрешите уведомления и хранение данных в настройках браузера.','Браузерден билдирмелерге жана сактоого уруксат бериңиз.'):
    t('О решении по заявке с этого устройства сообщит браузер, пока сайт открыт.','Сайт ачык турганда браузер бул түзмөктөгү өтүнмө боюнча чечимди билдирет.')}</small>
  </div>
 }
 function TelegramLink({t,lang,item}){
  const [link,setLink]=useState('')
  const [busy,lock]=useState(false)
  const [error,fail]=useState(false)
  async function connect(){
   lock(true);fail(false)
   try{
    const result=await clubDB.telegram(item.receipt,lang)
    if(result.linked){setLink('linked');return}
    if(!/^[A-Za-z0-9_]{5,32}$/.test(result.bot||'')||!/^([a-f0-9]{32})$/.test(result.code||''))throw Error()
    setLink('https://t.me/'+result.bot+'?start='+result.code)
   }catch{fail(true)}finally{lock(false)}
  }
  if(link==='linked')return <small>{t("Telegram подключён","Telegram туташтырылды")}</small>
  if(link)return <a className="link-button" target="_blank" rel="noopener noreferrer" href={link}>{t('Открыть Telegram и нажать Start · 10 мин','Telegram ачып, Start басыңыз · 10 мүн.')}</a>
  return <><button className="secondary" onClick={connect} disabled={busy}>{t('Решение в Telegram','Чечим Telegram аркылуу')}</button>
   {error&&<small role="alert">{t('Бот недоступен. Повторите позже.','Бот жеткиликсиз. Кийин кайталаңыз.')}</small>}</>
 }
 // Poll only when the browser holds receipts. Never identify the owner by public names.
 function useTickets(panel){
  const [rows,set]=useState([])
  const [error,fail]=useState(false)
  const [attempt,reload]=useState(0)
  useEffect(()=>{
   let alive=true,running=false
   async function update(){
    if((document.hidden&&!alertsEnabled())||running||!alive)return
    running=true
    try{
     const codes=readCodes()
     const result=codes.length?await clubDB.statuses(codes):[]
     if(alive){
      const owned=result.filter(row=>codes.includes(row.receipt))
      set(old=>!old.length&&!owned.length?old:owned)
      fail(false)
     }
    }catch{if(alive)fail(true)}finally{running=false}
   }
   update()
   const timer=setInterval(update,15000)
   window.addEventListener('clubhub:submitted',update)
   document.addEventListener('visibilitychange',update)
   return ()=>{alive=false;clearInterval(timer);window.removeEventListener('clubhub:submitted',update);document.removeEventListener('visibilitychange',update)}
  },[attempt,panel])
  return {rows,error,refresh:()=>reload(n=>n+1)}
 }
 function StatusNotice({ui:{t,lang,state,navigate,tickets}}){
  const [changes,setChanges]=useState([])
  useEffect(()=>{
   if(!tickets.rows.length)return
   const storage='clubhub.lastStatuses.v1'
   let previous={}
   try{previous=JSON.parse(localStorage.getItem(storage)||'{}')||{}}catch{}
   const next={}
   const updates=[]
   for(const row of tickets.rows){
    next[row.receipt]=row.status
    if(['approved','rejected','removed'].includes(row.status)&&previous[row.receipt]!==row.status&&previous[row.receipt]!==undefined)
      updates.push(row)
   }
   try{localStorage.setItem(storage,JSON.stringify(next))}catch{return}
   if(updates.length)setChanges(updates)
   const decisions=updates.filter(r=>r.status==='approved'||r.status==='rejected')
   if(decisions.length)systemAlert(decisions.length===1?t('Заявка','Өтүнмө')+' · '+labels(t)[decisions[0].status]:
    t('Новых решений по заявкам','Жаңы чечимдер')+' · '+decisions.length)
  },[tickets.rows])
  if(!changes.length)return null
  const first=changes[0]
  const club=state.clubs.find(c=>c.id===first.club)
  return <div className="toast status-update" role="status">
   <button onClick={()=>{setChanges([]);navigate('students')}}>
    {changes.length>1?t('Изменился статус заявок','Өтүнмөлөрдүн абалы өзгөрдү')+' · '+changes.length:
      (club?title(club,lang):t('Заявка','Өтүнмө'))+' · '+labels(t)[first.status]}
    {' →'}
   </button>
   <button onClick={()=>setChanges([])} aria-label={t('Закрыть','Жабуу')}>×</button>
  </div>
 }
 function DeviceRequests({t,lang,state,changed,tickets}){
  const {rows,error,refresh}=tickets
  const [notice,show]=useState('')
  const [busy,lock]=useState(false)
  const [telegram,enableTelegram]=useState(false)
  const pending=rows.some(r=>r.status==='pending')
  useEffect(()=>{
   let active=true
   if(pending)clubDB.telegramAvailable().then(ok=>{if(active)enableTelegram(ok===true)}).catch(()=>{})
   return ()=>{active=false}
  },[pending])
  if(!rows.length&&!error)return null
  async function withdraw(item,description){
   if(!await ask(t('Отозвать заявку','Өтүнмөнү кайтарып аласызбы')+' «'+description+'»?',t,t('Отозвать','Кайтарып алуу')))return
   lock(true);show('')
   try{
    const result=await clubDB.withdraw(item.receipt)
    show(result.ok?t('Заявка отозвана.','Өтүнмө кайтарылды.'):t('Статус уже изменился.','Абал өзгөрдү.'))
    changed()
   }catch(e){
    show(e.message==='404'?t('Отмена пока не подключена. Обратитесь к администратору.','Жокко чыгаруу жеткиликсиз. Администраторго кайрылыңыз.'):t('Проверьте статус и повторите попытку.','Абалды текшерип, кайра аракет кылыңыз.'))
   }finally{refresh();lock(false)}
  }
  return <details className="panel device-requests" open={!!notice||undefined}>
   <summary>{t('Заявки с этого устройства','Бул түзмөктөн берилген өтүнмөлөр')} · {rows.length}</summary>
   <p className="helper">{t('Отозвать можно только заявку на рассмотрении.','Каралып жаткан өтүнмөнү гана кайтарып алууга болот.')}</p>
   {error&&<p role="alert">{t('Не удалось обновить статус.','Абал жаңыртылган жок.')}</p>}
   {notice&&<p role="status">{notice}</p>}
   {rows.map(item=>{
    const c=state.clubs.find(c=>c.id===item.club)
    const name=c?title(c,lang):t('Архив','Архив')
    const description=name+' · '+new Date(item.submitted).toLocaleString(lang,{hour12:false})
    return <div key={item.receipt} className="device-row">
     <span>{description}</span><b aria-live="polite">{labels(t)[item.status]}</b>
     {telegram&&item.status==='pending'&&<TelegramLink item={item} lang={lang} t={t}/>}
     {item.status==='pending'&&<button className="secondary" disabled={busy} onClick={()=>withdraw(item,description)}>{t('Отозвать','Кайтарып алуу')}</button>}
    </div>
   })}
  </details>
 }
 function ScheduleIcon({name}){
  const paths={
   arrow:'M6 18 18 6M7 6h11v11',
   calendar:'M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2ZM3 10h18M8 3v4m8-4v4M8 14h1m3 0h1m3 0h1M8 17h1m3 0h1',
   teacher:'M2 9l10-5 10 5-10 5L2 9ZM6 11v5q6 5 12 0v-5m4-2v6',
   pin:'M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0ZM15 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
   add:'M5 12h14M12 5v14',
   check:'m4 12 5 5L20 6',
   bookmark:'M6 3h12v18l-6-4-6 4Z'
  }
  return <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]}/></svg>
 }
 function Week({ui:{t,state,lang,tickets}}){
  const [grade,change]=useState('')
  const [mine,setMine]=useState(false)
  const [fits,onlyFits]=useState(false)
  const [choice,pick]=useState(null)
  const [today]=useState(()=>{
   const name=new Intl.DateTimeFormat('en-US',{weekday:'short',timeZone:'Asia/Bishkek'}).format(new Date())
   return ['Mon','Tue','Wed','Thu','Fri','Sat'].indexOf(name)
  })
  const storageKey='clubhub.week.v1'
  const [plan,setPlan]=useState(()=>{
   try{const ids=JSON.parse(localStorage.getItem(storageKey));return Array.isArray(ids)?ids:[]}catch{return []}
  })
  const [temporary,warn]=useState(false)
  const {rows,error}=tickets
  const clubs=state.clubs.filter(active).sort((a,b)=>a.start.localeCompare(b.start)||a.end.localeCompare(b.end))
  const status=new Map()
  for(const row of rows)if(row.status==='approved'||(row.status==='pending'&&!status.has(row.club)))
   status.set(row.club,row.status)
  const chosen=c=>status.has(c.id)||plan.includes(c.id)
  const selected=clubs.filter(chosen)
  const collision=c=>selected.find(s=>clash(s,c))
  const visible=mine?selected:clubs.filter(c=>eligible(c,grade)&&(!fits||chosen(c)||c.free>0&&!collision(c)))
  const short=t(['Пн','Вт','Ср','Чт','Пт','Сб'],['Дш','Шш','Шр','Бш','Жм','Иш'])
  const days=weekdays[lang].map((label,i)=>({
   label,i,mask:1<<i,lessons:visible.filter(c=>c.days&(1<<i))
  })).filter(d=>d.i<4||clubs.some(c=>c.days&d.mask))
  const fallback=days.find(d=>d.i===today&&d.lessons.length)||days.find(d=>d.lessons.length)
  const dayIndex=choice===-1||days.some(d=>d.i===choice)?choice:mine?-1:fallback?.i??-1
  const shown=days.filter(d=>d.i===dayIndex)
  const starts=[...new Set(visible.map(c=>c.start))]
  const Cover=globalThis.ClubCover
  function toggle(c){
   const next=plan.includes(c.id)?plan.filter(id=>id!==c.id):[...plan,c.id]
   setPlan(next)
   try{localStorage.setItem(storageKey,JSON.stringify(next))}catch{warn(true)}
  }
  function lesson(c,mask){
      const conflict=selected.find(s=>s.days&mask&&clash(s,c))
      const teacher=clubs.some(s=>s.days&mask&&clash(s,c)&&clubDB.sameTeacher(c.teacher,s.teacher))
      const room=clubs.some(s=>s.days&mask&&clash(s,c)&&school.sameRoom(c.room,s.room))
      return <article key={c.id} className="panel lesson" data-chosen={chosen(c)}>
       {dayIndex===-1?<details>
        <summary><time>{time(c)}</time><span>{title(c,lang)}</span></summary>
        <div>{c.teacher} · {c.room[lang]||c.room.ru}</div>
        <div>{t('Свободно','Бош орун')} · {c.free}</div>
       </details>:<>
       <div className="lesson-time"><time>{c.start}</time><span>–</span><time>{c.end}</time></div>
       <Cover course={c} alt="" loading="lazy"/>
       <div className="lesson-info">
        <h3>{title(c,lang)}</h3>
        <div className="lesson-meta">
         <span><ScheduleIcon name="teacher"/>{c.teacher}</span>
         <span><ScheduleIcon name="pin"/>{c.room[lang]||c.room.ru}</span>
        </div>
       </div>
       <span className="lesson-seats" data-full={!c.free}>{c.free?t('Свободно','Бош орун')+' · '+c.free:t('Мест нет','Орун жок')}</span>
       </>}
       {status.has(c.id)?<strong className="lesson-status">{labels(t)[status.get(c.id)]}</strong>:
        <button className="secondary" aria-label={(chosen(c)?t('Убрать из плана','Пландан чыгаруу'):t('В план','Планга'))+' · '+title(c,lang)} aria-pressed={chosen(c)} onClick={()=>toggle(c)}><ScheduleIcon name={chosen(c)?'check':'add'}/>{dayIndex!==-1&&(chosen(c)?t('Убрать из плана','Пландан чыгаруу'):t('В план','Планга'))}</button>}
       {(teacher||room||conflict)&&<div className="lesson-alerts">
        {(teacher||room)&&<b className="warning">{[teacher&&t('Занят преподаватель','Мугалим бош эмес'),room&&t('Занят кабинет','Кабинет бош эмес')].filter(Boolean).join(' · ')}</b>}
        {conflict&&<b className="warning">{t('Пересечение','Дал келет')} · {title(conflict,lang)}</b>}
       </div>}
      </article>
  }
  return <section className="workspace school-week">
   <div className="page-heading week-tools">
    <div><h1>{t('Расписание','Жадыбал')}</h1>
     <p>{mine?t('Здесь собраны выбранные группы и активные заявки с этого устройства.','Бул жерде тандалган топтор жана ушул түзмөктөгү активдүү өтүнмөлөр көрсөтүлөт.'):
      t('Добавляйте занятия в план без отправки заявки.','Сабактарды өтүнмө жөнөтпөстөн планга кошуңуз.')}</p>
    </div>
    <div className="week-modes">
     <button aria-pressed={!mine} onClick={()=>setMine(false)}>{t('Все группы','Бардык топтор')}</button>
     <button aria-pressed={mine} onClick={()=>setMine(true)}><ScheduleIcon name="bookmark"/>{t('Мой план','Менин планым')} · {selected.length}</button>
    </div>
   </div>
   {error&&<p role="alert">{t('Статусы заявок недоступны. План может быть неполным.','Өтүнмөлөрдүн абалы белгисиз. План толук эмес болушу мүмкүн.')}</p>}
   {temporary&&<p role="status">{t('План сохранится только до закрытия страницы.','План барак жабылганга чейин гана сакталат.')}</p>}
   <div className="week-picker" style={{"--day-count":days.length+1}} role="group" aria-label={t('День недели','Аптанын күнү')}>
    {days.map(({label,i,lessons})=><button key={i} aria-pressed={dayIndex===i} onClick={()=>pick(i)} aria-label={label+' · '+lessons.length}>
     <span>{label}</span><b>{short[i]}</b><small>{lessons.length}</small>
    </button>)}
    <button aria-pressed={dayIndex===-1} onClick={()=>pick(-1)} aria-label={t('Вся неделя','Апта бою')}>
     <ScheduleIcon name="calendar"/><span>{t('Вся неделя','Апта бою')}</span><b>{t('Все','Баары')}</b>
    </button>
   </div>
   {!mine&&<div className="week-filters">
    <Grade t={t} value={grade} change={change}/>
    <label className="check"><input type="checkbox" checked={fits} onChange={e=>onlyFits(e.target.checked)}/>{t('Есть места и нет пересечений с планом','Бош орун бар жана планга туура келет')}</label>
   </div>}
   <div className="week-grid">
    {!visible.length?<p className="panel" role="status">{mine?t('Выберите занятия во вкладке «Все группы».','«Бардык топтор» бөлүмүнөн сабактарды тандаңыз.'):t('Подходящих занятий нет.','Туура келген сабак жок.')}</p>:
    dayIndex===-1?<div className="week-table" tabIndex={0} role="region" aria-label={t('Расписание на неделю','Апталык жадыбал')}>
     <table style={{'--columns':days.length}}>
      <thead><tr><th scope="col">{t('Начало','Башталышы')}</th>
       {days.map(d=><th key={d.i} scope="col"><button onClick={()=>pick(d.i)}>{d.label} <ScheduleIcon name="arrow"/></button></th>)}
      </tr></thead>
      <tbody>{starts.map(start=><tr key={start}>
       <th scope="row"><time>{start}</time></th>
       {days.map(d=><td key={d.i}>
        {d.lessons.filter(c=>c.start===start).map(c=>lesson(c,d.mask))}
       </td>)}
      </tr>)}</tbody>
     </table>
    </div>:
    shown.map(({label,i,mask,lessons})=><section key={i} className="week-day" aria-label={label}>
     {!lessons.length&&<div className="panel day-empty">
      <p role="status">{t('На этот день занятий нет.','Бул күнү сабак жок.')}</p>
      <button className="secondary" onClick={()=>pick(-1)}>{t('Показать всю неделю','Аптаны толук көрсөтүү')}</button>
     </div>}
     {lessons.map(c=>lesson(c,mask))}
    </section>)}
   </div>
  </section>
 }
 function StatTab({selected,open,t}){
  return <button aria-pressed={selected} onClick={open}>
   <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M4 4v16h16M9 15v-5m5 5V4m5 11V8"/></svg>
   {t('Статистика','Статистика')}
  </button>
 }
 return {AlertSettings,StatusNotice,useTickets,Statistics,Journal,DeviceRequests,Week,Grade,ask,eligible,StatTab}
}
