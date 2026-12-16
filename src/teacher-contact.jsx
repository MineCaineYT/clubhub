function TeacherContact({club,t}){
 const [open,setOpen]=Wo.useState(false)
 const [contact,setContact]=Wo.useState(null)
 const [error,setError]=Wo.useState(false)
 Wo.useEffect(()=>{
  if(!open)return
  let active=true
  clubDB.teacherContact(club.id).then(value=>{
   if(active)setContact(value||{})
  }).catch(()=>{if(active)setError(true)})
  return ()=>{active=false}
 },[open,club.id])
 const valid=value=>/^\+[1-9]\d{6,14}$/.test(value)
 const phone=valid(contact?.phone)?contact.phone:null
 const whatsapp=valid(contact?.whatsapp)?contact.whatsapp:null
 return <div className="teacher-contact">
  <span>{club.teacher}</span>
  <button className="link-button" type="button" aria-expanded={open} onClick={()=>{
   setOpen(!open);setError(false);setContact(null)
  }}>{open?t("Скрыть контакты","Байланышты жашыруу"):t("Узнать контакты","Байланышты көрүү")}</button>
  {open&&<div className="teacher-links" aria-live="polite">
   {error?t("Не удалось загрузить контакты. Попробуйте позже.","Байланыш жүктөлгөн жок. Кийин кайталаңыз."):
    !contact?t("Загрузка…","Жүктөлүүдө…"):
    !phone&&!whatsapp?t("Контакты пока не указаны.","Байланыш азырынча көрсөтүлгөн жок."):
    <>
     {phone&&<a href={"tel:"+phone}>{t("Позвонить","Чалуу")} · {phone}</a>}
     {whatsapp&&<a href={"https://wa.me/"+whatsapp.slice(1)} target="_blank" rel="noopener noreferrer">WhatsApp · {whatsapp}</a>}
    </>}
  </div>}
 </div>
}
