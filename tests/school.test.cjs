const assert = require('node:assert/strict')
const test = require('node:test')
const fs = require('node:fs')
const vm = require('node:vm')
const read = path => fs.readFileSync(__dirname+'/../'+path,'utf8')
const school = vm.runInNewContext(read('school.js')+'\nschool')
const clubs = JSON.parse(read('supabase/school-catalog.sql').split('$items$')[1])
  .map(({id,info,slot})=>({id,...info,...slot,free:slot.capacity}))

test('one catalog entry per subject, seats and days combined',()=>{
  const cards = school.catalog(clubs)
  assert.equal(cards.length,8)
  const english = cards.find(c=>c.id==='school-english-1')
  assert.equal(english.free,75)
  assert.equal(english.days,15)
  assert.equal(english.title.ru,'Английский язык (дополнительные уроки)')
  assert.equal(school.catalog(clubs.filter(c=>c.days & 1)).find(c=>c.id.startsWith('school-english')).free,25)
})

test('grade eligibility, manual choice, full groups and changes of grade',()=>{
  const groups = clubs.filter(c=>c.id.startsWith('school-english'))
    .map((c,i)=>({...c,grades:i?[9]:[7,8]}))
  function pick(grade,choice='') {
    const values = [grade,choice]
    return school.useGroups({useState:()=>[values.shift()]},groups[0],{state:{clubs:groups},lang:'ru'})
  }
  assert.equal(pick('8B').course.id,groups[0].id)
  assert.equal(pick('9A').ready,false)
  assert.equal(pick('9A',groups[2].id).course.id,groups[2].id)
  assert.equal(pick('7B',groups[2].id).course.id,groups[0].id)
  assert.equal(pick('10A').ready,false)
  groups[1].free=0
  assert.equal(pick('11B').ready,false)
  assert.equal(pick('9A').ready,false)
  assert.equal(pick('9A',groups[1].id).ready,false)
  assert.equal(pick('9A',groups[2].id).ready,true)
  groups[2].free=0
  assert.equal(pick('9A').ready,false)
})

test('admin-created groups use the parent subject, eligibility and pricing',()=>{
  const arab = clubs.filter(c=>c.id.startsWith('school-arab'))
  const added = {...arab[0], id:'club-generated', subjectKey:'school-arab',
    groupNumber:3, grades:[8,10], free:18, baseTitle:{ru:'Арабский язык',ky:'Араб тили'},
    title:{ru:'Арабский язык · 8, 10 классы · Группа 3',ky:'Араб тили · 8, 10-класстар · 3-топ'}}
  const all = [...clubs,added]
  const cards = school.catalog(all)
  assert.equal(cards.length,8)
  assert.equal(cards.find(c=>c.id===arab[0].id).free,68)
  assert.equal(school.price(added,'ru'),school.price(arab[0],'ru'))
  assert.equal(school.members(added,all).length,3)
  function pick(grade,choice) {
    const values=[grade,choice]
    return school.useGroups({useState:()=>[values.shift()]},added,{state:{clubs:all},lang:'ru'})
  }
  assert.equal(pick('10B',added.id).ready,true)
  assert.equal(pick('9B',added.id).ready,false)
  assert.equal(pick('9B',arab[1].id).ready,true)
})

test('seat previews are read-only until enrollment starts',()=>{
  const groups=clubs.filter(c=>c.id.startsWith('school-arab'))
  const React={useState:value=>[value],createElement:(tag,props,...children)=>({tag,props,children})}
  const picker=school.useGroups(React,groups[0],{state:{clubs:groups},lang:'ru',t:ru=>ru},()=> 'Пн')
  const preview=picker.schedules(false,false,()=>{}).children.slice(-2)
  assert.ok(preview.every(row=>row.tag==='div' && !row.props.onClick))
  assert.equal(preview[0].children[1].children[1].children[0],'25 / 25')
  const buttons=picker.schedules(true,false,()=>{}).children.slice(-2)
  assert.ok(buttons.every(row=>row.tag==='button' && typeof row.props.onClick==='function'))
})

test('subject terms replace defaults, including free Arabic and an empty note',()=>{
  const c={id:'school-arab-1',terms:{amount:0,period:'quarter',note:{ru:'',ky:''}}}
  const h=(tag,attrs,...children)=>children
  assert.equal(school.price(c,'ru'),'Бесплатно')
  assert.equal(school.notice(h,ru=>ru,c),null)
  c.terms={amount:1500,period:'month',note:{ru:'Общие условия',ky:''}}
  assert.equal(school.price(c,'ru'),'1 500 сом за месяц')
  assert.equal(school.price(c,'ky'),'Айына 1 500 сом')
  assert.equal(school.notice(h,(ru,ky)=>ky,c)[1],'Общие условия')
  c.terms.note.ky='Жалпы шарттар'
  assert.equal(school.notice(h,(ru,ky)=>ky,c)[1],'Жалпы шарттар')
})

