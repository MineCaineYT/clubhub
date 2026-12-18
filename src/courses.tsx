import {useState,useRef} from "react";
import {Plus, Pencil, Trash2, Archive, Undo2, ImagePlus, ArrowLeft} from "lucide-react";
import {days,dayList} from "../lib/clubs";

function formatTime(event){
 const input=event.currentTarget
 const numbers=input.value.replace(/[^0-9]/g,'').slice(0,4)
 input.value=numbers.length>2?numbers.slice(0,2)+':'+numbers.slice(2):numbers
}
const blank={id:null,title:{ru:"",ky:""},room:{ru:"",ky:""},description:{ru:"",ky:""},teacher:"",category:"sport",days:0,start:"16:10",end:"17:10",capacity:25};
async function compress(file){
 if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>10*1024*1024)throw Error()
 const img=await createImageBitmap(file)
 try{
  const canvas=document.createElement('canvas')
  const factor=Math.min(1,1280/img.width,960/img.height)
  canvas.width=Math.max(1,Math.round(img.width*factor))
  canvas.height=Math.max(1,Math.round(img.height*factor))
  const ctx=canvas.getContext('2d')
  ctx.drawImage(img,0,0,canvas.width,canvas.height)
  for(const q of [.87,.75,.6,.45,.3]){
   const src=canvas.toDataURL("image/webp",q)
   if(src.startsWith("data:image/webp;base64,")&&src.length<555000)return src.split(',')[1]
  }
  throw Error()
 }finally{img.close()}
}
function SubjectTerms({course,t}){
 const initial=school.terms(course)
 const [paid,setPaid]=useState(initial.amount>0)
 const field=catalogTranslation.useField(initial.note,1600,t)
 const note=field.ru
 const [amount,setAmount]=useState(initial.amount||'')
 const [period,setPeriod]=useState(initial.period)
 return <section className="cm-terms">
  <fieldset>
   <legend>{t('Стоимость занятий','Сабактын баасы')}</legend>
   <div className="cm-payment">
    {[false,true].map(value=><button key={String(value)} type="button" aria-pressed={paid===value}
     onClick={()=>setPaid(value)}>{value?t('Платно','Акы төлөнөт'):t('Бесплатно','Акысыз')}</button>)}
   </div>
  </fieldset>
  {paid&&<div className="cm-pair">
   <label>{t('Сумма в сомах','Сумма, сом')}<input type="number" name="amount" min={1} max={999999999} step={1}
    required inputMode="numeric" placeholder="1 000" value={amount} onChange={e=>setAmount(e.target.value)}/></label>
   <label>{t('Период оплаты','Төлөм мөөнөтү')}<select name="period" value={period} onChange={e=>setPeriod(e.target.value)}>
    {Object.entries(school.periods).map(([id,[ru,ky]])=><option key={id} value={id}>{t(ru,ky)}</option>)}
   </select></label>
  </div>}
  <label>{t('Примечание для всех групп','Бардык топтор үчүн эскертүү')}
   <textarea name="note" maxLength={1600} rows={3} {...field.source}/>
  </label>
  <p className="helper">{t('Оставьте поле пустым, чтобы скрыть примечание.','Эскертүүнү жашыруу үчүн талааны бош калтырыңыз.')}</p>
  <small role="status">{field.status}</small>
  {note.trim()&&<details>
   <summary>{t('Примечание на кыргызском языке','Кыргызча эскертүү')}</summary>
   <label>Эскертүү<textarea name="noteKy" rows={3} maxLength={1600} {...field.target}/></label>
  </details>}
 </section>
}
function Classroom({draft,common,t,lang}){
 const [custom,choose]=useState(!!draft.id&&!!draft.roomOverride)
 const base=draft.subjectRoom||draft.room
 const initial=common?base:draft.roomOverride&&draft.id?draft.room:{ru:'',ky:''}
 const field=catalogTranslation.useField(initial,100,t)
 const mode=common?'shared':custom?'custom':'inherit'
 return <section className="cm-instructor cm-room">
  <input type="hidden" name="roomMode" value={mode}/>
  <h3>{common?t('Кабинет кружка','Ийримдин кабинети'):t('Кабинет группы','Топтун кабинети')}</h3>
  {common?<p className="helper">{t('Изменения затронут только группы без отдельного кабинета.','Өзүнчө кабинети жок топтордо гана өзгөрөт.')}</p>:
   <div role="group" aria-label={t('Кабинет группы','Топтун кабинети')} className="cm-payment">
    <button type="button" aria-pressed={!custom} onClick={()=>choose(false)}>{t('Как в кружке','Ийримдегидей')}</button>
    <button type="button" aria-pressed={custom} onClick={()=>choose(true)}>{t('Другой кабинет','Башка кабинет')}</button>
   </div>}
  {mode==='inherit'?<div className="cm-inherited">
   <strong>{base[lang]||base.ru}</strong>
   <input type="hidden" name="room" value={base.ru}/>
   <input type="hidden" name="roomKy" value={base.ky||base.ru}/>
  </div>:<>
   <div className="cm-pair">
    <label>{t('Кабинет или место','Кабинет же жай')}
     <input required name="room" maxLength={100} placeholder={t('Например, 204','Мисалы, 204')} {...field.source}/>
    </label>
    <label>Өтүүчү жер
     <input name="roomKy" maxLength={100} {...field.target}/>
    </label>
   </div>
   <small role="status">{field.status}</small>
   <p className="helper">{t('Если кабинет ещё не назначен, укажите «Уточняется».','Кабинет белгилене элек болсо, «Такталууда» деп жазыңыз.')}</p>
  </>}
 </section>
}
function Instructor({draft,common,contacts,t}){
 const [custom,setCustom]=useState(!!draft.id&&!!draft.teacherOverride)
 const shared=contacts.find(c=>c.id==='teacher:'+school.family(draft))
 const own=contacts.find(c=>c.id===draft.id)
 const profile=common?shared:(draft.id&&draft.teacherOverride?{...own,teacher:draft.teacher}:null)
 const mode=common?'shared':custom?'custom':'inherit'
 return <section className="cm-instructor">
  <input type="hidden" name="teacherMode" value={mode}/>
  <h3>{common?t('Преподаватель кружка','Ийримдин мугалими'):t('Преподаватель группы','Топтун мугалими')}</h3>
  {common?<p className="helper">{t('Имя и контакты обновятся во всех группах, кроме тех, где выбран отдельный преподаватель.','Өзүнчө мугалим тандалган топтордон башка бардык топтордо аты-жөнү жана байланыштары жаңыланат.')}</p>:
   <div className="cm-payment">
    <button type="button" aria-pressed={!custom} onClick={()=>setCustom(false)}>{t('Как в кружке','Ийримдегидей')}</button>
    <button type="button" aria-pressed={custom} onClick={()=>setCustom(true)}>{t('Другой преподаватель','Башка мугалим')}</button>
   </div>}
  {mode==='inherit'&&<div className="cm-inherited">
   <strong>{shared?.teacher||draft.teacher}</strong>
   {shared?.phone&&<span>{shared.phone}</span>}
   {shared?.whatsapp&&<span>WhatsApp · {shared.whatsapp}</span>}
   <input type="hidden" name="teacher" value={shared?.teacher||draft.teacher}/>
  </div>}
  <fieldset hidden={mode==='inherit'} disabled={mode==='inherit'}>
   <label>{t('Имя и фамилия (кириллицей)','Аты-жөнү (кириллица)')}
    <input name="teacher" required maxLength={120} defaultValue={profile?.teacher||(common?draft.teacher:'')}/>
   </label>
   <div className="cm-pair">
    <label>{t('Телефон преподавателя','Мугалимдин телефону')}<input name="phone" type="tel" placeholder="+996" maxLength={30} defaultValue={profile?.phone||''}/></label>
    <label>WhatsApp<input name="whatsapp" type="tel" placeholder="+996" maxLength={30} defaultValue={profile?.whatsapp||''}/></label>
   </div>
   <p className="helper">{t('Номера видны в каталоге. Оставьте поле пустым, чтобы скрыть номер.','Номерлер каталогдо көрүнөт. Номерди жашыруу үчүн талааны бош калтырыңыз.')}</p>
  </fieldset>
 </section>
}
function Identity({draft,ui}){
 const {t}=ui
 const title=catalogTranslation.useField(draft.title,100,t)
 const description=catalogTranslation.useField(draft.description,1600,t)
 return <>
 <div className="cm-pair cm-identity"><label>{t('Название кружка','Ийримдин аталышы')}<input required maxLength={100} name="title" {...title.source}/></label>
 <CourseCategory ui={ui} current={draft.category}/></div>
 <label>{t('Описание','Сүрөттөмө')}<textarea name="description" required maxLength={1600} rows={4} {...description.source}/></label>
 <details><summary>{t('Проверить перевод на кыргызский','Кыргызча котормону текшерүү')}</summary>
 <label>Аталышы<input name="titleKy" maxLength={100} {...title.target}/></label>
 <label>Сүрөттөмө<textarea name="descriptionKy" rows={4} maxLength={1600} {...description.target}/></label>
 </details>
 <small role="status">{title.status||description.status}</small>
 </>
}
export default function Courses({ui}){
 const {state,t,lang}=ui
 const [draft,edit]=useState(null),[archive,filter]=useState(false),[busy,lock]=useState(false)
 const [image,preview]=useState(null),[error,fail]=useState(''),[success,notify]=useState('')
 const top=useRef(null)
 const shared=draft?.shared
 const creating=draft&&!draft.id&&!draft.parentId
 const common=shared||creating
 const hint=draft&&!shared&&school.gradeHint([
   ...(!creating&&!draft.archived?school.members(draft,state.clubs).filter(c=>c.id!==draft.id):[]),draft
 ],lang)
 const classroom=draft&&<Classroom draft={draft} common={common} lang={lang} t={t}/>
 const instructor=draft&&<Instructor draft={draft} common={common} contacts={ui.contacts||[]} t={t}/>
 const Cover=globalThis.ClubCover
 const [expanded,expand]=useState('')
 const rows=state.clubs.filter(c=>!!c.archived===archive)
 const families=Array.from(new Set(rows.map(school.family)))
 const allowed=['school-english','school-kyrgyz','school-chemistry'].includes(school.family(draft))?[7,8,9]:[7,8,9,10,11]
 function addGroup(c){
  const siblings=state.clubs.filter(row=>school.family(row)===school.family(c))
  const num=1+Math.max(1,...siblings.map(row=>Number(school.groupNumber(row))||0))
  open({...c,id:null,subjectKey:school.family(c),parentId:c.id,groupNumber:num,
    days:0,capacity:25,free:25,cover:null})
 }

 function open(c){
  edit(c?{...c,days:c.days&63,grades:c.grades||[7,8,9,10,11],
    title:{ru:school.title(c,'ru'),ky:school.title(c,'ky')}}:null);preview(null);fail('');notify('')
  requestAnimationFrame(()=>top.current?.scrollIntoView({block:'start'}))
 }
 const messages={
  invalid_room:t('Проверьте название кабинета.','Кабинеттин аталышын текшериңиз.'),
  room_conflict:t('Кабинет занят в это время. Выберите другой кабинет или время.','Кабинет бул убакта бош эмес. Башка кабинет же убакыт тандаңыз.'),
  invalid_contact:t('Укажите телефон с кодом страны.','Өлкө кодун көрсөтүңүз.'),
  invalid_terms:t('Проверьте сумму и период оплаты.','Сумманы жана төлөм мөөнөтүн текшериңиз.'),
  group_duplicate:t("Для этих классов такая группа уже есть, в том числе в архиве. Укажите другой номер.","Бул класстар үчүн мындай топ бар. Башка номерди көрсөтүңүз."),
  grade_in_use:t("У исключаемого класса есть заявки или зачисленные ученики. Сначала проверьте списки.","Бул класста өтүнмөлөр же катталган окуучулар бар. Адегенде тизмени текшериңиз."),
  invalid_grades:t("Дополнительные уроки доступны для 7–9 классов.","Кошумча сабактар 7–9-класстар үчүн."),
  missing:t("Группа изменилась. Обновите страницу.","Топ өзгөрдү. Баракты жаңыртыңыз."),
  teacher_conflict:t("У преподавателя уже есть занятие в это время.","Мугалимдин бул убакта сабагы бар."),invalid_teacher:t("Введите имя преподавателя кириллицей.","Мугалимдин аты-жөнүн кириллица менен жазыңыз."),
  invalid:t('Заполни поля, выбери дни и проверь время.','Талааларды толтуруп, күндөрдү жана убакытты текшер.'),
  photo:t('Выбери JPG, PNG или WebP до 10 МБ.','10 МБ чейинки JPG, PNG же WebP танда.'),
  stale:t('Данные изменились. Обнови страницу перед редактированием.','Маалымат өзгөрдү. Баракты жаңырт.'),
  linked:t('У кружка есть заявки или связанные данные. Отправь его в архив, чтобы сохранить историю.','Байланышкан маалымат бар. Тарыхты сактоо үчүн архивге жөнөт.'),
  conflict:t('Не хватает мест для записанных учеников или есть пересечение расписания.','Орун жетишсиз же сабактардын убактысы дал келет.'),
  network:t('Не удалось подтвердить изменения. Обнови страницу и проверь список.','Өзгөрүү ырасталган жок. Баракты жаңырт.')
 }
 async function run(operation,c,fields=null){
  if(busy)return
  const conflict=school.roomConflict(state.clubs,operation,c,fields)
  if(conflict){
   const {a,b,days:mask,start,end}=conflict
   const location=a.room[lang]||a.room.ru
   fail(t('Конфликт кабинетов','Кабинеттердин убактысы дал келет')+' · '+location+' · '+dayList(mask,lang)+' · '+start+'–'+end+
    '. «'+(a.title[lang]||a.title.ru)+'» '+t('и','жана')+' «'+(b.title[lang]||b.title.ru)+'». '+t('Выберите другой кабинет или время.','Башка кабинет же убакыт тандаңыз.'))
   if(!draft)top.current?.scrollIntoView()
   return
  }
  const warning=clubDB.teacherWarning(ui,operation,c,fields)
  if(warning){fail(warning);if(!draft)top.current?.scrollIntoView();return}
  if(operation==='archive_subject'&&!await ClubViews.ask(t(
   'Архивировать все активные группы «'+school.title(c,lang)+'»? Заявки и участники сохранятся.',
   '«'+school.title(c,lang)+'» ийриминин бардык активдүү топтору архивге жылдырылсынбы? Өтүнмөлөр жана катышуучулар сакталат.'
  ),t,t('В архив','Архивге')))return
  if(operation==='delete_subject'){
   const count=state.clubs.filter(row=>school.family(row)===school.family(c)).length
   if(!await ClubViews.ask(t('Удалить кружок «'+school.title(c,lang)+'» навсегда? Будут удалены все группы, включая архивные ('+count+'), обложки и контакты. Если есть заявки, удаление заблокируется.',
    '«'+school.title(c,lang)+'» ийримин биротоло өчүрөсүзбү? Архивдеги топтор менен кошо бардык топтор ('+count+'), сүрөттөр жана байланыштар өчөт. Өтүнмөлөр болсо, өчүрүү бөгөттөлөт.'),t,t('Удалить кружок','Ийримди өчүрүү')))return
  }
  if(operation==='delete'&&!await ClubViews.ask(t('Удалить группу без возможности восстановления?','Ийримди биротоло өчүрөсүзбү?')+'\n'+c.title[lang],t))return
  if(operation==='archive'&&!await ClubViews.ask(t('Убрать из каталога и закрыть запись? Заявки сохранятся.','Каталогдон алып, каттоону жабасызбы? Өтүнмөлөр сакталат.')+'\n'+c.title[lang],t))return
  lock(true);fail('');notify('')
  try{
   const result=await ui.course(operation,c.id,fields,fields?image:null)
   if(result.contactFailed){
    edit({...c,parentId:null,id:result.id});preview(null)
    fail(t("Не удалось подтвердить сохранение категории и контактов. Повторите сохранение.","Багыт жана байланыш маалыматтары сакталганы ырасталган жок. Кайра сактаңыз."))
    return
   }
   open(null)
   if(operation==='restore'||operation==='create'){
    filter(false);expand(school.family(c)||result.id)
   }
   notify(({delete_subject:t('Кружок и все его группы удалены','Ийрим жана бардык топтор өчүрүлдү'),archive_subject:t('Кружок перенесён в архив','Ийрим архивге жылдырылды'),delete:t('Группа удалена','Ийрим өчүрүлдү'),archive:t('Группа в архиве','Ийрим архивде'),restore:t('Группа восстановлена','Ийрим калыбына келтирилди')})[operation]||t('Изменения сохранены','Ийрим сакталды'))
  }catch(e){fail(operation==='delete_subject'&&e.message==='404'?t('Подключите school-update.sql в Supabase.','Supabase кызматына school-update.sql файлын кошуңуз.'):operation==='archive_subject'&&e.message==='404'?t('Подключите hackathon.sql в Supabase.','Supabase кызматына hackathon.sql файлын кошуңуз.'):messages[e.message]||messages.network);if(!draft)top.current?.scrollIntoView()}
  finally{lock(false)}
 }
 async function submit(event){
  event.preventDefault()
  if(busy)return
  const element=event.currentTarget
  const form=new FormData(element)
  const get=k=>String(form.get(k)||'').trim()
  const missing=['title','description','note','room'].filter(k=>get(k)&&!get(k+'Ky')&&element.elements.namedItem(k).type!=='hidden')
  if(missing.length){
   element.inert=true
   lock(true)
   try{
    await Promise.all(missing.map(async key=>{
     const limit=element.elements.namedItem(key+'Ky').maxLength
     form.set(key+'Ky',await catalogTranslation.translate(get(key),limit))
    }))
   }catch{fail(catalogTranslation.error(t));return}
   finally{element.inert=false;lock(false)}
   if(!element.isConnected)return
  }
  const localized=k=>({ru:get(k),ky:get(k+'Ky')||get(k)})
  const details=common?{terms:{amount:Number(get('amount')),period:get('period')||'quarter',
   note:{ru:get('note'),ky:get('note')?get('noteKy'):''}},title:localized('title'),description:localized('description'),category:get('category')}:
   {title:draft.title,description:draft.description,category:draft.category}
  if(!details.title.ru||!details.description.ru){fail(t('Заполните название и описание.','Аталышын жана сүрөттөмөнү толтуруңуз.'));return}
  const phone=get('phone').replace(/[ ()-]/g,''), whatsapp=get('whatsapp').replace(/[ ()-]/g,'')
  if([phone,whatsapp].some(value=>value&&!/^[+][1-9][0-9]{6,14}$/.test(value))){fail(t("Укажите номер с кодом страны, начиная с +.","Номерди + жана өлкө коду менен жазыңыз."));return}
  const teaching={room:localized('room'),roomMode:get('roomMode'),teacherMode:get('teacherMode'),teacher:get('teacher'),phone,whatsapp}
  if(!teaching.room.ru){fail(messages.invalid_room);return}
  if(!teaching.teacher){fail(messages.invalid_teacher);return}
  if(shared){run('subject',draft,{...details,...teaching});return}
  if(!draft.grades.length){fail(t("Выберите хотя бы один класс.","Кеминде бир классты тандаңыз."));return}
  const fields={groupName:get("groupName"),grades:draft.grades,groupNumber:Number(get('groupNumber'))||null,parentId:draft.parentId||null,...teaching,...details,days:draft.days,capacity:+get('capacity'),start:get('start'),end:get('end')}
  if(fields.days&&!clubDB.schoolHours(fields)){fail(t("Пн с 16:10, вт–сб с 15:20. Окончание до 18:00 включительно.","Дүйшөмбү 16:10дон, шейшемби–ишемби 15:20дан башталат. Аяктоо 18:00гө чейин."));return}
  if(!fields.days||fields.start>=fields.end||!fields.title.ru||!fields.teacher||!fields.room.ru||!fields.description.ru){fail(messages.invalid);return}
  run(draft.id?'update':'create',draft,fields)
 }
 const clashes=draft?[]:school.schedulePairs(state.clubs).filter(pair=>pair.room||pair.teacher)
 const warning=error&&<p role="alert" className="warning">{error}</p>
 return <div ref={top} className="cm">
 {!draft?<><div className="cm-head"><h2>{t('Кружки','Ийримдер')} · {families.length}</h2>
 <button className="primary" disabled={busy} onClick={()=>open(blank)}><Plus size={18}/>{t('Добавить кружок','Ийрим кошуу')}</button></div>
 <div className="schedule-check">
 <a className="link-button" href="?panel=conflicts" onClick={ev=>{ev.preventDefault();ui.navigate("conflicts")}}>{t("Пересечения расписания","Жадыбалдагы дал келүүлөр")}</a>
 <span className={clashes.length?'warning':'helper'}>{clashes.length?
  t('Конфликты преподавателей и кабинетов','Мугалимдердин жана кабинеттердин дал келүүлөрү')+' · '+clashes.length:
  t('Конфликтов преподавателей и кабинетов нет','Мугалимдер менен кабинеттердин убактысы дал келбейт')}</span>
 </div>
 <div className="chips">{[false,true].map(v=><button key={String(v)} disabled={busy} aria-pressed={archive===v} onClick={()=>{filter(v);fail('');notify('')}}>{v?t('Архив','Архив'):t('В каталоге','Каталогдо')}</button>)}</div>
 {success&&<p className="info" role="status">{success}</p>}{warning}
 {!rows.length&&<p className="panel">{archive?t('Архив пуст','Архив бош'):t('Добавьте первый кружок','Биринчи ийримди кошуңуз')}</p>}
 {families.map(key=>{
 const list=rows.filter(c=>school.family(c)===key)
 const first=list[0],shown=expanded===key
 const name=[...new Set(list.map(c=>school.title(c,lang)))].join(' / ')
 const total=list.reduce((sum,c)=>sum+c.capacity,0)
 const free=list.reduce((sum,c)=>sum+c.free,0)
 return <article className="panel cm-family" key={key}>
 <button type="button" className="cm-family-head" aria-expanded={shown} onClick={()=>expand(shown?'':key)}>
  <Cover course={first} alt=""/>
  <span><strong>{name}</strong><small>{t('Групп','Топтор')} · {list.length}　{t('Свободно','Бош орун')} · {free} / {total} · {school.price(first,lang)}</small></span>
  <span className="cm-expand" aria-hidden="true">{shown?'−':'+'}</span>
 </button>
 {shown&&<div className="cm-group-body">
 <div className="cm-actions">
 <button type="button" disabled={busy} className="secondary" onClick={()=>open({...first,shared:true})}><Pencil size={16}/>{t('Изменить кружок','Ийримди өзгөртүү')}</button>
 {!archive&&<button type="button" className="primary" disabled={busy} onClick={()=>addGroup(first)}><Plus size={16}/>{t('Добавить группу','Топ кошуу')}</button>}
 {!archive&&<button type="button" className="secondary" disabled={busy} onClick={()=>run('archive_subject',first)}><Archive size={16}/>{t('В архив весь кружок','Ийримди толук архивге жылдыруу')}</button>}
 <button type="button" className="secondary cm-danger" disabled={busy} onClick={()=>run('delete_subject',first)}><Trash2 size={16}/>{t('Удалить весь кружок','Ийримди толук өчүрүү')}</button>
 </div>
 {list.map(c=><section className="cm-group" key={c.id}>
 <div><h3>{c.groupName&&c.groupName+" · "}{list.some(row=>school.title(row,lang)!==school.title(c,lang))?c.title[lang]:school.groupNumber(c)?t('Группа ','Топ ')+school.groupNumber(c):school.title(c,lang)}</h3>
 <p>{t('Классы','Класстар')} · {c.grades?.join(', ')||'7–11'}　{t('Записано','Катталды')} · {c.capacity-c.free} / {c.capacity}</p>
 <p>{dayList(c.days,lang)} · {c.start}–{c.end}</p>
 <p>{c.teacher}{c.teacherOverride&&<strong className="cm-independent">{t('Отдельный преподаватель','Өзүнчө мугалим')}</strong>} · {c.room[lang]}{c.roomOverride&&<strong className="cm-independent">{t('Другой кабинет','Башка кабинет')}</strong>}</p>
 {!clubDB.schoolHours(c)&&<p className="warning">{t('Проверьте время','Убакытты текшериңиз')}</p>}</div>
 <div className="cm-actions">
 <button disabled={busy} className="secondary" onClick={()=>open(c)}><Pencil size={16}/>{t('Изменить группу','Топту өзгөртүү')}</button>
 <button disabled={busy} className="secondary" onClick={()=>run(archive?'restore':'archive',c)}>{archive?<Undo2 size={16}/>:<Archive size={16}/>}{archive?t('Восстановить','Калыбына келтирүү'):t('В архив','Архивге')}</button>
 <button disabled={busy} className="secondary cm-danger" onClick={()=>run('delete',c)}><Trash2 size={16}/>{t('Удалить','Өчүрүү')}</button>
 </div></section>)}
 </div>}
 </article>})}</>:<>
 <div className="cm-head"><button className="secondary" disabled={busy} onClick={()=>open(null)}><ArrowLeft size={16}/>{t('К списку','Тизмеге')}</button><h2>{shared?t('Изменить кружок','Ийримди өзгөртүү'):draft.id?t('Изменить группу','Топту өзгөртүү'):draft.parentId?t('Новая группа','Жаңы топ'):t('Новый кружок','Жаңы ийрим')}</h2></div>
 <form className="cm-form panel" onSubmit={submit}>
 <p className="helper">{t('Google Translate переводит публичные поля на кыргызский после выхода из поля. Перевод можно исправить до сохранения.','Талаадан чыкканда Google Translate жалпыга ачык текстти кыргызчага которот. Сактоодон мурун котормону оңдосоңуз болот.')}</p>
 {common&&<>
 {shared&&<p className="helper">{t('Изменения применятся ко всем группам кружка, включая архивные.','Өзгөртүүлөр архивдеги топторду кошо бардык топторго колдонулат.')}</p>}
 <div className="cm-photo">
 {image?<img src={'data:image/webp;base64,'+image} alt=""/>:<Cover course={image===''?{...draft,cover:null}:draft} alt=""/>}
 <div><h3>{t('Обложка','Сүрөт')}</h3><p>JPG, PNG, WebP · {t('до 10 МБ','10 МБ чейин')}</p>
 <label className="secondary cm-upload"><ImagePlus size={18}/>{t('Выбрать фото','Сүрөт тандоо')}<input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={async e=>{
  const file=e.currentTarget.files?.[0];e.currentTarget.value='';if(!file)return
  lock(true);fail('');try{preview(await compress(file))}catch{fail(messages.photo)}finally{lock(false)}
 }}/></label>
 {(image||draft.cover&&image===null)&&<button type="button" className="secondary" disabled={busy} onClick={()=>preview(image?null:'')}>{image?t('Отменить замену','Артка кайтуу'):t('Убрать фото','Сүрөттү алып салуу')}</button>}
 {error===messages.photo&&warning}</div></div>
 <Identity draft={draft} ui={ui}/>
 {classroom}
 {instructor}
 <SubjectTerms course={draft} t={t}/>
 </>}
 {!shared&&<>
 {creating&&<h3>{t('Первая группа','Биринчи топ')}</h3>}
 {draft.title[lang]&&<div><h3>{draft.title[lang]}</h3></div>}
 <label>{t('Название группы · необязательно','Топтун аталышы · милдеттүү эмес')}<input name="groupName" maxLength={100} defaultValue={draft.id?draft.groupName||'':''} placeholder={t('Например, Начинающие','Мисалы, Башталгычтар')}/></label>
 <div className="cm-pair">
 <label>{t('Номер группы','Топтун номери')}<input type="number" name="groupNumber" min={1} max={99} required={!!draft.parentId} defaultValue={draft.groupNumber??''} placeholder={t('Без номера','Номерсиз')}/></label>
 <label>{t('Количество мест','Орундардын саны')}<input name="capacity" type="number" required min={1} max={500} defaultValue={draft.capacity}/></label>
 </div>
 <fieldset><legend>{t('Для каких классов','Кайсы класстар үчүн')}</legend>
 <div className="days cm-grades">{allowed.map(n=><button type="button" key={n} aria-pressed={draft.grades.includes(n)}
 onClick={()=>edit({...draft,grades:draft.grades.includes(n)?draft.grades.filter(g=>g!==n):[...draft.grades,n].sort((a,b)=>a-b)})}>{n}</button>)}</div>
 {hint&&<p className="helper" aria-live="polite">{t('В форме записи','Катталуу формасында')} · {hint.label} · {hint.placeholder}</p>}
 </fieldset>
 {state.clubs.some(c=>c.id===draft.id&&(c.days&~63))&&<p className="warning">{t("При сохранении занятия в воскресенье будут убраны. Проверьте выбранные дни.","Сактаганда жекшемби күндөрү алынып салынат. Күндөрдү текшериңиз.")}</p>}
 <fieldset><legend>{t('Дни занятий','Сабак күндөрү')}</legend><div className="days">{days[lang].slice(0,4).map((d,i)=><button key={i} type="button" aria-pressed={!!(draft.days&1<<i)} onClick={()=>edit({...draft,days:draft.days^(1<<i)})}>{d}</button>)}
 {days[lang].slice(4,6).map((d,i)=><label className="extra-day" key={d}><input type="checkbox" checked={!!(draft.days&(16<<i))} onChange={()=>edit({...draft,days:draft.days^(16<<i)})}/>{d}</label>)}
 </div></fieldset>
 <p className="helper">{t("Пн с 16:10, вт–сб с 15:20. Окончание до 18:00 включительно.","Дүйшөмбү 16:10дон, шейшемби–ишемби 15:20дан башталат. Аяктоо 18:00гө чейин.")}</p>
 <div className="cm-pair"><label>{t('Начало','Башталышы')}<input required name="start" type="text" inputMode="numeric" maxLength={5} pattern="1[5-8]:[0-5][0-9]" placeholder="16:10" onChange={formatTime} defaultValue={draft.start}/></label>
 <label>{t('Окончание','Аякташы')}<input required name="end" type="text" inputMode="numeric" maxLength={5} pattern="1[5-8]:[0-5][0-9]" placeholder="16:10" onChange={formatTime} defaultValue={draft.end}/></label></div>
 {!creating&&<>{classroom}{instructor}</>}
 </>}
 {warning}<div className="cm-actions"><button className="primary" disabled={busy}>{busy?t('Обработка…','Күтүңүз…'):shared?t('Сохранить для всех групп','Бардык топтор үчүн сактоо'):t('Сохранить','Сактоо')}</button>
 <button type="button" className="secondary" disabled={busy} onClick={()=>open(null)}>{t('Отмена','Жокко чыгаруу')}</button></div>
 </form></>}
 </div>
}
