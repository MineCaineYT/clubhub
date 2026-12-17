const receiptSlot="clubhub.myApplications";
function myCodes(){
 try{return JSON.parse(localStorage.getItem(receiptSlot)||"[]").filter(s=>typeof s==="string").slice(0,50)}catch{return []}
}
function rememberCode(code){
 try{localStorage.setItem(receiptSlot,JSON.stringify([code,...myCodes().filter(s=>s!==code)].slice(0,50)))}catch{}
}
function ApplyForm({club,t}){
 const [open,show]=Wo.useState(false),[busy,setBusy]=Wo.useState(false),[error,setError]=Wo.useState(""),[sent,setSent]=Wo.useState(false)
 const ticket=Wo.useRef(null)
 if(sent)return <div className="ch-box" role="status">
 <h3>{t("Заявка отправлена","Өтүнмө жөнөтүлдү")}</h3>
 <p>{t("Статус появится в разделе «Мои заявки» на этом устройстве.","Өтүнмөнүн абалы ушул түзмөктөгү «Өтүнмөлөрүм» бөлүмүндө чыгат.")}</p></div>
 if(!club.free||!clubDB.online)return null
 if(!open)return <button type="button" className="primary" onClick={()=>show(true)}>{t("Записаться","Катталуу")}</button>
 const messages={
 invalid:t("Проверь имя, фамилию и класс. Пример класса — 7А.","Атыңды, фамилияңды жана классыңды текшер. Мисалы, 7А."),
 full:t("Свободные места закончились.","Бош орун жок."),
 duplicate:t("Заявка уже подана. Проверь раздел «Мои заявки» или обратись к администратору.","Өтүнмө берилген. «Өтүнмөлөрүм» бөлүмүн текшер же администраторго кайрыл."),
 limit:t("Слишком много заявок. Попробуй позже.","Кийинчерээк кайтала.")
 }
 return <form className="ch-form" onSubmit={async e=>{
 e.preventDefault();if(busy)return
 const data=Object.fromEntries(new FormData(e.currentTarget))
 const signature=JSON.stringify(data)
 if(ticket.current?.signature!==signature)ticket.current={signature,code:crypto.randomUUID()}
 const id=ticket.current.code
 setBusy(true);setError("")
 try{
 const result=await clubDB.apply({...data,target:club.id,code:id})
 if(!result.ok){setError(messages[result.error]||messages.invalid);return}
 rememberCode(id);setSent(true)
 }catch{setError(t("Не удалось подтвердить отправку. Нажми ещё раз.","Жөнөтүү ырасталган жок. Кайра аракет кыл."))}
 finally{setBusy(false)}
 }}>
 <h3>{t("Заявка на запись","Катталууга өтүнмө")}</h3>
 <label>{t("Имя","Аты")}<input name="given_name" required maxLength={50} autoComplete="given-name"/></label>
 <label>{t("Фамилия","Фамилиясы")}<input name="family_name" required maxLength={50} autoComplete="family-name"/></label>
 <label>{t("Класс","Класс")}<input name="school_class" required placeholder="7А" maxLength={5}/></label>

 {error&&<p className="warning" role="alert">{error}</p>}
 <button className="primary" disabled={busy}>{busy?t("Отправляем…","Жөнөтүлүүдө…"):t("Отправить заявку","Өтүнмө жөнөтүү")}</button>
 </form>
}
function MyApplications({ui:{t,lang,state}}){
 const [codes]=Wo.useState(myCodes)
 const [rows,setRows]=Wo.useState(codes.length?null:[])
 const [failed,setFailed]=Wo.useState(false)
 Wo.useEffect(()=>{
 if(!codes.length)return
 let active=true
 async function refresh(){
 if(document.hidden)return
 try{
 const result=await clubDB.statuses(codes)
 if(active){setRows(result);setFailed(false)}
 }catch{if(active)setFailed(true)}
 }
 refresh()
 const timer=setInterval(refresh,12000)
 return()=>{active=false;clearInterval(timer)}
 },[codes])
 const labels={pending:t("На рассмотрении","Каралууда"),approved:t("Одобрено · место за тобой","Жактырылды · орун берилди"),rejected:t("Отклонено","Четке кагылды")}
 return <section className="workspace">
 <div className="page-heading"><h1>{t("Мои заявки","Өтүнмөлөрүм")}</h1></div>
 {failed&&<p role="alert" className="warning">{t("Не удалось проверить статус. Попробуй позже.","Абалды текшерүү мүмкүн болгон жок.")}</p>}
 {!failed&&!rows&&<p role="status">{t("Загрузка…","Жүктөлүүдө…")}</p>}
 {rows?.length===0&&<p className="panel ch-box">{t("На этом устройстве пока нет заявок. Выбери кружок в каталоге и нажми «Записаться».","Бул түзмөктө азырынча өтүнмө жок. Каталогдон ийримди тандап, «Катталуу» баскычын бас.")}</p>}
 <div className="ch-list">{rows?.map(item=>{
 const club=state.clubs.find(x=>x.id===item.club)||state.allCourses.find(x=>x.id===item.club)
 return <article key={item.receipt} className="panel ch-box">
 <strong className={'ch-'+item.status}>{labels[item.status]}</strong>
 <h3>{club?.title[lang]}</h3>
 {club?.archived?<p>{t("Кружок в архиве","Ийрим архивде")}</p>:club&&<p>{gl(club.days,lang)} · {club.start}–{club.end} · {club.room[lang]}</p>}
 </article>})}</div>
 </section>
}
