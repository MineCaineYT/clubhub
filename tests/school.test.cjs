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
