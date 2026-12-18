// Run with pg and a disposable local PostgreSQL cluster. Create only a fresh test database.
import pg from 'pg'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const host=process.env.PGHOST
assert.ok(host?.startsWith('/'),'Set PGHOST to a local PostgreSQL socket directory')
const sql=name=>readFileSync('supabase/'+name+'.sql','utf8')
const dbname='test_clubhub_'+Date.now()
const root=new pg.Client({host,database:'postgres'})
await root.connect()
await root.query('create database '+dbname)
const pool=new pg.Pool({host,database:dbname})
const q=(...args)=>pool.query(...args)
const one=async(...args)=>(await q(...args)).rows[0]
try{
 // Substitute local privilege targets without creating cluster roles.
 const local=s=>s.replaceAll('anon,authenticated','current_user')
 await q(`create schema clubhub;
 create table clubhub.sessions(fingerprint bytea,expires timestamptz);
 insert into clubhub.sessions values(sha256(convert_to('key','UTF8')),now()+interval '1 hour');
 create table clubhub.courses(id text primary key,subject_key text,archived boolean default false,info jsonb default '{}');
 insert into clubhub.courses(id,subject_key,archived) values('a','a',false),('b','b',false),('c','team',false),('d','team',true);
 create table clubhub.subject_terms(subject_key text primary key);
 insert into clubhub.subject_terms values('team');
 create function clubhub.course_list() returns jsonb language sql stable as $$select jsonb_agg(c) from clubhub.courses c$$;
 create table clubhub.state(id int,revision bigint,data jsonb);
 insert into clubhub.state values(1,1,'{"schedule":{
 "a":{"days":1,"capacity":1,"start":"16:10","end":"17:00"},
 "b":{"days":1,"capacity":3,"start":"17:00","end":"17:50"},
 "c":{"days":2,"capacity":3,"start":"15:20","end":"16:30"},
 "d":{"days":2,"capacity":3,"start":"15:20","end":"16:30"}},
 "contacts":[{"id":"teacher:team"},{"id":"c"},{"id":"b"}],"accounts":[]}');`)
 await q(sql('enrollment').split('alter table clubhub.applications')[0])
 await q('alter table clubhub.applications add column directory_allowed boolean default true')
 const catalog=sql('school-catalog')
 await q(catalog.slice(catalog.indexOf('create or replace function clubhub.check_places'),catalog.indexOf('create or replace function clubhub.check_restored_group')))
 const review=sql('enrollment')
 await q(review.slice(review.indexOf('create function public.clubhub_review'),review.indexOf('create or replace function public.clubhub_admin')))
 const submit=sql('auto-directory')
 await q(submit.slice(submit.indexOf('create or replace function public.clubhub_submit'),submit.indexOf('revoke all on function public.clubhub_submit')))
 await q(local(sql('submission-conflicts')))
 await q(local(sql('school-update')))
 const apply=(target,name)=>one("select public.clubhub_submit($1,$2,'Тестов','7A',gen_random_uuid(),true) as result",[target,name])
 const [x,y]=await Promise.all([apply('a','Иван'),apply('a','Илья')])
 assert.ok(x.result.ok&&y.result.ok)
 const ids=(await q('select id from clubhub.applications')).rows
 const approve="select public.clubhub_review('key',$1,'approved')"
 const first=await pool.connect(),second=await pool.connect()
 try{
  await first.query('begin')
  await first.query(approve,[ids[0].id])
  const waiting=second.query(approve,[ids[1].id]).catch(e=>e)
  for(let i=0;i<100;i++){
   const blocked=await one("select cardinality(pg_blocking_pids($1))>0 as blocked",[second.processID])
   if(blocked.blocked)break
   await new Promise(done=>setTimeout(done,10))
   assert.ok(i<99,'second review did not wait')
  }
  await first.query('commit')
  assert.equal((await waiting).code,'PT409')
 }finally{await first.query('rollback');first.release();second.release()}
 const winner=await one("select first_name,count(*) over() n from clubhub.applications where status='approved'")
 assert.equal(Number(winner.n),1)
 assert.equal((await apply('a','Максим')).result.error,'full')
 assert.ok((await apply('b',winner.first_name)).result.ok)
 console.log('PASS concurrent last seat, full group, adjacent classes')
 const {onMessage,deliver}=await import('../server/telegram.mjs')
 await q("alter table clubhub.applications add column removed_at timestamptz")
 const telegram="select public.clubhub_telegram_link(receipt,'ru') link from clubhub.applications where club='b'"
 assert.deepEqual((await one(telegram)).link,{})
 await q("insert into clubhub.bot_status values(true,'club_test_bot',now())")
 const {link}=await one(telegram)
 assert.match(link.code,/^[0-9a-f]{32}$/)
 const messages=[]
 const send=async (chat,text)=>messages.push([Number(chat),text])
 const message={chat:{type:'private',id:123},text:'/start '+link.code}
 await onMessage(pool,send,{...message,chat:{type:'group',id:999}})
 assert.equal(messages.length,0)
 await onMessage(pool,send,message)
 await onMessage(pool,send,{...message,chat:{type:'private',id:999}})
 assert.equal((await one(telegram)).link.linked,true)
 await q("update clubhub.applications set status='approved' where club='b'")
 await deliver(pool,send)
 assert.deepEqual(messages.at(-1),[123,'Заявка одобрена'])
 assert.equal(messages.length,3)
 await deliver(pool,send)
 assert.equal(messages.length,3)
 console.log('PASS one-time private Telegram subscription and simulated delivery')
 const del="select public.clubhub_delete_subject($1,$2,$3) as result"
 await assert.rejects(q(del,['invalid',1,'c']),{code:'42501'})
 assert.equal((await one(del,['key',0,'c'])).result.error,'stale')
 assert.equal((await one(del,['key',1,'a'])).result.error,'linked')
 for(const days of [16,32,62,63,64]){
  const update=q("update clubhub.state set data=jsonb_set(data,'{schedule,c,days}',to_jsonb($1::integer))",[days])
  if(days>=63)await assert.rejects(update,{code:'PT400'})
  else await update
 }
 const teachers=sql('admin-tools')
 await q(local(teachers.slice(teachers.indexOf('create or replace function clubhub.check_teacher_slot'),teachers.indexOf('notify pgrst'))))
 const rooms=sql('subject-rooms')
 await q(local(rooms.slice(rooms.indexOf('create or replace function clubhub.room_key'),rooms.indexOf('create or replace function public.clubhub_teaching'))))
 await q(`update clubhub.courses set info='{"teacher":"Анна","room":{"ru":"Кабинет 204"}}' where id in ('a','b');
 update clubhub.courses set info='{"teacher":"Ирина","room":{"ru":"105"}}' where id='c'`)
 const move="update clubhub.state set data=jsonb_set(data,'{schedule,c}', "+
  `'{"days":1,"capacity":3,"start":"16:20","end":"16:45"}')`
 await q(move)
 await assert.rejects(q(`update clubhub.courses set info=jsonb_set(info,'{teacher}','"Анна"') where id='c'`),{code:'PT409',message:'teacher_conflict'})
 await assert.rejects(q(`update clubhub.courses set info=jsonb_set(info,'{room}','{"ru":"204"}') where id='c'`),{code:'PT409',message:'room_conflict'})
 console.log('PASS actual teacher and room triggers, back-to-back resources')
 const {result}=await one(del,['key',1,'c'])
 assert.deepEqual(result.courses.map(c=>c.id).sort(),['a','b'])
 assert.deepEqual(Object.keys(result.schedule).sort(),['a','b'])
 assert.deepEqual(result.contacts,[{id:'b'}])
 assert.equal((await q('select * from clubhub.subject_terms')).rowCount,0)
 console.log('PASS extra days, blocked deletion, whole subject cleanup')
}finally{
 await pool.end()
 await root.query('drop database '+dbname)
 await root.end()
}
