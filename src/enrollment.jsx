const receiptSlot="clubhub.myApplications";
function myCodes(){
 try{return JSON.parse(localStorage.getItem(receiptSlot)||"[]").filter(s=>typeof s==="string").slice(0,50)}catch{return []}
}
function rememberCode(code){
 try{localStorage.setItem(receiptSlot,JSON.stringify([code,...myCodes().filter(s=>s!==code)].slice(0,50)))}catch{}
}
function ApplyForm({club,t,groups}){
 const [open,show]=Wo.useState(false),[busy,setBusy]=Wo.useState(false),[error,setError]=Wo.useState(""),[sent,setSent]=Wo.useState(false)
 const ticket=Wo.useRef(null)
 const form=Wo.useRef(null)
 Wo.useEffect(()=>{
   if(open)form.current?.scrollIntoView({block:'start'})
 },[open])
 if(sent)return <div className="ch-box" role="status">
 <h3>{t("Заявка отправлена","Өтүнмө жөнөтүлдү")}</h3>
 <p>{t("Статус появится в разделе «Заявки».","Өтүнмөнүн абалы «Өтүнмөлөр» бөлүмүндө чыгат.")}</p></div>
 if(!clubDB.online)return null
 if(!open)return <>
 {groups.schedules(false,false,()=>{})}
 {groups.any&&<button type="button" className="primary" onClick={()=>show(true)}>{t("Записаться","Катталуу")}</button>}
 </>
 const messages={
 group_grade_mismatch:t("Группа не подходит для этого класса.","Топ бул класска туура келбейт."),
 invalid:t("Проверь имя, фамилию и класс. Пример класса — ","Атыңды, фамилияңды жана классыңды текшер. Мисалы, ")+groups.hint.example+".",
 full:t("Свободные места закончились.","Бош орун жок."),
 duplicate:t("Заявка уже подана. Проверь раздел «Заявки» или обратись к администратору.","Өтүнмө берилген. «Өтүнмөлөр» бөлүмүн текшер же администраторго кайрыл."),
 limit:t("Слишком много заявок. Попробуй позже.","Кийинчерээк кайтала.")
 }
 return <form ref={form} className="ch-form school-apply" onSubmit={async e=>{
 e.preventDefault();if(busy||!groups.ready)return
 const data=Object.fromEntries(new FormData(e.currentTarget))
 const namePattern=/^[А-Яа-яЁёҮүҢңӨө]+(?:[ ’'-][А-Яа-яЁёҮүҢңӨө]+)*$/
 for(const key of ["given_name","family_name"]){
  data[key]=data[key].normalize("NFC").trim().replace(/\s+/g," ")
  if(!namePattern.test(data[key])){
   setError(t("Введи имя и фамилию кириллицей, без латинских букв и цифр.","Атыңды жана фамилияңды латын тамгалары жана сандарсыз кириллица менен жаз."))
   e.currentTarget.elements[key].focus()
   return
  }
 }
 data.school_class=data.school_class.trim().replace(/^(10|11|[7-9])\s+/,"$1")
 if(!/^(?:[7-9]|10|11)[A-Za-z]$/.test(data.school_class)){
  setError(t("Укажи номер класса и одну латинскую букву. Например, ","Класстын номерин жана бир латын тамгасын жаз. Мисалы, ")+groups.hint.example+".")
  e.currentTarget.elements.school_class.focus()
  return
 }
 data.school_class=data.school_class.toUpperCase()
 const signature=JSON.stringify([club.id,data])
 if(ticket.current?.signature!==signature)ticket.current={signature,code:crypto.randomUUID()}
 const id=ticket.current.code
 setBusy(true);setError("")
 try{
 const conflict=await clubDB.enrollmentConflict(club.id,data)
 if(conflict?.id===club.id){
  setError(t("Ты уже записан в этот кружок.","Сен бул ийримге мурун эле катталгансың."))
  return
 }
 if(conflict){
  const lang=t("ru","ky")
  const title=conflict.title[lang]||conflict.title.ru
  const when=gl(conflict.days,lang)+" · "+conflict.start+"–"+conflict.end
  setError(t("Не получается записаться. В это время уже есть занятие в кружке «"+title+"» ("+when+"). Выбери другое время.",
   "Бул убакта «"+title+"» ийриминде сабак бар ("+when+"). Башка убакытты танда."))
  return
 }
 const result=await clubDB.apply({...data,target:club.id,code:id})
 if(result.error==="schedule_conflict"){
  const match=result.conflict
  const lang=t("ru","ky")
  const title=match?.title?.[lang]||match?.title?.ru
  const detail=title?" «"+title+"» ("+gl(match.days,lang)+" · "+match.start+"–"+match.end+")":""
  setError(t("Заявка не отправлена. "+(match?.pending?"Уже есть заявка на это время в кружок":"Конфликт расписания")+detail+". Выбери другое время.",
   "Өтүнмө жөнөтүлгөн жок. "+(match?.pending?"Бул убакытка өтүнмө берилген":"Сабактардын убактысы дал келет")+detail+". Башка убакытты танда."))
  return
 }
 if(!result.ok){setError(messages[result.error]||messages.invalid);return}
 rememberCode(id);window.dispatchEvent(new Event("clubhub:submitted"));setSent(true)
 }catch{setError(t("Не удалось подтвердить отправку. Нажми ещё раз.","Жөнөтүү ырасталган жок. Кайра аракет кыл."))}
 finally{setBusy(false)}
 }}>
 <h3>{t("Заявка на запись","Катталууга өтүнмө")}</h3>
 <label>{t("Имя (кириллицей)","Аты (кириллица)")}<input name="given_name" required maxLength={50} autoComplete="given-name"/></label>
 <label>{t("Фамилия (кириллицей)","Фамилиясы (кириллица)")}<input name="family_name" required maxLength={50} autoComplete="family-name"/></label>
 <label>{groups.hint.label}<input name="school_class" value={groups.grade} disabled={busy} onChange={e=>{groups.setGrade(clubDB.normalizeClass(e.target.value));setError("")}} required placeholder={groups.hint.placeholder} maxLength={12}/></label>
 {groups.schedules(true,busy,()=>setError(""))}

 <p className="helper">{t("Проверим расписание и заявки на рассмотрении по имени, фамилии и классу.","Аты-жөнү жана классы боюнча жадыбалды жана каралып жаткан өтүнмөлөрдү текшеребиз.")}</p>
 <p className="helper">{t("Имя, фамилия, кружок и статус будут видны всем в списке последних 50 заявок.","Аты-жөнү, ийрим жана өтүнмөнүн абалы акыркы 50 өтүнмөнүн тизмесинде баарына көрүнөт.")}</p>
 {error&&<p className="warning" role="alert">{error}</p>}
 <button className="primary" disabled={busy||!groups.ready}>{busy?t("Проверяем расписание…","Жадыбалды текшерүүдөбүз…"):t("Отправить заявку","Өтүнмө жөнөтүү")}</button>
 </form>
}
function RecentApplications({ui:{t,lang,state,tickets}}){
 const [version,reload]=Wo.useState(0)
 const [rows,setRows]=Wo.useState(null)
 const [query,setQuery]=Wo.useState("")
 const [mode,setMode]=Wo.useState("loading")
 Wo.useEffect(()=>{
  let active=true,busy=false
  async function refresh(){
   if(document.hidden||busy)return
   busy=true
   try{
    const result=await clubDB.recentApplications()
    if(active){setRows(result.slice(0,50));setMode("public")}
   }catch{
    if(!active)return
    try{
     const codes=myCodes()
     const local=codes.length?await clubDB.statuses(codes):[]
     if(active){setRows(local);setMode("local")}
    }catch{if(active)setMode("error")}
   }finally{busy=false}
  }
  refresh()
  const timer=setInterval(refresh,15000)
  document.addEventListener("visibilitychange",refresh)
  return()=>{active=false;clearInterval(timer);document.removeEventListener("visibilitychange",refresh)}
 },[version])
 const labels={removed:t("Запись отменена","Каттоо жокко чыгарылды"),pending:t("На рассмотрении","Каралууда"),approved:t("Одобрено","Жактырылды"),rejected:t("Отклонено","Четке кагылды")}
 const normalize=value=>value.normalize("NFC").toLowerCase().replace(/ё/g,"е")
 const terms=normalize(mode==="local"?"":query).split(/\s+/).filter(Boolean)
 const items=(rows||[]).map(item=>{
  const club=state.clubs.find(c=>c.id===item.club)||state.allCourses.find(c=>c.id===item.club)
  const title=club?.title[lang]||club?.title.ru||t("Кружок в архиве","Ийрим архивде")
  const name=[item.surname,item.name].filter(Boolean).join(" ")
  return {name,title,status:item.status,search:normalize(name+" "+title)}
 }).filter(item=>terms.every(term=>item.search.includes(term)))
 return <section className="workspace">
  <div className="page-heading"><h1>{t("Заявки","Өтүнмөлөр")}</h1></div>
  <ClubViews.AlertSettings t={t}/>
  <ClubViews.DeviceRequests tickets={tickets} t={t} lang={lang} state={state} changed={()=>reload(v=>v+1)}/>
  {mode==="loading"&&<p role="status">{t("Загрузка…","Жүктөлүүдө…")}</p>}
  {mode==="error"&&<p role="alert">{t("Не удалось обновить заявки. Попробуем снова через несколько секунд.","Өтүнмөлөрдү жаңыртуу мүмкүн болгон жок. Бир аздан кийин кайра аракет кылабыз.")}</p>}
  {mode==="local"&&<p role="status">{t("Общий список пока недоступен. Здесь видны только заявки с этого устройства.","Жалпы тизме азырынча жеткиликсиз. Бул түзмөктөн берилген өтүнмөлөр гана көрсөтүлөт.")}</p>}
  {rows&&<div className="panel recent-apps">
   {mode==="public"&&<div className="ch-form">
    <label>{t("Последние 50 заявок","Акыркы 50 өтүнмө")}
     <input type="search" value={query} onChange={e=>setQuery(e.target.value)} placeholder={t("Имя, фамилия или кружок","Аты, фамилиясы же ийрим")} autoComplete="off"/>
    </label>
   </div>}
   <div role="status">{!rows.length?t("Заявок пока нет.","Азырынча өтүнмө жок."):!items.length?t("Ничего не найдено. Проверь написание.","Эч нерсе табылган жок. Жазылышын текшер."):terms.length?t("Найдено","Табылды")+" · "+items.length:null}</div>
   <ol>{items.map(({name,title,status},i)=><li key={i}>
    <div><strong>{name||title}</strong>{name&&<div>{title}</div>}</div>
    <span className={"ch-"+status}>{labels[status]}</span>
   </li>)}</ol>
  </div>}
 </section>
}
