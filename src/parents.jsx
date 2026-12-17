function FamilyDirectory({ui:{t,lang,state}}){
 const [course,selectCourse]=Wo.useState('')
 const subjects=school.catalog(state.clubs)
 const selected=subjects.find(c=>c.id===course)
 return <section className="workspace">
  <div className="page-heading"><div><span className="eyebrow">{t("Для родителей","Ата-энелер үчүн")}</span><h1>{t("Ученики","Окуучулар")}</h1></div></div>
  <div className="student-lookup">
   <section className="panel ch-form roster-picker">
    <h2>{t("Участники кружка","Ийримдин катышуучулары")}</h2>
    <label>{t("Кружок","Ийрим")}
     <select value={course} onChange={e=>selectCourse(e.target.value)}>
      <option value="">{t("Выберите кружок","Ийримди тандаңыз")}</option>
      {subjects.map(c=><option key={c.id} value={c.id}>{c.title[lang]||c.title.ru}</option>)}
     </select>
    </label>
    {selected&&<ClubRoster key={selected.id} club={selected} clubs={state.clubs} lang={lang} t={t} inline/>}
   </section>
  </div>
 </section>
}
function ClubRoster({club,clubs,lang,t,inline=false}){
 const [open,toggle]=Wo.useState(inline)
 const root=Wo.useRef(null)
 Wo.useEffect(()=>{
  if(open&&!inline)root.current?.scrollIntoView({block:'start'})
 },[open,inline])
 const groups=school.members(club,clubs)
 return <section className="club-roster" ref={root}>
  {!inline&&<button type="button" className="secondary block" aria-expanded={open} onClick={()=>toggle(!open)}>
   {open?t('Скрыть участников','Тизмени жашыруу'):t('Посмотреть участников','Катышуучуларды көрүү')}
  </button>}
  {open&&<div className="family-groups">
   <p className="helper">{t('В списке только зачисленные ученики с разрешением на публикацию.','Тизмеде жарыялоого уруксат берген, ийримге кабыл алынган окуучулар гана көрсөтүлөт.')}</p>
   {groups.map(c=><RosterSection key={c.id} club={c} lang={lang} t={t}/>)}
  </div>}
 </section>
}
function RosterSection({club,lang,t}){
 const [rows,setRows]=Wo.useState(null)
 const [error,failed]=Wo.useState(false)
 const [attempt,retry]=Wo.useState(0)
 Wo.useEffect(()=>{
  let active=true
  failed(false)
  setRows(null)
  clubDB.roster(club.id).then(items=>{
   if(!active)return
   const compare=new Intl.Collator('ru',{sensitivity:'base',numeric:true}).compare
   setRows(items.sort((a,b)=>compare(a.grade,b.grade)||compare(a.surname,b.surname)||compare(a.name,b.name)))
  }).catch(()=>{if(active)failed(true)})
  return ()=>{active=false}
 },[club.id,attempt,club.free])
 const number=school.groupNumber(club)
 const title=club.groupName?club.groupName:number?t('Группа '+number,number+'-топ'):club.title[lang].split(' · ').at(-1)
 const classes={}
 for(const row of rows||[]){
  const grade=parseInt(row.grade,10)
  ;(classes[grade]??=[]).push(row)
 }
 const label=(number||club.groupName)&&club.grades?.length?title+' · '+club.title[lang].split(' · ')[1]:title
 return <section className="roster-section" aria-live="polite">
  <h3>{label}</h3>
  <p>{Nl(club.days,lang)} · {club.start}–{club.end}</p>
  {error?<p role="alert">{t('Список пока недоступен.','Тизме азырынча жеткиликсиз.')} <button className="link-button" type="button" onClick={()=>retry(n=>n+1)}>{t('Повторить','Кайталоо')}</button></p>
   :!rows?<p>{t('Загружаем…','Жүктөлүүдө…')}</p>
   :!rows.length?<p>{t('В открытом списке пока нет участников.','Ачык тизмеде азырынча катышуучулар жок.')}</p>
   :Object.entries(classes).map(([grade,pupils])=><table key={grade}>
     <caption>{t(grade+' класс',grade+'-класс')} · {pupils.length}</caption>
     <thead><tr><th scope="col">{t('Фамилия','Фамилиясы')}</th><th scope="col">{t('Имя','Аты')}</th><th scope="col">{t('Класс','Класс')}</th></tr></thead>
     <tbody>{pupils.map((row,i)=><tr key={i}><td>{row.surname}</td><td>{row.name}</td><td>{row.grade}</td></tr>)}</tbody>
    </table>)}
 </section>
}
