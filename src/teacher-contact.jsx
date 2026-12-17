function ContactIcon({size}){
 return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true"><path d="M5 3h4l2 5-3 2a15 15 0 0 0 6 6l2-3 5 2v4a2 2 0 0 1-2 2A18 18 0 0 1 3 5a2 2 0 0 1 2-2Z"/></svg>
}
function TeacherContact({club,t}){
 const [contact,setContact]=Wo.useState(null)
 const [attempt,retry]=Wo.useState(0)
 Wo.useEffect(()=>{
  let active=true
  setContact(null)
  clubDB.teacherContact(club.id).then(value=>{
   if(active)setContact(value||{})
  }).catch(error=>{
   if(!active)return
   const http=/^[45][0-9]{2}$/.test(error.message)
   const code=http?[error.message,error.code].filter(Boolean).join(" · "):
    error.name==="TimeoutError"?"TIMEOUT":error.name==="SyntaxError"?"JSON":"NETWORK"
   setContact({error:code})
  })
  return ()=>{active=false}
 },[club.id,attempt])
 if(contact===null)return t("Загрузка…","Жүктөлүүдө…")
 if(contact.error)return <span className="teacher-numbers" role="status">
  <span>{contact.error==="PGRST202"
   ?t("Пока не опубликованы","Азырынча жарыялана элек")
   :t("Не удалось загрузить","Жүктөлгөн жок")+" ("+contact.error+")"}</span>
  <button type="button" className="link-button" onClick={()=>retry(n=>n+1)}>{t("Повторить","Кайталоо")}</button>
 </span>
 const valid=value=>/^\+[1-9]\d{6,14}$/.test(value)
 const phone=valid(contact.phone)?contact.phone:null
 const whatsapp=valid(contact.whatsapp)?contact.whatsapp:null
 if(!phone&&!whatsapp)return school.samplePhone(club,t)||t("Не указаны","Көрсөтүлгөн жок")
 return <span className="teacher-numbers">
  {phone&&phone!==whatsapp&&<span>{phone}</span>}
  {whatsapp&&<span>{phone===whatsapp?t("Тел. и WhatsApp","Тел. жана WhatsApp"):"WhatsApp"} · {whatsapp}</span>}
 </span>
}
