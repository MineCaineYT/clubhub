"use client";
import {useState} from "react";

type Student = {id:string;name:string;surname:string;grade:string;clubs:string[]};
type DirectoryUI = {
 students:Student[];state:{clubs:{id:string;archived?:boolean;title:Record<string,string>}[]};
 lang:string;t:(ru:string,ky:string)=>string;busy:boolean;
 removeStudent:(id:string,club:string)=>Promise<boolean>;
};

export default function StudentDirectory({ui}:{ui:DirectoryUI}){
 const {t,lang,state,students}=ui
 const [busy,setBusy]=useState(false)
 const [notice,setNotice]=useState("")
 const [error,setError]=useState("")
 const [filter,setFilter]=useState("")
 const [group,selectGroup]=useState("")
 const [archive,toggleArchive]=useState(false)
 const visible=state.clubs.filter(c=>!!c.archived===archive)
 const families=[...new Set(visible.map(school.family))]
 const groups=visible.filter(c=>!filter||school.family(c)===filter)
 const sorted=[...students].sort((a,b)=>
  (a.surname+" "+a.name).localeCompare(b.surname+" "+b.name,lang))
 async function remove(student:Student,id:string,title:string){
  const who=student.surname+" "+student.name+" ("+student.grade+")"
  if(busy||ui.busy||!await ClubViews.ask(t(
   "Исключить "+who+" из кружка «"+title+"»? Остальные кружки сохранятся.",
   who+" окуучусун «"+title+"» ийриминен чыгарасызбы? Башка ийримдери сакталат."
  ),t,t("Исключить","Чыгаруу")))return
  setBusy(true);setError("");setNotice("")
  try{
   const ok=await ui.removeStudent(student.id,id)
   setNotice(ok?t(who+" больше не в кружке «"+title+"».",who+" «"+title+"» ийриминен чыгарылды."):
    t("Список изменился. Проверьте обновлённые данные.","Тизме өзгөрдү. Маалыматты текшериңиз."))
  }catch(e){
   setError(e instanceof Error&&e.message==="404"
    ?t("Исключение пока не подключено. Выполните remove-student.sql в Supabase.","Supabase кызматында remove-student.sql файлын иштетиңиз.")
    :t("Не удалось подтвердить изменение. Обновите страницу и проверьте список.","Өзгөрүү ырасталган жок. Баракты жаңыртып, тизмени текшериңиз."))
  }finally{setBusy(false)}
 }
 return <div className="admin-content group-rolls">
  <div className="chips">{[false,true].map(v=><button key={String(v)} aria-pressed={archive===v} onClick={()=>{toggleArchive(v);setFilter("");selectGroup("")}}>{v?t("Архив","Архив"):t("В каталоге","Каталогдо")}</button>)}</div>
  <label>{t("Кружок","Ийрим")}
   <select value={filter} onChange={e=>{setFilter(e.target.value);selectGroup("")}}>
    <option value="">{t("Все кружки","Бардык ийримдер")}</option>
    {families.map(key=><option key={key} value={key}>{[...new Set(visible.filter(c=>school.family(c)===key).map(c=>school.title(c,lang)))].join(" / ")}</option>)}
   </select>
  </label>
  {filter&&groups.length>1&&<label>{t("Группа","Топ")}
   <select value={group} onChange={e=>selectGroup(e.target.value)}>
    <option value="">{t("Все группы","Бардык топтор")}</option>
    {groups.map(c=><option key={c.id} value={c.id}>{c.title[lang]}</option>)}
   </select>
  </label>}
  <ClubViews.Journal ui={ui} groups={groups.filter(c=>!group||c.id===group)} students={sorted}/>
  {notice&&<p role="status">{notice}</p>}
  {error&&<p className="warning" role="alert">{error}</p>}
  {groups.filter(c=>!group||c.id===group).map(c=>{
   const title=c.title[lang]||c.title.ru
   const members=sorted.filter(s=>s.clubs.includes(c.id))
   return <section className="panel" key={c.id}>
    <h2>{title} · {members.length}{c.archived&&t(" · Архив"," · Архив")}</h2>
    {!members.length&&<p>{t("Пока нет участников.","Азырынча катышуучулар жок.")}</p>}
    <ul>{members.map(s=><li key={s.id}>
     <span><strong>{s.surname} {s.name}</strong> · {s.grade}</span>
     <button type="button" className="secondary" disabled={busy||ui.busy}
      onClick={()=>remove(s,c.id,title)}>{t("Исключить","Чыгаруу")}</button>
    </li>)}</ul>
   </section>
  })}
 </div>
}
