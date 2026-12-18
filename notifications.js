// Notification clicks open this installation's application list. No network caching.
self.addEventListener('notificationclick', event=>{
 event.notification.close()
 event.waitUntil((async()=>{
  const url=new URL('?panel=students',self.registration.scope).href
  const tabs=await self.clients.matchAll({type:'window',includeUncontrolled:true})
  const existing=tabs.find(tab=>tab.url===url)
  if(existing)await existing.focus()
  else await self.clients.openWindow(url)
 })())
})
