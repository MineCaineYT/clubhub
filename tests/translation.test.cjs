const assert=require('node:assert/strict')
const test=require('node:test')
const vm=require('node:vm')
const fs=require('node:fs')
const script=fs.readFileSync(__dirname+'/../src/translation.js','utf8')
function translator(fetch){
 return vm.runInNewContext(script+'\ncatalogTranslation',{fetch,URLSearchParams,AbortController,setTimeout,clearTimeout})
}
const result=text=>({ok:true,json:async()=>[[[text]]]})

test('save and preview share one request without credentials',async()=>{
 let calls=0
 const api=translator((url,options)=>{
  calls++
  assert.equal(options.credentials,'omit')
  assert.equal(options.referrerPolicy,'no-referrer')
  const params=new URL(url).searchParams
  assert.equal(params.get('tl'),'ky')
  assert.equal(params.get('q'),'Рисование')
  return result('Сүрөт тартуу')
 })
 const translate=()=>api.translate('Рисование',100)
 assert.deepEqual(await Promise.all([translate(),translate()]),['Сүрөт тартуу','Сүрөт тартуу'])
 assert.equal(calls,1)
})

test('room numbers and placeholders stay local',async()=>{
 const api=translator(()=>assert.fail())
 assert.equal(await api.translate('204',100),'204')
 assert.equal(await api.translate('Уточняется',100),'Такталууда')
 assert.equal(await api.translate('',100),'')
})

test('failed requests can retry and oversized translations are rejected',async()=>{
 let first=true
 const api=translator(()=>{
  if(first){first=false;return {ok:false}}
  return result('Сүрөт тартуу')
 })
 await assert.rejects(api.translate('Рисование',100))
 await assert.rejects(api.translate('Рисование',5))
 assert.equal(await api.translate('Рисование',100),'Сүрөт тартуу')
})

test('long text is split into bounded requests in order',async()=>{
 const api=translator(url=>{
  assert.ok(url.length<6000)
  return result(new URL(url).searchParams.get('q'))
 })
 const text='Один два три. '.repeat(110).trim()
 assert.equal(await api.translate(text,1600),text)
})
