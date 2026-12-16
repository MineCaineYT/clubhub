function ParentDirectory({ui:{t,lang}}){
 const [rows,setRows]=Wo.useState(null),[error,notice]=Wo.useState(false),[busy,wait]=Wo.useState(false)
 const [name,setName]=Wo.useState('')
 async function lookup(e){
  e.preventDefault()
  if(busy||!name.trim().includes(' '))return
  wait(true);notice(false);setRows(null)
  try{setRows(await clubDB.directory(name.trim()))}
  catch{notice(true)}
  finally{wait(false)}
 }
 return <section className="workspace">
  <div className="page-heading"><div><span className="eyebrow">{t("Для родителей","Ата-энелер үчүн")}</span><h1>{t("Ученики","Окуучулар")}</h1></div></div>
  <div className="student-lookup">
   <form className="panel ch-form family-form" onSubmit={lookup}>
    <h2>{t("На какие кружки записан ученик?","Окуучу кайсы ийримдерге катталган?")}</h2>
    <p>{t("Введите полное имя и фамилию в любом порядке.","Атын жана фамилиясын толук, каалаган тартипте жазыңыз.")}</p>
    <div className="student-query">
    <input type="search" name="fullname" aria-label={t("Имя и фамилия ученика","Окуучунун аты-жөнү")} placeholder={t("Например, Вася Пупкин","Мисалы, Азамат Асанов")} required maxLength={120} autoComplete="off" value={name} disabled={busy} onChange={e=>{setName(e.target.value.replace(/\s/g,' '));setRows(null);notice(false)}}/>
    <button className="primary" disabled={busy||!name.trim().includes(' ')}>{busy?t("Ищем…","Издөө…"):t("Найти","Издөө")}</button>
    </div>
    {error&&<p className="warning" role="alert">{t("Не удалось выполнить поиск. Повторите попытку.","Издөө ишке ашкан жок. Кайра аракет кылыңыз.")}</p>}
   </form>
   <div aria-live="polite" className="student-results">
    {rows?.length===0&&<p className="panel">{t("Открытых записей не найдено. Проверьте написание или уточните у администратора, разрешён ли показ в поиске.","Ачык жазуулар табылган жок. Жазылышын текшериңиз же администраторго кайрылыңыз.")}</p>}
    {rows?.map((row,i)=><article key={i} className="panel">
     <h2>{row.name} {row.surname} <span>{row.grade}</span></h2>
     <p>{t("Подтверждённые кружки","Ырасталган ийримдер")}</p>
     <ul>{row.clubs.map((title,j)=><li key={j}>{title[lang]||title.ru}</li>)}</ul>
    </article>)}
   </div>
   <p className="student-hint">{t("Здесь видны только подтверждённые записи, для которых разрешён открытый поиск.","Бул жерде ачык издөөгө уруксат берилген ырасталган жазуулар гана көрсөтүлөт.")}</p>
  </div>
 </section>
}
