(()=>{
'use strict';
const by=id=>document.getElementById(id);
const mode=location.pathname.endsWith('/screen.html')?'screen':location.pathname.endsWith('/phone.html')?'phone':'home';
const place=new URL('./',location.href);
const store='ny27-'+place.pathname;
const enc=new TextEncoder(),dec=new TextDecoder();
let secret='';
function supplied(s){
 let f=s.trim().split('#').pop().split(/[?&\s]/)[0];
 return /^[a-zA-Z0-9_-]{43}$/.test(f)?f:'';
}
if(location.hash)secret=supplied(location.hash);
else {try{secret=supplied(sessionStorage.getItem(store)||'')}catch{}}
function remember(){
 try{sessionStorage.setItem(store,secret)}catch{}
 if(mode!=='home'&&location.hash){try{history.replaceState(null,'',location.pathname)}catch{}}
}
const link=(name='')=>new URL((name?name+'.html':'')+(secret?'#'+secret:''),place).href;
if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js',{scope:'./',updateViaCache:'none'}).catch(()=>{});
function snow(){
 const canvas=by('flurry'),g=canvas?.getContext('2d');
 if(!g)return;
 const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
 let w,h,flakes=[],prev=0;
 function size(){
  w=canvas.width=innerWidth;h=canvas.height=innerHeight;
  flakes=Array.from({length:Math.min(165,Math.ceil(w*h/6700))},()=>({x:Math.random()*w,y:Math.random()*h,z:Math.random(),k:Math.random()*10}));
 }
 function frame(t){
  if(!canvas.isConnected)return;
  if(!prev||t-prev>42){
   const dt=Math.min(.07,(t-prev)/1000);prev=t;g.clearRect(0,0,w,h);
   for(const a of flakes){
    if(!reduce){a.y=(a.y+dt*(6+a.z*18))%h;a.x=(a.x+w+dt*(2+Math.sin(t*.00095+a.k)*7))%w}
    g.beginPath();g.arc(a.x,a.y,.52+a.z*1.52,0,Math.PI*2);g.fillStyle='rgba(228,248,235,'+(.15+.45*a.z)+')';g.fill();
   }
  }
  if(!reduce)requestAnimationFrame(frame)
 }
 size();frame(0);addEventListener('resize',()=>{if(canvas.isConnected){size();if(reduce)frame(0)}})
}
function home(){
 snow();
 let intent=location.search==='?phone'?'phone':'screen';
 const prompt=()=>{
    by('unlock').hidden=false;by('invite').focus();by('unlock').scrollIntoView({block:'nearest'});
 };
 for(const a of document.querySelectorAll('[data-go]')){
   if(secret)a.href=link(a.dataset.go);
   a.addEventListener('click',ev=>{
    intent=a.dataset.go;
    if(!secret){ev.preventDefault();prompt()}else remember()
   })
 }
 by('access').onsubmit=e=>{
   e.preventDefault();secret=supplied(by('invite').value);
   if(!secret){by('alert').textContent='Нужна полная ссылка, включая часть после #.';return}
   remember();location.href=link(intent)
 };
 if(secret)remember();
 else if(location.search==='?phone'||location.search==='?screen')prompt()
}
async function raw(file,timeout=24000){
 const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),timeout);
 try{
  const result=await fetch(file,{signal:ctrl.signal,credentials:'omit',referrerPolicy:'no-referrer'});
  if(!result.ok)throw Error('fetch');
  return new Uint8Array(await result.arrayBuffer())
 }finally{clearTimeout(timer)}
}
function fail(err){
 let note=by('progress');
 if(!note){location.href=link();return}
 note.replaceChildren();
 const msg=document.createElement('p'),back=document.createElement('a'),btn=document.createElement('button');
 const bad=err?.name==='OperationError';
 msg.textContent=bad?'Ссылка не подходит. Открой полную ссылку от ведущего.':'Не удалось открыть игру. Проверь подключение к интернету.';
 if(bad){secret='';try{sessionStorage.removeItem(store)}catch{}}
 back.href=bad?place.href+'?'+mode:link();back.textContent='На главную';
 btn.textContent='Повторить';btn.className='retry';btn.onclick=()=>location.reload();
 note.append(msg);if(!bad)note.append(btn);note.append(back)
}
function addScript(url){
 return new Promise((ok,fail)=>{
   const s=document.createElement('script');s.src=url;s.onload=ok;s.onerror=fail;document.head.append(s)
 })
}
function addStyle(url){
 return new Promise((ok,fail)=>{
   const l=document.createElement('link');l.rel='stylesheet';l.href=url;l.onload=ok;l.onerror=fail;document.head.append(l)
 })
}
async function start(){
 if(mode==='home'){home();return}
 if(!secret){location.replace(place.href+'?'+mode);return}
 const source=Uint8Array.from(atob(secret.replace(/-/g,'+').replace(/_/g,'/')+'='),c=>c.charCodeAt(0));
 const ikm=await crypto.subtle.importKey('raw',source,'HKDF',false,['deriveBits']);
 const derive=async label=>new Uint8Array(await crypto.subtle.deriveBits({name:'HKDF',hash:'SHA-256',salt:enc.encode('ny-party-2027'),info:enc.encode(label)},ikm,256));
 const aes=await crypto.subtle.importKey('raw',await derive('files-v1'),'AES-GCM',false,['decrypt']);
 const cacheName='ny27-media-'+place.pathname;
 async function decode(b,id){
   const params={name:'AES-GCM',iv:b.slice(0,12),additionalData:enc.encode('ny27/'+id)};
   return crypto.subtle.decrypt(params,aes,b.slice(12))
 }
 const read=async name=>dec.decode(await decode(await raw(name+'.bin'),name));
 const [body,game]=await Promise.all([read(mode),mode==='screen'?read('play'):Promise.resolve(null)]);
 const data=JSON.parse(body);
 remember();
 const Party={data,link,connect:(status,show=()=>{})=>window.partyConnect(mode,derive,status,show)};
 window.Party=Party;
 if(mode==='phone'){
   await addStyle('phone.css');
   by('landingStyle').remove();
   await addScript('phone.js');
   return;
 }
 const sourceFiles=data.files,pending=new Map(),urls=new Map(),prepared=new Set();
 const ready=window.caches?caches.open(cacheName).catch(()=>null):Promise.resolve(null);
 const progress=new EventTarget();
 const listeners=()=>progress.dispatchEvent(new Event('ready'));
 const keys=Object.keys(sourceFiles),total=keys.length;
 function load(id){
   if(urls.has(id))return Promise.resolve(urls.get(id));
   if(pending.has(id))return pending.get(id);
   if(!sourceFiles[id])return Promise.reject(Error('missing'));
   const task=(async()=>{
     const [file,mime,expected]=sourceFiles[id];
     const cache=await ready;let buf,plain;
     if(cache){
      try{
       const cached=await cache.match(file);
       if(cached){
        buf=new Uint8Array(await cached.arrayBuffer());
        if(buf.length===expected+28)plain=await decode(buf,id);
        else await cache.delete(file)
       }
      }catch{try{await cache.delete(file)}catch{}}
     }
     if(!plain){
       for(let turn=0;turn<2;turn++){
        try{buf=await raw(file,turn?35000:17000);plain=await decode(buf,id);break}
        catch(e){if(!navigator.onLine||turn>0)throw e;await new Promise(r=>setTimeout(r,350))}
       }
       if(cache&&plain)try{await cache.put(file,new Response(buf,{headers:{'Content-Type':'application/octet-stream'}}))}catch{}
     }
     if(plain.byteLength!==expected)throw Error('incomplete');
     const blobUrl=URL.createObjectURL(new Blob([plain],{type:mime}));
     urls.set(id,blobUrl);prepared.add(id);listeners();
     return blobUrl
   })().finally(()=>pending.delete(id));
   pending.set(id,task);
   return task
 }
 let waiting=false,working=false;
 async function prepare(){
   if(working)return;
   working=true;waiting=false;listeners();
   const queue=keys.filter(k=>!prepared.has(k)).sort((a,b)=>sourceFiles[a][2]-sourceFiles[b][2]);
   async function next(){
     while(queue.length&&navigator.onLine&&!waiting){
       const k=queue.shift();
       try{await load(k)}catch{waiting=true}
     }
   }
   await Promise.all([next(),next(),next()]);
   working=false;listeners()
 }
 Object.assign(Party,{load,ready:k=>urls.get(k),warm:k=>{if(sourceFiles[k]&&!urls.has(k))load(k).catch(()=>{})},
   prepare,progress,info:()=>({ready:prepared.size,total,working,waiting})});
 by('modeStyle').textContent=data.style;
 by('landingStyle').remove();
 document.body.innerHTML=data.layout;
 const code=URL.createObjectURL(new Blob([game],{type:'text/javascript'}));
 await addScript(code);URL.revokeObjectURL(code);
 if(!navigator.connection?.saveData&&!matchMedia('(max-width:680px)').matches){
   setTimeout(prepare,1200);
   addEventListener('online',()=>setTimeout(prepare,800));
 }
}
start().catch(fail)
})();
