function FamilyDirectory({ui:{t,lang,state}}){
 const [course,selectCourse]=Wo.useState('')
 const selected=state.clubs.find(c=>c.id===course)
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
  </div>
 </section>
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
