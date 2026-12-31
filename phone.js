(()=>{
'use strict';
const {groups,lex,reserve}=Party.data, $=id=>document.getElementById(id);
const e=s=>String(s??'').replace(/[<>"'&]/g,k=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[k]);
const levels=['Лёгкий','Средний','Сложный'],num=i=>String(i%10+1).padStart(2,'0');
const label=(i,j)=>'МВТО'[i]+(1+Math.floor(j/10))+' · '+num(j);
const es=(s,orig)=>s&&s!==orig?'<p lang="es">'+e(s)+'</p>':'';
const pair=(ru,esp)=>'<p>'+e(ru)+'</p>'+es(esp,ru);
const arrow='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>';
let now=[0,0,0,0,0],tab=0,group=0,level=0,manual=-1,view='answer',status='connecting',wire,position=0;
document.body.innerHTML='<header><a id="backStart" aria-label="На главную" href="./"><img src="tree.svg" alt="" width="24" height="28">Новый год <b>2027</b></a><span>Ведущий</span></header>'+
 '<main><div id="net"><span role="status" id="status"></span><button id="retry" hidden>Обновить</button></div>'+
 '<nav id="tabs" aria-label="Панель ведущего"><button data-tab="0" aria-pressed="true">Сейчас <span id="current"></span></button><button data-tab="1" aria-pressed="false">Все карточки</button></nav>'+
 '<div id="content"></div></main><dialog id="player"></dialog>';
$('backStart').href=Party.link();
$("player").addEventListener("close",()=>{if(!$("player").open)$("player").replaceChildren()});
function updateNetwork(s){
 status=s;$('net').dataset.state=s;
 $('status').textContent=({paired:'Компьютер подключён',waiting:'Ждём компьютер',connecting:'Подключение…',offline:'Нет сети'})[s]||'Ждём компьютер';
 $('retry').hidden=s==='paired'||s==='connecting';
 if($('old'))$('old').hidden=s==='paired';
}
$('retry').onclick=()=>wire?.reconnect();
function stale(){return '<p id="old" '+(status==='paired'?'hidden':'')+'>Связь прервалась. Показана последняя карточка.</p>'}
function wordCard(i,n){
 const [word,banned]=groups[i][4][n],d=lex.cards['w'+n];
 return '<div class="big"><h1>'+e(word)+'</h1>'+es(d.a,word)+'</div><div class="ban"><span>Под запретом · Prohibidas</span>'+pair(banned,d.detail.replace(/^Palabras prohibidas\s*[·—:-]\s*/i,''))+'</div>'
}
function face(i,n,revealed=0,hint=0){
 const g=groups[i],type=g[2],[q,a,note]=g[4][n],d=lex.cards[type+n],word=type==='w',track=type==='t',t=Math.floor(n/10);
 const buttons=[[word?'Слово':'Ответ','answer']];
 if(!word&&!track)buttons.push(['Вопрос','q']);
 if(!track)buttons.push(['Подсказка','hint']);
 const names='<div class="eyebrow"><span>'+e(g[0])+' · '+levels[t]+'</span><b>'+label(i,n)+'</b></div>';
 const selector=buttons.length>1?'<nav id="parts" aria-label="Показать">'+buttons.map(([name,id])=>'<button data-part="'+id+'" aria-pressed="'+(view===id)+'">'+name+'</button>').join('')+'</nav>':'';
 let content;
 if(view==='hint')content='<div class="big hint">'+pair(d.hint,d.pista)+'</div>';
 else if(view==='q')content='<div class="big">'+pair(q,d.q)+'</div>';
 else if(word)content=wordCard(i,n)+'<button class="gold" id="give">Показать игроку</button>';
 else content='<div class="big"><h1>'+e(a)+'</h1>'+es(d.a,a)+'</div>'+(note?'<div class="note">'+pair(note,track?'':d.detail)+'</div>':'');
 const bar=tab?'':'<div class="meta"><span>'+(revealed?'Ответ открыт':'Команды отвечают')+'</span><b>'+(hint?'1 балл':'2 балла')+'</b></div>';
 return '<article data-card="'+g[2]+n+'">'+names+selector+'<section aria-live="polite">'+content+'</section>'+bar+'</article>';
}
function live(){
 const [mode,i,n,a,c]=now;
 if(mode===2)return stale()+face(i,n,a,c);
 if(mode===3&&reserve[n]){
   const [q,v,u]=reserve[n],[esp,unit]=lex.ties[n];
   return stale()+'<article><div class="eyebrow"><span>Дополнительный вопрос</span><b>'+num(n)+'</b></div><div class="big">'+pair(v.toLocaleString('ru-RU')+' '+u,v.toLocaleString('es-ES')+' '+unit)+'</div><div class="note">'+pair(q,esp)+'</div></article>'
 }
 const selecting=mode===1;
 return '<div class="empty">'+(selecting?stale()+'<span>'+levels[Math.floor(n/10)]+'</span>':'')+'<h1>'+(selecting?e(groups[i][0]):'Ждём вопрос')+'</h1><p>'+(selecting?'Команда выбирает карточку.':'Выберите карточку на компьютере. Ответ появится здесь автоматически.')+'</p><button id="openList" class="outline">'+(selecting?'Карточки уровня':'Все 120 карточек')+arrow+'</button></div>';
}
function library(){
 if(manual>=0)return '<button id="toList" class="plain">← К списку</button>'+face(group,manual)+
 '<div class="adjacent"><button class="outline" data-step="-1" '+(manual===level*10?'disabled':'')+'>← Назад</button><button class="outline" data-step="1" '+(manual===level*10+9?'disabled':'')+'>Дальше →</button></div>';
 return '<div id="list"><select id="category" aria-label="Выберите тему">'+groups.map((g,i)=>'<option value="'+i+'" '+(i===group?'selected':'')+'>'+e(g[0])+'</option>').join('')+'</select><nav id="levels" aria-label="Уровень">'+levels.map((s,i)=>'<button data-level="'+i+'" aria-pressed="'+(i===level)+'">'+s+'</button>').join('')+'</nav>'+
 '<div class="rows">'+groups[group][4].slice(level*10,level*10+10).map(([q,a],j)=>{
 const n=level*10+j;
 return '<button data-n="'+n+'"><b>'+num(n)+'</b><span>'+e(group===3?q:a)+'</span>'+arrow+'</button>'
 }).join('')+'</div></div>'
}
function draw(){
 for(const b of document.querySelectorAll('[data-tab]'))b.setAttribute('aria-pressed',Number(b.dataset.tab)===tab);
 $('content').innerHTML=tab?library():live();
 if($('category'))$('category').onchange=ev=>{group=Number(ev.target.value);draw()};
}
function reset(){view='answer';draw();scrollTo(0,0)}
function backList(){manual=-1;draw();scrollTo(0,position)}
document.addEventListener('click',ev=>{
 const b=ev.target.closest('button');
 if(!b)return;
 const d=b.dataset;
 if(d.tab!==undefined||b.id==='openList'){
   tab=b.id==='openList'?1:Number(d.tab);
   if(tab&&now[0]===1&&b.id==='openList'){group=now[1];level=Math.floor(now[2]/10)}
   manual=-1;reset()
 }else if(d.part){view=d.part;draw()}
 else if(d.level!==undefined){level=Number(d.level);draw()}
 else if(d.n!==undefined){position=scrollY;manual=Number(d.n);reset()}
 else if(b.id==='toList')backList();
 else if(d.step){manual+=Number(d.step);reset()}
 else if(b.id==='give'){
   const i=tab?group:now[1],n=tab?manual:now[2];
   if(i!==3||n<0)return;
   $('player').innerHTML=wordCard(i,n)+'<button id="closePlayer" class="gold">Готово · Listo</button>';
   $('player').showModal()
 }else if(b.id==='closePlayer')$('player').close()
});
function change(arr){
 const changed=now.slice(0,3).join()!==arr.slice(0,3).join();
 now=arr;
 $('current').textContent=arr[0]===2?label(arr[1],arr[2]):'';
 if(tab)return;
 if(changed){
  if($('player').open)$('player').close();
  reset()
 }else draw()
}
draw();
Party.connect(updateNetwork,change).then(x=>wire=x).catch(()=>updateNetwork('offline'));
})();
