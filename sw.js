// Sin caché de recuerdos, sesiones, archivos ni respuestas de Supabase.
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
self.addEventListener('push',event=>{
 let p={};try{p=event.data?.json()||{};}catch{}
 event.waitUntil(self.registration.showNotification(p.title||'MEU 521',{
  body:p.body||'Tienes un aviso.',icon:new URL('icons/icon-192.png',self.registration.scope).href,
  badge:new URL('icons/badge.png',self.registration.scope).href,tag:p.tag||'meu521',data:{view:'avisos'}
 }));
});
self.addEventListener('notificationclick',event=>{
 event.notification.close();const url=new URL('./#avisos',self.registration.scope).href;
 event.waitUntil((async()=>{const windows=await self.clients.matchAll({type:'window',includeUncontrolled:true});for(const w of windows){if(w.url.startsWith(self.registration.scope)){await w.focus();w.postMessage({type:'MEU521_OPEN_AVISOS'});return;}}await self.clients.openWindow(url);})());
});
