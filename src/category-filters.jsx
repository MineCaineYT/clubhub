function CategoryIcon({id,size}){
 const Icon=id==='all'?ho:td[id]
 if(Icon)return <Icon size={size}/>
 return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={(Sc[id]||Sc.other).path}/></svg>
}
function nd({cat,lang}){
 const item=Sc[cat]||Sc.other
 return <span className={'badge '+item.id+' category-'+item.index}><CategoryIcon id={item.id} size={14}/>{item[lang]}</span>
}
function CategoryFilters({clubs,value,select,lang,t}){
 const active=new Set(clubs.map(c=>c.category))
 const ids=['all',...Object.keys(Sc).filter(id=>active.has(id)||id===value)]
 const label=id=>id==='all'?t('Все кружки','Бардык ийримдер'):Sc[id][lang]
 if(ids.length>6)return <select className="category-filter" aria-label={t('Категория','Багыт')} value={value} onChange={e=>select(e.target.value)}>
  {ids.map(id=><option key={id} value={id}>{label(id)}</option>)}
 </select>
 return <div className="chips">{ids.map(id=><button key={id} aria-pressed={value===id} onClick={()=>select(id)}><CategoryIcon id={id} size={15}/>{label(id)}</button>)}</div>
}
