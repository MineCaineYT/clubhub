import {PGlite} from '@electric-sql/pglite'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const db=new PGlite()
await db.exec(`create role anon;create role authenticated;create schema clubhub;
create table clubhub.state(id int, revision bigint,data jsonb);
insert into clubhub.state values(1,1,'{"schedule":{"a":{"teacherContact":{"phone":"test"}},"b":{},"c":{}}}');
create table clubhub.applications(id uuid default gen_random_uuid(),receipt uuid unique,status text,removed_at timestamptz,decided timestamptz);
insert into clubhub.applications(receipt,status) values('00000000-0000-4000-8000-000000000000','pending'),('00000000-0000-4000-8000-000000000001','approved');
create table clubhub.sessions(fingerprint bytea,expires timestamptz);
insert into clubhub.sessions values(sha256(convert_to('auth','UTF8')),now()+interval '1 hour');
create table clubhub.courses(id text primary key,subject_key text,archived boolean default false);
insert into clubhub.courses(id,subject_key) values('a','sport'),('b','sport'),('c','music');
create function clubhub.course_list() returns jsonb language sql stable as $$select jsonb_agg(c) from clubhub.courses c$$;`)
const migration=readFileSync('supabase/hackathon.sql','utf8')
await db.exec(migration);await db.exec(migration)
await db.exec('set role anon')
const q=async sql=>(await db.query('select '+sql+' as data')).rows[0].data
const cancel=i=>q("clubhub_withdraw('00000000-0000-4000-8000-00000000000"+i+"')")
assert.equal((await cancel(2)).ok,false)
assert.equal((await cancel(1)).ok,false)
assert.equal((await cancel(0)).ok,true)
assert.equal((await cancel(0)).ok,false)
await assert.rejects(q("clubhub_archive_subject('xx',1,'a')"),/insufficient_privilege|42501/)
assert.equal((await q("clubhub_archive_subject('auth',2,'a')")).error,'stale')
const res=await q("clubhub_archive_subject('auth',1,'a')")
assert.equal(res.revision,2)
assert.deepEqual(res.courses.filter(x=>x.archived).map(x=>x.id).sort(),['a','b'])
assert.deepEqual(res.schedule.a,{})
console.log('Postgres OK')
await db.close()
