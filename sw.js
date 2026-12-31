const prefix='ny27-ui-'+new URL(self.registration.scope).pathname,cacheId=prefix+'eb8cec4f216d8706';
const files=['./','index.html','phone.html','screen.html','welcome.css','tree.svg','entry.js','sync.js','phone.css','phone.js','phone.bin','screen.bin','play.bin'];
const allowed=new Set(files.map(x=>new URL(x,self.registration.scope).href));
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const shell=await caches.open(cacheId);
 await shell.addAll(files.map(x=>new Request(new URL(x,self.registration.scope),{cache:'reload',credentials:'omit',referrerPolicy:'no-referrer'})));
 await self.skipWaiting()
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 const ids=await caches.keys();
 await Promise.all(ids.filter(k=>k.startsWith(prefix)&&k!==cacheId).map(k=>caches.delete(k)));
 await self.clients.claim()
})()));
self.addEventListener('fetch',event=>{
 if(event.request.method!=='GET')return;
 const url=new URL(event.request.url);url.search='';url.hash='';
 if(!allowed.has(url.href))return;
 event.respondWith((async()=>{
  const shell=await caches.open(cacheId);
  const cached=await shell.match(url.href);
  if(cached)return cached;
  return fetch(event.request)
 })())
});
