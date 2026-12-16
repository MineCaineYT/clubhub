const receiptSlot="clubhub.myApplications";
function myCodes(){
 try{return JSON.parse(localStorage.getItem(receiptSlot)||"[]").filter(s=>typeof s==="string").slice(0,50)}catch{return []}
}
function rememberCode(code){
 try{localStorage.setItem(receiptSlot,JSON.stringify([code,...myCodes().filter(s=>s!==code)].slice(0,50)))}catch{}
}
function Receipt({code,t}){
 const [copied,setCopied]=Wo.useState(false)
 return <div className="ch-receipt">
 <label>{t("Личный код заявки","Өтүнмөнүн жеке коду")}
 <input aria-label={t("Код заявки","Өтүнмө коду")} readOnly value={code} onFocus={e=>e.target.select()}/></label>
 <button type="button" className="secondary" onClick={async e=>{
 const input=e.currentTarget.previousElementSibling.querySelector("input")
 try{await navigator.clipboard.writeText(code);setCopied(true)}catch{input.select()}
 }}>{copied?t("Скопировано","Көчүрүлдү"):t("Скопировать","Көчүрүү")}</button></div>
}
function ApplyForm({club,t}){
 const [open,show]=Wo.useState(false),[busy,setBusy]=Wo.useState(false),[error,setError]=Wo.useState(""),[code,setCode]=Wo.useState("")
 const ticket=Wo.useRef(null)
 if(code)return <div className="ch-box" role="status">
 <h3>{t("Заявка отправлена","Өтүнмө жөнөтүлдү")}</h3>
 <p>{t("Решение появится в разделе «Мои заявки». Сохрани код, чтобы проверить статус с другого устройства.","Чечим «Өтүнмөлөрүм» бөлүмүндө чыгат. Башка түзмөктөн текшерүү үчүн кодду сакта.")}</p>
 <Receipt code={code} t={t}/></div>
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
 rememberCode(id);setCode(id)
 }catch{setError(t("Не удалось подтвердить отправку. Нажми ещё раз.","Жөнөтүү ырасталган жок. Кайра аракет кыл."))}
 finally{setBusy(false)}
 }}>
 <h3>{t("Заявка на запись","Катталууга өтүнмө")}</h3>
 <label>{t("Имя","Аты")}<input name="given_name" required maxLength={50} autoComplete="given-name"/></label>
 <label>{t("Фамилия","Фамилиясы")}<input name="family_name" required maxLength={50} autoComplete="family-name"/></label>
 <label>{t("Класс","Класс")}<input name="school_class" required placeholder="7А" maxLength={5}/></label>
 <p className="helper">{t("Данные увидит администратор школы. Место закрепится после одобрения.","Маалыматты мектеп администратору көрөт. Орун өтүнмө жактырылганда берилет.")}</p>
 {error&&<p className="warning" role="alert">{error}</p>}
 <button className="primary" disabled={busy}>{busy?t("Отправляем…","Жөнөтүлүүдө…"):t("Отправить заявку","Өтүнмө жөнөтүү")}</button>
 </form>
}
function MyApplications({ui:{t,lang,state}}){
 const [rows,setRows]=Wo.useState([]),[notice,setNotice]=Wo.useState(""),[busy,setBusy]=Wo.useState(false)
 const [codes,setCodes]=Wo.useState(myCodes)
 const failed=t("Не удалось проверить статус. Попробуй позже.","Абалды текшерүү мүмкүн болгон жок.")
 Wo.useEffect(()=>{
 let active=true
 async function refresh(){
 if(document.hidden||!codes.length)return
 try{const result=await clubDB.statuses(codes);if(active)setRows(result)}
 catch{if(active)setNotice(failed)}
 }
 refresh();const timer=setInterval(refresh,12000)
 return()=>{active=false;clearInterval(timer)}
 },[codes,lang])
 const labels={pending:t("На рассмотрении","Каралууда"),approved:t("Одобрено · место за тобой","Жактырылды · орун берилди"),rejected:t("Отклонено","Четке кагылды")}
 return <section className="workspace">
 <div className="page-heading"><h1>{t("Мои заявки","Өтүнмөлөрүм")}</h1></div>
 <div className="ch-list">{rows.map(item=>{
 const club=state.clubs.find(x=>x.id===item.club)
 return <article key={item.receipt} className="panel ch-box">
 <strong className={'ch-'+item.status}>{labels[item.status]}</strong>
 <h3>{club?.title[lang]}</h3><p>{gl(club?.days,lang)} · {club?.start}–{club?.end} · {club?.room[lang]}</p>
 <details><summary>{t("Код заявки","Өтүнмө коду")}</summary><Receipt t={t} code={item.receipt}/></details>
 </article>})}</div>
 <form className="panel narrow ch-form" onSubmit={async e=>{
 e.preventDefault();const form=e.currentTarget,id=form.elements.code.value.trim().toLowerCase()
 setNotice("");setBusy(true)
 try{
 if(!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id)||!(await clubDB.statuses([id])).length){setNotice(t("Заявка не найдена. Проверь код.","Өтүнмө табылган жок. Кодду текшер."));return}
 rememberCode(id);setCodes([id,...codes.filter(x=>x!==id)].slice(0,50));form.reset()
 }catch{setNotice(failed)}finally{setBusy(false)}
 }}>
 <h3>{t("Проверить по коду","Код менен текшерүү")}</h3>
 <p>{t("Здесь появляются заявки с этого устройства. Для заявки с другого устройства введи личный код.","Бул түзмөктөн берилген өтүнмөлөр ушул жерде. Башка түзмөктөн берилсе, жеке кодду киргиз.")}</p>
 <label>{t("Код заявки","Өтүнмө коду")}<input name="code" autoComplete="off" required maxLength={40}/></label>
 {notice&&<p role="alert" className="warning">{notice}</p>}
 <button className="primary" disabled={busy}>{t("Проверить статус","Абалды текшерүү")}</button>
 </form></section>
}