test('different instructors show only their own public contacts in each group',()=>{
  const groups=clubs.filter(c=>c.id.startsWith('school-arab')).map((c,i)=>({
    ...c, teacher:i?'Айгүл':'Тимур',teacherConfigured:true,
    teacherContact:i?{whatsapp:'+996000222222'}:{phone:'+996000111111'}
  }))
  const React={useState:value=>[value],createElement:(tag,props,...children)=>({tag,props,children})}
  const picker=school.useGroups(React,groups[0],{state:{clubs:groups},lang:'ru',t:ru=>ru},()=> 'Пн')
  assert.equal(picker.perGroup,true)
  for(const editing of [false,true]){
    const rows=picker.schedules(editing,false,()=>{}).children.slice(-2)
    assert.match(JSON.stringify(rows[0]),/Тимур.*111111/)
    assert.doesNotMatch(JSON.stringify(rows[0]),/222222/)
    assert.match(JSON.stringify(rows[1]),/Айгүл.*WhatsApp.*222222/)
    assert.doesNotMatch(JSON.stringify(rows[1]),/111111/)
  }
  assert.equal(school.samplePhone(groups[0],ru=>ru),null)
})

test('rooms match across languages and ignore unspecified locations',()=>{
  assert.equal(school.sameRoom({ru:'Каб. № 204'},{ky:'204-кабинет'}),true)
  assert.equal(school.sameRoom({ru:'Спортзал'},{ru:'спортзал'}),true)
  assert.equal(school.sameRoom({ru:'204А'},{ru:'204'}),false)
  const unknown={ru:'Уточняется',ky:'Такталууда'}
  assert.equal(school.sameRoom(unknown,unknown),false)
})

test('shared room respects overrides, archive and adjacent lessons',()=>{
  const a={id:'a',subjectKey:'math',days:6,start:'15:20',end:'16:10',room:{ru:'201'}}
  const b={...a,id:'b',days:2,start:'15:40',room:{ru:'Кабинет 204'},roomOverride:true}
  const shared={room:{ru:'204'}}
  const check=other=>school.roomConflict([a,other],'subject',a,shared)
  const hit=check(b)
  assert.deepEqual([hit.days,hit.start,hit.end],[2,'15:40','16:10'])
  assert.equal(check({...b,room:{ru:'301'}}),null)
  assert.ok(check({...b,roomOverride:false,room:{ru:'301'}}))
  assert.equal(check({...b,days:8}),null)
  assert.equal(check({...b,start:'16:10',end:'17:00'}),null)
  const archived={...b,archived:true}
  assert.equal(check(archived),null)
  assert.ok(school.roomConflict([{...a,...shared},archived],'restore',archived))
  assert.ok(school.roomConflict([b],'create',{...a,id:null},shared))
  assert.ok(school.roomConflict([a,b],'update',a,shared))
})

test('enrollment grade label and examples follow active groups only',()=>{
  const python={title:{ru:'Python',ky:'Python'},id:'python',subjectKey:'coding',grades:[7],free:25}
  const clubs=[python,{...python,id:'old',grades:[11],archived:true}]
  const hint=lang=>school.useGroups({useState:()=>['']},python,{state:{clubs},lang}).hint
  assert.equal(hint('ru').label,'7-й класс (буква A–Z)')
  assert.equal(hint('ky').label,'7-класс (A–Z)')
  assert.equal(hint('ru').placeholder,'7A')
  clubs.push({...python,id:'next',grades:[9,7]})
  assert.equal(hint('ru').range,'7, 9')
  assert.equal(hint('ru').placeholder,'7A, 9B')
  python.grades=[8]
  assert.equal(hint('ru').range,'7–9')
  assert.equal(school.gradeHint([{}],'ru').range,'7–11')
})

test('teacher changes check all inheriting groups, including groups of one subject',()=>{
 const a={id:'a',subjectKey:'team',days:16,start:'16:10',end:'17:00',teacher:'Иван'}
 const b={...a,id:'b',teacher:'Саша',subjectKey:'b',start:'16:50',end:'17:50'}
 const check=c=>school.teacherConflict([a,c],'subject',a,{teacher:'  САША  '})
 assert.equal(check(b).start,'16:50')
 assert.equal(check({...b,start:'17:00'}),null)
 assert.equal(check({...b,days:32}),null)
 assert.equal(check({...b,archived:true}),null)
 assert.equal(check({...b,subjectKey:'team',teacherOverride:true,teacher:'Иван'}),null)
 assert.ok(check({...b,subjectKey:'team',teacher:'Иван'}))
 assert.equal(school.teacherConflict([a],'update',a,{...a}),null)
 assert.ok(school.teacherConflict([a],'create',{id:null},{...a}))
})

test('conflict overview marks shared resources and ignores adjacent times and archived slots',()=>{
 const a={id:'a',days:48,start:'16:10',end:'17:00',teacher:'Улан',room:{ru:'204'}}
 const b={...a,id:'b',days:32,start:'16:45',end:'17:50',teacher:'УЛАН',room:{ru:'каб. 204'}}
 const [pair]=school.schedulePairs([a,b])
 assert.deepEqual([pair.days,pair.start,pair.end,pair.room,pair.teacher],[32,'16:45','17:00',true,true])
 assert.equal(school.schedulePairs([a,{...b,start:'17:00'}]).length,0)
 assert.equal(school.schedulePairs([a,{...b,archived:true}]).length,0)
})
