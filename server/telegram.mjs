// Single worker per bot. Credentials belong only in the server environment.
import {setTimeout as sleep} from 'node:timers/promises'
import {pathToFileURL} from 'node:url'

export async function onMessage(db,send,message){
 if(message?.chat?.type!=='private')return
 const chat=message.chat.id
 if(message.text==='/stop'){
  await db.query('delete from clubhub.bot_links where chat_id=$1',[chat])
  await send(chat,'Уведомления отключены. Билдирмелер өчүрүлдү.')
  return
 }
 const code=/^\/start ([a-f0-9]{32})$/.exec(message.text)?.[1]
 if(!code)return
 const {rows}=await db.query(`update clubhub.bot_links set chat_id=$1,digest=null,expires=now()+interval '90 days'
   where digest=sha256(convert_to($2,'UTF8')) and expires>now() and chat_id is null returning locale`,[chat,code])
 if(!rows.length)return send(chat,'Ссылка недействительна. Шилтеме жараксыз.')
 return send(chat,rows[0].locale==='ky'?'Чечимди ушул жерге жөнөтөбүз. Өчүрүү үчүн /stop':'Решение придёт сюда. Отключить уведомления — /stop')
}

export async function deliver(db,send){
 await db.query(`delete from clubhub.bot_links where expires<=now()
   or application_id in(select id from clubhub.applications where removed_at is not null)`)
 const {rows}=await db.query(`select b.application_id,b.chat_id,b.locale,a.status,
   c.info->'title'->>b.locale as title from clubhub.bot_links b
   join clubhub.applications a on a.id=b.application_id join clubhub.courses c on c.id=a.club
   where a.status in ('approved','rejected') and b.chat_id is not null and b.retry_after<=now()
   order by a.decided limit 20`)
 for(const row of rows){
  const ok=row.status==='approved'
  const text=row.locale==='ky'?(ok?'Өтүнмө жактырылды':'Өтүнмө четке кагылды'):(ok?'Заявка одобрена':'Заявка отклонена')
  try{
   await send(row.chat_id,[row.title,text].filter(Boolean).join(' · '))
  }catch(error){
   if(error.status!==403){
    await db.query("update clubhub.bot_links set retry_after=now()+interval '1 minute' where application_id=$1",[row.application_id])
    continue
   }
  }
  await db.query('delete from clubhub.bot_links where application_id=$1',[row.application_id])
 }
}

async function main(){
 const {DATABASE_URL,TELEGRAM_BOT_TOKEN}=process.env
 if(!DATABASE_URL||!TELEGRAM_BOT_TOKEN)throw Error('Missing server configuration')
 const {default:pg}=await import('pg')
 const db=new pg.Pool({connectionString:DATABASE_URL,max:1})
 const api=async(method,body)=>{
  const res=await fetch('https://api.telegram.org/bot'+TELEGRAM_BOT_TOKEN+'/'+method,{
   method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(25000)
  })
  if(!res.ok)throw Object.assign(Error('Telegram request failed'),{status:res.status})
  return (await res.json()).result
 }
 const send=(chat_id,text)=>api('sendMessage',{chat_id,text,link_preview_options:{is_disabled:true}})
 const {username}=await api('getMe',{})
 let offset=0
 for(;;){
  try{
   const updates=await api('getUpdates',{offset,timeout:10,allowed_updates:['message']})
   await db.query(`insert into clubhub.bot_status values(true,$1,now())
    on conflict(singleton) do update set seen=now(),username=excluded.username`,[username])
   for(const u of updates){
    await onMessage(db,send,u.message)
    offset=u.update_id+1
   }
   await deliver(db,send)
  }catch{
   console.error('ClubHub notification cycle failed. Retrying.')
   await sleep(10000)
  }
 }
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)
 main().catch(()=>{console.error('Check bot token and database configuration.');process.exitCode=1})
