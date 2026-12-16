const sharedReceipts=new Set()
try{for(const id of JSON.parse(sessionStorage.getItem("clubhub.family")||"[]"))sharedReceipts.add(id)}catch{}
function ParentLink({code,t}){
 const [copied,set]=Wo.useState(false)
 const link=new URL("./?panel=parents",location.href)
 link.hash="family="+code
 return <button type="button" className="secondary" onClick={async()=>{
  try{await navigator.clipboard.writeText(link.href);set(true)}
  catch{prompt(t("Личная ссылка для родителей","Ата-энелер үчүн жеке шилтеме"),link.href)}
 }}>{copied?t("Ссылка скопирована","Шилтеме көчүрүлдү"):t("Скопировать ссылку для родителей","Ата-энелерге шилтемени көчүрүү")}</button>
}
function FamilyDirectory({ui:{t,lang,state}}){
 const [course,selectCourse]=Wo.useState('')
 const selected=state.clubs.find(c=>c.id===course)
 const [rows,setRows]=Wo.useState(null),[error,notice]=Wo.useState(false),[busy,wait]=Wo.useState(false)
 const [name,setName]=Wo.useState('')
 const [grade,setGrade]=Wo.useState('')
 const [term,submit]=Wo.useState("")
 Wo.useEffect(()=>{
   const fragment=location.hash.slice(1)
   if(/^family=[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(fragment)){
    const id=fragment.slice(7)
    sharedReceipts.add(id)
    try{sessionStorage.setItem("clubhub.family",JSON.stringify([...sharedReceipts]))}catch{}
    history.replaceState(history.state,"",location.pathname+location.search)
   }
 },[])
 Wo.useEffect(()=>{
  if(!term)return
  let active=true,running=false
  async function refresh(){
   if(running||document.hidden)return
   running=true
   try{
    const result=await clubDB.directory(term.value,[...new Set([...sharedReceipts,...myCodes()])].slice(0,50))
    if(active){setRows(result.filter(r=>!term.grade||cleanClass(r.grade)===term.grade));notice(false)}
   }catch{if(active)notice(true)}
   finally{running=false;if(active)wait(false)}
  }
  refresh()
  const timer=setInterval(refresh,10000)
  document.addEventListener('visibilitychange',refresh)
  return ()=>{active=false;clearInterval(timer);document.removeEventListener('visibilitychange',refresh)}
 },[term])
 function lookup(e){
  e.preventDefault()
  if(busy||!name.trim().includes(' '))return
  wait(true);notice(false);setRows(null);submit({value:name.trim(),grade:cleanClass(grade)})
 }
 return <section className="workspace">
  <div className="page-heading"><div><span className="eyebrow">{t("Для родителей","Ата-энелер үчүн")}</span><h1>{t("Ученики","Окуучулар")}</h1></div></div>
  <div className="student-lookup">
   <section className="panel ch-form roster-picker">
    <h2>{t("Участники кружка","Ийримдин катышуучулары")}</h2>
    <label>{t("Кружок","Ийрим")}
     <select value={course} onChange={e=>selectCourse(e.target.value)}>
      <option value="">{t("Выберите кружок","Ийримди тандаңыз")}</option>
      {state.clubs.filter(c=>!c.archived).map(c=><option key={c.id} value={c.id}>{c.title[lang]||c.title.ru}</option>)}
     </select>
    </label>
    {selected&&<ClubRoster key={selected.id} club={selected} t={t} inline/>}
   </section>
   <form className="panel ch-form family-form" onSubmit={lookup}>
    <h2>{t("На какие кружки записан ученик?","Окуучу кайсы ийримдерге катталган?")}</h2>
    <p>{t("Введите полное имя и фамилию в любом порядке. Если есть тёзки, добавьте класс.","Атын жана фамилиясын толук жазыңыз. Зарыл болсо классын кошуңуз.")}</p>
    <div className="student-query">
    
    <input type="search" name="fullname" aria-label={t("Имя и фамилия ученика","Окуучунун аты-жөнү")} placeholder={t("Имя и фамилия","Аты-жөнү")} required maxLength={120} autoComplete="off" value={name} disabled={busy} onChange={e=>{setName(e.target.value.replace(/\s/g,' '));submit(null);setRows(null);notice(false)}}/>
    <input className="query-grade" type="search" aria-label={t("Класс (необязательно)","Класс (милдеттүү эмес)")} placeholder={t("Класс · 7А","Класс · 7А")} maxLength={8} value={grade} disabled={busy} onChange={e=>{setGrade(e.target.value);submit(null);setRows(null);notice(false)}}/>
    <button className="primary" disabled={busy||!name.trim().includes(' ')}>{busy?t("Ищем…","Издөө…"):t("Найти","Издөө")}</button>
    </div>
    {error&&<p className="warning" role="alert">{t("Не удалось выполнить поиск. Повторите попытку.","Издөө ишке ашкан жок. Кайра аракет кылыңыз.")}</p>}
   </form>
   <div aria-live="polite" className="student-results">
    {rows?.length===0&&<p className="panel">{t("Подтверждённых записей не найдено. Проверьте имя, фамилию и класс.","Ачык жазуулар табылган жок. Жазылышын текшериңиз же администраторго кайрылыңыз.")}</p>}
    {rows?.map((row,i)=><article key={i} className="panel">
     <h2>{row.name} {row.surname} <span>{row.grade}</span></h2>
     <p>{t("Подтверждённые кружки","Ырасталган ийримдер")}</p>
     <ul>{row.clubs.map((title,j)=><li key={j}>{title[lang]||title.ru}</li>)}</ul>
    </article>)}
   </div>
   <p className="student-hint">{t("На любом устройстве видны одобренные записи, открытые для поиска.","Издөөгө уруксат берилген ырасталган жазуулар бардык түзмөктө көрүнөт.")}</p>
  </div>
 </section>
}
function cleanClass(value){
 return String(value||"").toUpperCase().replace(/[\s-]/g,"").replace(/A/g,"А").replace(/B/g,"Б")
}
function DirectoryChoice({t}){
 return <label className="publication-choice">
  {t("Кто сможет найти запись после одобрения?","Ырасталган жазууну ким таба алат?")}
  <select name="visibility" required defaultValue="">
   <option value="" disabled>{t("Выберите доступ","Жеткиликтүүлүктү тандаңыз")}</option>
   <option value="public">{t("Все посетители сайта","Сайттын бардык коноктору")}</option>
   <option value="family">{t("Только семья по личной ссылке","Жеке шилтеме аркылуу үй-бүлө гана")}</option>
  </select>
  <small>{t("При открытом доступе имя, фамилия и класс будут видны всем в таблице кружка и в поиске. Выбирайте его с согласия семьи.","Ачык режимде аты-жөнү жана классы ийримдин тизмесинде жана издөөдө баарына көрүнөт. Үй-бүлөнүн макулдугу менен тандаңыз.")}</small>
 </label>
}

function ClubRoster({club,t,inline=false}){
 const [open,toggle]=Wo.useState(inline)
 const [rows,setRows]=Wo.useState(null)
 const [error,failed]=Wo.useState(false)
 const [attempt,retry]=Wo.useState(0)
 Wo.useEffect(()=>{
  if(!open)return
  let active=true
  failed(false)
  setRows(null)
  clubDB.roster(club.id).then(items=>{
   if(!active)return
   const compare=new Intl.Collator('ru',{sensitivity:'base',numeric:true}).compare
   setRows(items.sort((a,b)=>compare(a.surname,b.surname)||compare(a.name,b.name)||compare(a.grade,b.grade)))
  }).catch(()=>{if(active)failed(true)})
  return ()=>{active=false}
 },[club.id,open,attempt])
 return <section className="club-roster">
  {!inline&&<button type="button" className="secondary block" aria-expanded={open} onClick={()=>toggle(!open)}>
   {open?t('Скрыть участников','Тизмени жашыруу'):t('Участники кружка','Ийримдин катышуучулары')}
  </button>}
  {open&&<div aria-live="polite">
   {error?<p role="alert">{t('Список пока недоступен.','Тизме азырынча жеткиликсиз.')} <button className="link-button" type="button" onClick={()=>retry(n=>n+1)}>{t('Повторить','Кайталоо')}</button></p>
    :!rows?<p>{t('Загружаем…','Жүктөлүүдө…')}</p>
    :!rows.length?<p>{t('В открытом списке пока нет участников.','Ачык тизмеде азырынча катышуучулар жок.')}</p>
    :<table aria-label={t('Участники кружка','Ийримдин катышуучулары')}>
     <thead><tr><th scope="col">{t('Фамилия','Фамилиясы')}</th><th scope="col">{t('Имя','Аты')}</th><th scope="col">{t('Класс','Класс')}</th></tr></thead>
     <tbody>{rows.map((row,i)=><tr key={i}><td>{row.surname}</td><td>{row.name}</td><td>{row.grade}</td></tr>)}</tbody>
    </table>}
  </div>}
 </section>
}
