function toolsError(t,error){
 return error.message==="404"?t("Подключите admin-tools.sql в Supabase.","Supabase кызматында admin-tools.sql файлын иштетиңиз."):
 t("Не удалось подтвердить изменение. Обновите страницу.","Өзгөрүү ырасталган жок. Баракты жаңыртыңыз.")
}

function CourseCategory({ui:{t,lang},current}){
 const React=globalThis.clubhubModules.react
 const [value,choose]=React.useState(current)
 const [open,toggle]=React.useState(false)
 const [busy,lock]=React.useState(false)
 const field=catalogTranslation.useField({ru:"",ky:""},48,t)
 const {ru,ky}=field
 const [error,fail]=React.useState("")
 async function add(){
  if(busy||!ru.trim())return
  lock(true);fail("")
  try{
   const label=ru.trim().replace(/\s+/g," ")
   const existing=Object.values(clubCategories.byId).find(c=>c.ru.toLowerCase()===label.toLowerCase())
   let translated=ky.trim()
   if(!existing&&!translated){
    try{translated=await catalogTranslation.translate(label,48)}
    catch{fail(catalogTranslation.error(t));return}
   }
   const item=existing||await clubDB.addCategory(label,translated)
   choose(item.id);toggle(false);field.reset()
  }catch(e){fail(toolsError(t,e))}finally{lock(false)}
 }
 return <div className="custom-category">
  <label>{t("Категория","Багыт")}
   <select name="category" value={value} onChange={e=>choose(e.target.value)}>
    {!clubCategories.byId[value]&&<option value={value}>{t("Текущая категория","Учурдагы багыт")}</option>}
    {clubCategories.groups.map(group=><optgroup key={group.ru} label={group[lang]}>
     {group.items.map(item=><option key={item.id} value={item.id}>{item[lang]}</option>)}
    </optgroup>)}
   </select>
  </label>
  <button type="button" className="link-button" disabled={busy} aria-expanded={open} onClick={()=>toggle(!open)}>{open?t("Отмена","Жокко чыгаруу"):t("+ Своя категория","+ Өз багытым")}</button>
  {open&&<div className="custom-category" onKeyDown={e=>{if(e.key==="Enter"&&e.target.tagName==="INPUT"){e.preventDefault();add()}}}>
   <label>{t("Название","Аталышы")}<input autoFocus maxLength={48} disabled={busy} {...field.source}/></label>
   <label>{t("Перевод на кыргызский","Кыргызча котормосу")}<input maxLength={48} disabled={busy} {...field.target}/></label>
   <small role="status">{field.status}</small>
   <button type="button" disabled={busy||!ru.trim()} className="secondary" onClick={add}>{t("Добавить и выбрать","Кошуу жана тандоо")}</button>
   {error&&<p className="warning" role="alert">{error}</p>}
  </div>}
 </div>
}

function ClearHistory({ui:{t,busy}}){
 const React=globalThis.clubhubModules.react
 const [saving,lock]=React.useState(false),[notice,show]=React.useState("")
 async function clear(){
  if(saving||!await ClubViews.ask(t("Скрыть все прежние заявки на публичной вкладке «Заявки»? Очередь и участники останутся. Новые заявки будут видны всем.","Мурунку өтүнмөлөр жалпы тизмеден жашырылсынбы? Кезек жана катышуучулар сакталат. Жаңы өтүнмөлөр баарына көрүнөт."),t))return
  lock(true);show("")
  try{await clubDB.clearHistory();show(t("Публичная история очищена. Очередь и участники сохранены.","Жалпы тизме тазаланды. Кезек жана катышуучулар сакталды."))}
  catch(e){show(toolsError(t,e))}finally{lock(false)}
 }
 return <div className="history-action">
  <button className="secondary" disabled={busy||saving} onClick={clear}>{t("Очистить публичную историю","Жалпы тизмени тазалоо")}</button>
  {notice&&<p role="status">{notice}</p>}
 </div>
}
