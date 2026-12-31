/* One-way card updates. MQTT 3.1.1 over TLS, QoS 0, clean session, no retained messages.
   Only indices, view flags and presence are allowed inside the encrypted packets. */
(() => {
'use strict';
const text=new TextEncoder(),read=new TextDecoder(),bytes=s=>text.encode(s);
function fixed(header,body) {
 let n=body.length,lead=[header];
 do{let x=n%128;n=Math.floor(n/128);lead.push(n?x+128:x)}while(n);
 return new Uint8Array([...lead,...body]);
}
function str(s){const v=bytes(s);return [v.length>>8,v.length&255,...v]}
const rand=n=>Array.from(crypto.getRandomValues(new Uint8Array(n)),v=>v.toString(16).padStart(2,'0')).join('');
function pipe(url,room,connect,receive) {
 let ws=null,up=false,turn=0,retry,closing=false,pending=new Uint8Array(0),lastRx=0,opened=0,checked=0;
 const send=u=>{if(ws&&ws.readyState===1&&ws.bufferedAmount<16384)ws.send(u)};
 function begin(){
  if(closing || !navigator.onLine || ws)return;
  opened=Date.now();lastRx=opened;checked=opened;
  let sock;
  try {sock=new WebSocket(url,'mqtt')}catch{retry=setTimeout(begin,9000);return}
  ws=sock;sock.binaryType='arraybuffer';
  sock.onopen=()=>{if(sock===ws)send(fixed(16,[...str('MQTT'),4,2,0,45,...str('ny'+rand(9))]))};
  sock.onmessage=e=>{
   if(sock!==ws||!(e.data instanceof ArrayBuffer))return;
   if(e.data.byteLength+pending.length>16384){drop();return}
   lastRx=Date.now();
   const a=new Uint8Array(pending.length+e.data.byteLength);a.set(pending);a.set(new Uint8Array(e.data),pending.length);
   pending=a;
   while(pending.length>=2){
    let pos=1,n=0,m=1,d;
    do{
     if(pos>=pending.length)return;
     if(pos>4){drop();return}
     d=pending[pos++];n+=(d&127)*m;m*=128;
    }while(d>127);
    if(n>8192){drop();return}
    if(pos+n>pending.length)return;
    const type=pending[0],pkt=pending.slice(pos,pos+n);pending=pending.slice(pos+n);
    if(type===32){
     if(pkt.length!==2||pkt[1]!==0){drop();return}
     send(fixed(130,[0,1,...str(room),0]));
    }else if(type===144){
     if(pkt.length<3||pkt[0]!==0||pkt[1]!==1||pkt[2]===128){drop();return}
     up=true;turn=0;connect();
    }else if(type===48&&pkt.length>=2){
     const n=pkt[0]*256+pkt[1];
     if(n===room.length&&read.decode(pkt.subarray(2,2+n))===room)receive(pkt.slice(n+2));
    }
   }
  };
  sock.onerror=()=>{if(sock===ws)drop()};
  sock.onclose=()=>{if(sock===ws)drop()};
 }
 function drop(again=true){
  if(ws){const s=ws;ws=null;s.onclose=s.onmessage=s.onopen=s.onerror=null;try{s.close()}catch{}}
  up=false;pending=new Uint8Array(0);clearTimeout(retry);
  if(!closing&&again)retry=setTimeout(begin,Math.min(45000,1600*2**Math.min(5,turn++))+Math.random()*800)
 }
 function poll(){
  const now=Date.now();
  if(!ws)return;
  if((!up&&now-opened>13000)||now-lastRx>42000)return drop();
  if(up&&now-checked>16500){send(new Uint8Array([192,0]));checked=now}
 }
 function wake(){turn=0;if(!ws||Date.now()-lastRx>24000){drop(false);begin()}else poll()}
 function pause(){drop(false)}
 const handle=setInterval(poll,5000);
 begin();
 return {post(a){if(up)send(fixed(48,[...str(room),...a]))},on:()=>up,wake,pause,
   close(){closing=true;clearInterval(handle);if(up)send(Uint8Array.of(224,0));drop(false)}}
}
window.partyConnect=async function(role,derive,connectStatus,show){
 const host=role==='screen',room='n27/'+Array.from((await derive('channel-v1')).slice(0,20),x=>x.toString(16).padStart(2,'0')).join('');
 const secret=await crypto.subtle.importKey('raw',await derive('wire-v1'),'AES-GCM',false,['encrypt','decrypt']);
 const aad=bytes(room),who=rand(7);
 const stamp=()=>Date.now();
 let epoch=stamp(),seq=0,lastPeer=0,report='',view=[0,0,0,0,0],paused=false,closed=false,rank='',clock=0,phoneSays=0,remote='',lastMsg='',lastPost=0;
 const peers=new Map(),pipes=[];
 let local;
 try{local=new BroadcastChannel(room);local.onmessage=e=>open(e.data)}catch{}
 const links=()=>pipes.some(p=>p.on());
 const rankOf=m=>String(m[1]).padStart(14,'0')+m[2];
 function tell(force=false) {
  const ok=lastPeer>0&&stamp()-lastPeer<22500;
  const title=paused?'other':ok?'paired':links()?'waiting':navigator.onLine?'connecting':'offline';
  if(force||title!==report){report=title;connectStatus(title)}
 }
 async function publish(action=host?'s':'p'){
  if(closed||paused)return;
  const id=++seq,t=stamp();
  const packet=bytes(JSON.stringify([action,epoch,who,id,t,...(action==='s'?view:[])]));
  const iv=crypto.getRandomValues(new Uint8Array(12));
  const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:aad},secret,packet);
  if(closed||paused||id<lastPost)return;
  lastPost=id;
  const msg=new Uint8Array(12+cipher.byteLength);
  msg.set(iv);msg.set(new Uint8Array(cipher),12);
  for(const p of pipes)p.post(msg);
  try{local?.postMessage(msg)}catch{}
 }
 async function open(b){
  if(closed||!(b instanceof Uint8Array)||b.length<35||b.length>512)return;
  try{
   const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:b.slice(0,12),additionalData:aad},secret,b.slice(12));
   const m=JSON.parse(read.decode(plain));
   if(!Array.isArray(m)||m.length<5||m[2]===who||!Number.isSafeInteger(m[1])||!Number.isSafeInteger(m[3])||!Number.isSafeInteger(m[4])||typeof m[2]!=='string'||Math.abs(stamp()-m[4])>900000)return;
   if((peers.get(m[2])||0)>=m[3])return;
   if(peers.size>=32)peers.delete(peers.keys().next().value);
   peers.set(m[2],m[3]);
   if(m[0]==='s'&&m.length===10){
     const r=rankOf(m);
     if(host){
       if(!paused&&r>String(epoch).padStart(14,'0')+who){paused=true;clock=m[1];tell(true)}
       return
     }
     if(rank&&r<rank&&stamp()-lastPeer<23000)return;
     if(!m.slice(5).every(n=>Number.isSafeInteger(n)&&n>=0)||m[5]>4||m[6]>3||m[7]>29||m[8]>1||m[9]>1)return;
     const was=report!=='paired'||remote!==m[2];
     remote=m[2];rank=r;lastPeer=stamp();tell();
     const str=JSON.stringify(m.slice(5));
     if(was||lastMsg!==str){lastMsg=str;show(m.slice(5))}
     if(was)publish('p')
   }else if(host&&!paused&&(m[0]==='p'||m[0]==='ask')){
      const answer=report!=='paired'||m[0]==='ask';
      lastPeer=stamp();tell();
      if(answer&&stamp()-phoneSays>120){phoneSays=stamp();publish()}
   }else if(m[0]==='away'&&remote===m[2]){lastPeer=0;tell()}
  }catch{}
 }
 function connected(){tell();publish(host?'s':'ask')}
 for(const endpoint of ['wss://broker.hivemq.com:8884/mqtt','wss://broker.emqx.io:8084/mqtt']){
   pipes.push(pipe(endpoint,room,connected,open));
 }
 const pulse=setInterval(()=>{tell();if(!document.hidden||host)publish()},8000);
 const timer=setInterval(tell,1700);
 function reconnect(){
   for(const p of pipes)p.wake();
   connected()
 }
 addEventListener('online',reconnect);
 addEventListener('offline',()=>{pipes.forEach(p=>p.pause());lastPeer=0;tell(true)});
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)reconnect()});
 addEventListener('pageshow',ev=>{if(ev.persisted)reconnect()});
 addEventListener('pagehide',ev=>{
   if(ev.persisted){pipes.forEach(p=>p.pause());return}
   closed=true;clearInterval(pulse);clearInterval(timer);pipes.forEach(p=>p.close());local?.close()
 });
 tell(true);publish(host?'s':'ask');
 return {update(arr){
   if(!host||paused||arr.length!==5||!arr.every(x=>Number.isSafeInteger(x)))return;
   const next=JSON.stringify(arr);if(lastMsg!==next){view=arr.slice();lastMsg=next;publish()}
 },reconnect,claim(){
   if(!host)return;
   epoch=Math.max(stamp(),clock+1);paused=false;lastMsg='';lastPeer=0;tell(true);reconnect()
 }}
};
})();
