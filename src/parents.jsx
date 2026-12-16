function ParentDirectory({ui:{state,t,lang}}){
 const [result,show]=Wo.useState(null),[error,notice]=Wo.useState(""),[busy,wait]=Wo.useState(false)
 const [filter,search]=Wo.useState("")
 const course=result&&(state.clubs.find(c=>c.id===result.club)||state.allCourses.find(c=>c.id===result.club))
 const classes=state.clubs.filter(c=>[c.title.ru,c.title.ky,c.teacher].some(v=>v.toLowerCase().includes(filter.trim().toLowerCase())))
 const labels={approved:t("Ученик зачислен","Окуучу кабыл алынды"),pending:t("На рассмотрении","Каралууда"),rejected:t("Заявка отклонена","Өтүнмө четке кагылды")}
 async function lookup(e){
  e.preventDefault()
  if(busy)return
  const code=e.currentTarget.elements.receipt.value.trim().toLowerCase()
  wait(true);notice("");show(null)
  try{
   const rows=/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(code)?await clubDB.statuses([code]):[]
   if(!rows.length)notice(t("Заявка не найдена. Проверьте код.","Өтүнмө табылган жок. Кодду текшериңиз."))
   else show(rows[0])
  }catch{notice(t("Сейчас нет связи с сервером. Попробуйте ещё раз.","Сервер менен байланыш жок. Кайра аракет кылыңыз."))}
  finally{wait(false)}
 }
 return <section className="workspace">
  <div className="page-heading"><div><span className="eyebrow">{t("Для родителей","Ата-энелер үчүн")}</span><h1>{t("Ученики","Окуучулар")}</h1></div></div>
  <div className="family-grid">
   <form className="panel ch-form family-form" onSubmit={lookup}>
    <h2>{t("Проверить запись","Каттоону текшерүү")}</h2>
    <p>{t("Введите код ребёнка из раздела «Мои заявки». Для каждого кружка свой код.","Баланын «Өтүнмөлөрүм» бөлүмүндөгү кодун киргизиңиз. Ар бир ийримдин өз коду бар.")}</p>
    <label>{t("Код заявки","Өтүнмө коду")}<input name="receipt" required autoComplete="off" autoCapitalize="none" disabled={busy} onChange={()=>{show(null);notice("")}} maxLength={50}/></label>
    <button className="primary" disabled={busy}>{busy?t("Проверяем…","Текшерүү…"):t("Проверить запись","Каттоону текшерүү")}</button>
    {error&&<p className="warning" role="alert">{error}</p>}
    {result&&<div className="family-result" role="status"><strong className={'ch-'+result.status}>{labels[result.status]}</strong>
     <h3>{course?.title[lang]}</h3>
     {course?.archived?<p>{t("Кружок в архиве","Ийрим архивде")}</p>:course&&<><p>{course.teacher} · {course.room[lang]}</p>
     <p>{gl(course.days,lang)} · {course.start}–{course.end}</p></>}
    </div>}
   </form>
   <div className="panel family-groups">
    <h2>{t("Ученики по кружкам","Ийримдердеги окуучулар")}</h2>
    <label className="family-search"><input type="search" value={filter} aria-label={t("Поиск по кружкам","Ийрим издөө")} placeholder={t("Кружок или преподаватель","Ийрим же мугалим")} onChange={e=>search(e.target.value)}/></label>
    {classes.map(c=><article key={c.id}><div><h3>{c.title[lang]}</h3><p>{c.teacher} · {c.room[lang]}</p><p>{gl(c.days,lang)} · {c.start}–{c.end}</p></div>
    <span>{t("Зачислено","Кабыл алынды")} <b>{c.capacity-c.free}/{c.capacity}</b></span></article>)}
    {!classes.length&&<p>{t("Кружки не найдены","Ийримдер табылган жок")}</p>}
   </div>
  </div>
 </section>
}
