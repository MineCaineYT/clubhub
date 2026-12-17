// Only public catalog text is eligible. Never pass form data or a session here.
const catalogTranslation = (() => {
 const pending=new Map()
 async function request(text) {
  const controller=new AbortController()
  const timer=setTimeout(()=>controller.abort(),10000)
  try {
   const query=new URLSearchParams({client:'gtx',sl:'auto',tl:'ky',dt:'t',q:text})
   const response=await fetch('https://translate.googleapis.com/translate_a/single?'+query,{
    signal:controller.signal,credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store'
   })
   if(!response.ok)throw Error('translation')
   const [parts]=await response.json()
   const result=parts.map(part=>part[0]).join('').trim()
   if(!result)throw Error('translation')
   return result
  } finally {clearTimeout(timer)}
 }
 // Bound encoded URL length even for a full 1,600-character description.
 async function translateText(text){
  const parts=[]
  while(text.length>750){
   const prefix=text.slice(0,750)
   let end=Math.max(prefix.lastIndexOf('. '),prefix.lastIndexOf('! '),prefix.lastIndexOf('? '),prefix.lastIndexOf('\n'))+1
   if(end<320)end=prefix.lastIndexOf(' ')
   if(end<1)end=/[\uD800-\uDBFF]$/.test(prefix)?749:750
   parts.push(text.slice(0,end).trim())
   text=text.slice(end).trim()
  }
  if(text)parts.push(text)
  return (await Promise.all(parts.map(request))).join(' ')
 }
 async function translate(source,limit){
  const text=source.trim()
  if(!text||!/[\p{L}]/u.test(text))return text
  if(/^уточняется$/iu.test(text))return 'Такталууда'
  if(/^онлайн$/iu.test(text))return 'Онлайн'
  if(!pending.has(text))pending.set(text,translateText(text).finally(()=>pending.delete(text)))
  const result=await pending.get(text)
  if(result.length>limit)throw Error('translation')
  return result
 }
 function useField(initial,limit,t){
  const React=globalThis.clubhubModules.react
  const [ru,setRu]=React.useState(initial.ru)
  const [ky,setKy]=React.useState(initial.ky||'')
  const [status,show]=React.useState('')
  const version=React.useRef(0)
  function change(value,translated){
   version.current++
   setRu(value);setKy(translated);show('')
  }
  async function fill(){
   if(!ru.trim()||ky.trim())return
   const id=++version.current
   show(t('Переводим…','Которулууда…'))
   try{
    const result=await translate(ru,limit)
    if(id===version.current){setKy(result);show('')}
   }catch{
    if(id===version.current)show(error(t))
   }
  }
  return {ru,ky,status,reset:()=>change('',''),
   source:{value:ru,onBlur:fill,onChange:e=>{
    const value=e.target.value
    change(value,value.trim()===initial.ru?initial.ky||'':'')
   }},
   target:{value:ky,onChange:e=>change(ru,e.target.value)}
  }
 }
 function error(t){
  return t('Не удалось заполнить перевод. Введите кыргызский текст вручную или повторите попытку.',
    'Которуу мүмкүн болгон жок. Кыргызча текстти кол менен жазыңыз же кайра аракет кылыңыз.')
 }
 return {translate,useField,error}
})()
