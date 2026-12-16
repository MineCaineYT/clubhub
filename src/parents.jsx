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
function FamilyDirectory({ui:{t,lang}}){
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
   <form className="panel ch-form family-form" onSubmit={lookup}>
    <h2>{t("На какие кружки записан ученик?","Окуучу кайсы ийримдерге катталган?")}</h2>
    <p>{t("Введите полное имя и фамилию в любом порядке. Если есть тёзки, добавьте класс.","Атын жана фамилиясын толук жазыңыз. Зарыл болсо классын кошуңуз.")}</p>
    <div className="student-query">
    
    <input type="search" name="fullname" aria-label={t("Имя и фамилия ученика","Окуучунун аты-жөнү")} placeholder={t("Например, Алахунов Шахмад","Мисалы, Алахунов Шахмад")} required maxLength={120} autoComplete="off" value={name} disabled={busy} onChange={e=>{setName(e.target.value.replace(/\s/g,' '));submit(null);setRows(null);notice(false)}}/>
    <input className="query-grade" type="search" aria-label={t("Класс (необязательно)","Класс (милдеттүү эмес)")} placeholder={t("Класс · 7А","Класс · 7А")} maxLength={8} value={grade} disabled={busy} onChange={e=>{setGrade(e.target.value);submit(null);setRows(null);notice(false)}}/>
    <button className="primary" disabled={busy||!name.trim().includes(' ')}>{busy?t("Ищем…","Издөө…"):t("Найти","Издөө")}</button>
    </div>
    {error&&<p className="warning" role="alert">{t("Не удалось выполнить поиск. Повторите попытку.","Издөө ишке ашкан жок. Кайра аракет кылыңыз.")}</p>}
   </form>
   <div aria-live="polite" className="student-results">
    {rows?.length===0&&<p className="panel">{t("Подтверждённых записей не найдено. Проверьте имя и фамилию или откройте ссылку из раздела «Мои заявки».","Ачык жазуулар табылган жок. Жазылышын текшериңиз же администраторго кайрылыңыз.")}</p>}
    {rows?.map((row,i)=><article key={i} className="panel">
     <h2>{row.name} {row.surname} <span>{row.grade}</span></h2>
     <p>{t("Подтверждённые кружки","Ырасталган ийримдер")}</p>
     <ul>{row.clubs.map((title,j)=><li key={j}>{title[lang]||title.ru}</li>)}</ul>
    </article>)}
   </div>
   <p className="student-hint">{t("На любом устройстве видны одобренные записи, открытые для поиска. Для закрытых записей используйте личную ссылку из раздела «Мои заявки».","Издөөгө уруксат берилген ырасталган жазуулар бардык түзмөктө көрүнөт. Жабык жазуулар үчүн «Өтүнмөлөрүм» бөлүмүндөгү жеке шилтемени колдонуңуз.")}</p>
  </div>
 </section>
}
// Fictional entries for the school presentation only. Never search the applications database here.
const schoolExamples=[
 ['Шахмад','Алахунов','7А',['chess','table','english']],
 ['Алина','Примерова','6Б',['chinese','volleyball']],
 ['Тимур','Образцов','8А',['football','chess']],
 ['Айдана','Тестова','5В',['arabic','table']],
 ['Даниэль','Примеров','9Б',['judo','english']],
 ['Алина','Примерова','8В',['english','chess']]
]
function cleanExample(value){
 return value.normalize('NFC').trim().toLowerCase().replace(/ё/g,'е').replace(/\s+/g,' ')
}
function cleanClass(value){
 return String(value||"").toUpperCase().replace(/[\s-]/g,"").replace(/A/g,"А").replace(/B/g,"Б")
}
function DirectoryChoice({t}){
 return <label className="publication-choice">
  {t("Кто сможет найти запись после одобрения?","Ырасталган жазууну ким таба алат?")}
  <select name="visibility" required defaultValue="">
   <option value="" disabled>{t("Выберите доступ","Жеткиликтүүлүктү тандаңыз")}</option>
   <option value="public">{t("Все по имени и фамилии","Аты-жөнү боюнча баары")}</option>
   <option value="family">{t("Только семья по личной ссылке","Жеке шилтеме аркылуу үй-бүлө гана")}</option>
  </select>
  <small>{t("При открытом доступе любой человек с любого устройства увидит имя, фамилию, класс и этот кружок. Выбирайте его с согласия семьи.","Ачык режимде каалаган адам бардык түзмөктөн аты-жөнүн, классын жана бул ийримди көрөт. Үй-бүлөнүн макулдугу менен тандаңыз.")}</small>
 </label>
}
function ParentDirectory({ui}){
 const {t,lang}=ui
 const [privateView,choose]=Wo.useState(true)
 const [name,setName]=Wo.useState('')
 const [query,setQuery]=Wo.useState('')

 const rows=schoolExamples.filter(([first,last])=>query&&[first+' '+last,last+' '+first].map(cleanExample).includes(query))
 function example(value){setName(value);setQuery(cleanExample(value))}
 return <>
 <div className="chips view-choice">
 <button aria-pressed={privateView} onClick={()=>choose(true)}>{t('Поиск учеников','Окуучуларды издөө')}</button>
 <button aria-pressed={!privateView} onClick={()=>choose(false)}>{t('Вымышленные примеры','Ойдон чыгарылган мисалдар')}</button>
 </div>
 {privateView?<FamilyDirectory ui={ui}/>:<section className="workspace">
 <div className="page-heading"><div><span className="eyebrow">{t("Школьный проект","Мектеп долбоору")}</span><h1>{t("Ученики","Окуучулар")}</h1></div></div>
 <div className="student-lookup">
 <form className="panel ch-form family-form" onSubmit={e=>{e.preventDefault();setQuery(cleanExample(name))}}>
 <h2>{t("На какие кружки записан ученик?","Окуучу кайсы ийримдерге катталган?")}</h2>
 <p>{t("Введите имя и фамилию в любом порядке или выберите пример.","Атын жана фамилиясын каалаган тартипте жазыңыз же мисалды тандаңыз.")}</p>
 <div className="student-query">
 <input type="search" name="fullname" aria-label={t("Имя и фамилия ученика","Окуучунун аты-жөнү")} placeholder={t("Например, Алахунов Шахмад","Мисалы, Алахунов Шахмад")} required maxLength={120} autoComplete="off" value={name} onChange={e=>{setName(e.target.value);setQuery('')}}/>
 <button className="primary" disabled={!cleanExample(name).includes(' ')}>{t("Найти","Издөө")}</button>
 </div>
 <div className="chips sample-choices">{schoolExamples.slice(0,5).map(([first,last])=><button key={last+first} type="button" aria-pressed={query===cleanExample(last+' '+first)||query===cleanExample(first+' '+last)} onClick={()=>example(last+' '+first)}>{last} {first}</button>)}</div>
 <p>{t('Все ученики и их записи в этом примере вымышлены.','Бул мисалдагы окуучулар жана алардын жазуулары ойдон чыгарылган.')}</p>
 </form>
 <div aria-live="polite" className="student-results">
 {query&&!rows.length&&<p className="panel">{t('Такого ученика нет в примерах. Проверьте имя и фамилию.','Мисалдарда мындай окуучу жок. Аты-жөнүн текшериңиз.')}</p>}
 {rows.map(([first,last,grade,ids])=><article className="panel" key={grade}>
 <h2>{last} {first} <span>{grade}</span></h2>
 <p>{t('Кружки ученика','Окуучунун ийримдери')}</p>
 <ul>{ids.map(id=><li key={id}>{ei.find(c=>c.id===id).title[lang]}</li>)}</ul>
 </article>)}
 </div>
 </div>
 </section>}
 </>
}
