function ContactIcon({size}){
 return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true"><path d="M5 3h4l2 5-3 2a15 15 0 0 0 6 6l2-3 5 2v4a2 2 0 0 1-2 2A18 18 0 0 1 3 5a2 2 0 0 1 2-2Z"/></svg>
}
function TeacherContact({club,t}){
 const [contact,setContact]=Wo.useState(null)
 Wo.useEffect(()=>{
  let active=true
  clubDB.teacherContact(club.id).then(value=>{
   if(active)setContact(value||{})
  }).catch(()=>{if(active)setContact(false)})
  return ()=>{active=false}
 },[club.id])
 if(contact===null)return t("Загрузка…","Жүктөлүүдө…")
 if(!contact)return t("Не удалось загрузить","Жүктөлгөн жок")
 const valid=value=>/^\+[1-9]\d{6,14}$/.test(value)
 const phone=valid(contact.phone)?contact.phone:null
 const whatsapp=valid(contact.whatsapp)?contact.whatsapp:null
 if(!phone&&!whatsapp)return t("Не указаны","Көрсөтүлгөн жок")
 return <span className="teacher-numbers">
  {phone&&phone!==whatsapp&&<span>{phone}</span>}
  {whatsapp&&<span>{phone===whatsapp?t("Тел. и WhatsApp","Тел. жана WhatsApp"):"WhatsApp"} · {whatsapp}</span>}
 </span>
}
