function ScheduleConflicts({ui:{state,lang,t,navigate}}){
 const pairs=[]
 const clubs=state.clubs.filter(c=>!c.archived)
 for(const [i,a] of clubs.entries()){
  for(const b of clubs.slice(i+1)){
   const days=a.days&b.days
   const start=a.start>b.start?a.start:b.start
   const end=a.end<b.end?a.end:b.end
   if(days&&start<end)pairs.push({a,b,days,start,end,room:school.sameRoom(a.room,b.room),teacher:clubDB.sameTeacher(a.teacher,b.teacher),available:a.free>0&&b.free>0})
  }
 }
 pairs.sort((a,b)=>Number(b.room)-Number(a.room)||Number(b.teacher)-Number(a.teacher)||Number(b.available)-Number(a.available)||a.start.localeCompare(b.start))
 return <section className="workspace">
  <button type="button" className="secondary back-courses" onClick={()=>navigate("admin")}>{t("← В админку","← Админ бөлүмүнө")}</button>
  <div className="page-heading"><h1>{t("Пересечения расписания","Жадыбалдагы дал келүүлөр")}</h1></div>
  {!clubDB.online?<p role="alert">{t("Не удалось загрузить расписание.","Жадыбал жүктөлгөн жок.")} <button type="button" className="link-button" onClick={()=>location.reload()}>{t("Повторить","Кайталоо")}</button></p>:
   !pairs.length?<p className="panel">{t("В текущем расписании пересечений нет.","Учурдагы жадыбалда дал келүүлөр жок.")}</p>:
   <div className="group-rolls">
    {pairs.map(({a,b,days,start,end,room,teacher,available})=><section className="panel" key={JSON.stringify([a.id,b.id])}>
     <h2>{gl(days,lang)} · {start}–{end}</h2>
     {room&&<p className="warning">{t("Конфликт кабинетов","Кабинеттердин убактысы дал келет")} · {a.room[lang]}</p>}
     {teacher&&<p className="warning">{t("Конфликт преподавателя","Мугалимдин убактысы дал келет")} · {a.teacher}</p>}
     {[a,b].map(c=><p key={c.id}><strong>{c.title[lang]||c.title.ru}</strong> · {c.start}–{c.end} · {c.room[lang]}</p>)}
     <strong className={available?"ch-approved":"warning"}>{available?t("Есть места в обоих кружках","Эки ийримде тең орун бар"):t("В одном или обоих кружках нет мест","Кеминде бир ийримде орун жок")}</strong>
    </section>)}
   </div>}
 </section>
}
