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
function ParentDirectory({ui:{t,lang}}){
 const [rows,setRows]=Wo.useState(null),[error,notice]=Wo.useState(false),[busy,wait]=Wo.useState(false)
 const [name,setName]=Wo.useState('')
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
    if(active){setRows(result);notice(false)}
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
  wait(true);notice(false);setRows(null);submit({value:name.trim()})
 }
 return <section className="workspace">
  <div className="page-heading"><div><span className="eyebrow">{t("Для родителей","Ата-энелер үчүн")}</span><h1>{t("Ученики","Окуучулар")}</h1></div></div>
  <div className="student-lookup">
   <form className="panel ch-form family-form" onSubmit={lookup}>
    <h2>{t("На какие кружки записан ученик?","Окуучу кайсы ийримдерге катталган?")}</h2>
    <p>{t("Введите полное имя и фамилию в любом порядке.","Атын жана фамилиясын толук, каалаган тартипте жазыңыз.")}</p>
    <div className="student-query">
    <input type="search" name="fullname" aria-label={t("Имя и фамилия ученика","Окуучунун аты-жөнү")} placeholder={t("Например, Алахунов Шахмад","Мисалы, Алахунов Шахмад")} required maxLength={120} autoComplete="off" value={name} disabled={busy} onChange={e=>{setName(e.target.value.replace(/\s/g,' '));submit(null);setRows(null);notice(false)}}/>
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
   <p className="student-hint">{t("На этом устройстве записи появляются автоматически после одобрения. На другом устройстве откройте личную ссылку из раздела «Мои заявки».","Бул түзмөктө өтүнмө жактырылганда жазуу автоматтык түрдө чыгат. Башка түзмөктө «Өтүнмөлөрүм» бөлүмүндөгү жеке шилтемени ачыңыз.")}</p>
  </div>
 </section>
}
