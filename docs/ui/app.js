'use strict';
const $=q=>document.querySelector(q),el=id=>document.getElementById(id);
const paths={plus:'M12 5v14M5 12h14',more:'M5 12h.2M12 12h.2M19 12h.2',drive:'M5 4h14l3 11v4a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1v-4zM2 14h20M16 17h2',download:'M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4',upload:'M12 16V3m-5 5 5-5 5 5M4 16v4h16v-4',search:'M20 20l-5-5M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0',filter:'M3 7h3m4 0h11M3 17h11m4 0h3M10 7a2 2 0 1 1-4 0 2 2 0 0 1 4 0M18 17a2 2 0 1 1-4 0 2 2 0 0 1 4 0',grid:'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',list:'M4 5h16M4 12h16M4 19h16',trash:'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7',replay:'M4 10a8 8 0 1 1 1 7M4 4v6h6',expand:'M9 4H4v5m11-5h5v5M4 15v5h5m6 0h5v-5',folder:'M3 6q0-2 2-2h5l2 3h7q2 0 2 2v9q0 2-2 2H5q-2 0-2-2z',close:'M6 6l12 12M6 18 18 6',prev:'M14 5l-7 7 7 7',next:'M10 5l7 7-7 7',winter:'M12 2 5 11h3l-5 8h18l-5-8h3zM12 19v3',pudding:'M3 19h18M5 16q-1 0 0-4l2-7h10l2 7q1 4 0 4zM7 8q2 2 5 0t5 0',play:'M6 4v16l13-8z'};
const icon=n=>'<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="'+(n==='more'?3.4:1.75)+'" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[n]+'"/></svg>';
document.querySelectorAll('[data-i]').forEach(x=>x.insertAdjacentHTML('afterbegin',icon(x.dataset.i)));
const esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';'),uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2);
const btn=(n,title,action=n)=>'<button class="icon" data-a="'+action+'" aria-label="'+title+'" title="'+title+'">'+icon(n)+'</button>';
const str=fflate.strFromU8,bytes=s=>Uint8Array.from(atob(s),x=>x.charCodeAt(0));
function b64(a){let s='';for(let i=0;i<a.length;i+=24576)s+=btoa(String.fromCharCode(...a.subarray(i,i+24576)));return s}
const kb=b=>b<1e6?Math.ceil(b/1000)+' КБ':(b/1e6).toFixed(1).replace('.',',')+' МБ';
const plural=(n,a,b,c)=>n+' '+(n%100>=11&&n%100<=14?c:n%10===1?a:n%10>=2&&n%10<=4?b:c);
const count=n=>plural(n,'баннер','баннера','баннеров');
const size=v=>v.w+' × '+v.h;
const modal=el('modal'),selected=new Set();
let db,campaigns=[],items=[],current,visible=[],mode='grid',timer,viewer=null,obs;
function toast(text){el('notice').textContent=text;clearTimeout(timer);timer=setTimeout(()=>el('notice').textContent='',3600)}
const localServer=location.origin==='http://127.0.0.1:8771';
const layoutKey=localServer?'yasno-layout':'html5-maker-layout';
function openDB(){return new Promise((ok,fail)=>{
 const req=indexedDB.open(localServer?'yasno-library-v1':'html5-maker-pages-v1',1);
 req.onupgradeneeded=()=>{for(const t of ['state','archives'])req.result.createObjectStore(t)};
 req.onerror=()=>fail(req.error);req.onsuccess=()=>ok(req.result)
})}
function read(table,key){return new Promise((ok,fail)=>{const q=db.transaction(table).objectStore(table).get(key);q.onsuccess=()=>ok(q.result);q.onerror=()=>fail(q.error)})}
let version=0;
const originalMap=new Map(originals.map(x=>[x[0]+'/'+x[1],x[3]]));
async function archive(a){
 if(!localServer&&a.digest){
  if(!/^[a-f0-9]{64}$/.test(a.digest))throw Error('Неверный адрес ZIP');
  const res=await fetch('shared/'+a.digest+'.zip');
  if(!res.ok)throw Error('Не удалось загрузить ZIP');
  const data=new Uint8Array(await res.arrayBuffer());
  if(data.length!==a.bytes)throw Error('Размер ZIP изменился');
  return data;
 }
 if(!localServer)return a.base?bytes(originalMap.get(a.base)):read('archives',a.id);
 const res=await fetch('/api/archive?id='+encodeURIComponent(a.id),{cache:'no-store'});
 if(!res.ok)throw Error('Не удалось прочитать ZIP с диска');
 const data=new Uint8Array(await res.arrayBuffer());
 if(data.length!==a.bytes)throw Error('Размер ZIP изменился');
 return data
}
async function save(add=[],remove=[]){
 if(!localServer)throw Error('Доступен только просмотр');
 const files=Object.create(null);
 for(const a of add)files[a.item.id]=b64(a.data);
 const res=await fetch('/api/library',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({version,items,campaigns,current,mode,files})});
 if(res.status===409)throw Error('Библиотека изменилась в другой вкладке. Обновите страницу.');
 if(!res.ok)throw Error('Изменения не записаны. Проверьте доступ к папке «Кампании» и место на диске.');
 version=(await res.json()).version;syncStatus()
}
let masters=false;
const isMaster=a=>a.c==='winter'&&!!a.base?.startsWith('winter/');
const group=()=>items.filter(a=>a.c===current&&isMaster(a)===masters);
const campaign=()=>campaigns.find(c=>c.id===current);
el('editions').onclick=e=>{
 const section=e.target.closest('button')?.dataset.section;
 if(!section||masters===(section==='masters'))return;
 masters=section==='masters';go(current);
};
let budget=0;
function unpack(buf){
 let total=0;
 return fflate.unzipSync(buf,{filter:f=>{
 if(f.name.includes('__MACOSX/')||f.name.endsWith('/')||/\.(fla|psd|ai)$/i.test(f.name))return false;
 total+=f.originalSize;
 if(total>90000000||f.originalSize>40000000)throw Error('Слишком много данных в ZIP');
 return true;
 }})
}
function parse(name,data,c,title,base){
 const pack=unpack(data),html=Object.keys(pack).filter(k=>/\.html?$/i.test(k));
 if(html.length!==1)throw Error('Нужен один HTML-файл в баннере');
 const source=str(pack[html[0]]),tag=(source.match(/<meta\b[^>]*ad\.size[^>]*>/i)||[])[0]||'';
 const w=Number((tag.match(/width\s*=\s*(\d+)/i)||[])[1]),h=Number((tag.match(/height\s*=\s*(\d+)/i)||[])[1]);
 if(!w||!h||w>8192||h>8192)throw Error('Проверьте размер в ad.size');
 const issues=[];
 if(data.length>512000)issues.push('ZIP больше 512 КБ');
 if(pack[html[0]].length>=150000)issues.push('HTML от 150 КБ');
 if(Object.keys(pack).length>20)issues.push('Больше 20 файлов');
 if(!Object.keys(pack).some(k=>/\.(html?|js)$/i.test(k)&&/yandexHTML5BannerApi\s*\.\s*getClickURLNum\s*\(\s*1\s*\)/.test(str(pack[k]))))issues.push('Не найден вызов API клика Яндекса');
 return {id:base||uid(),c,name,title:title||name.replace(/\.zip$/i,'').replace(/[-_ ]?\d+[xх×]\d+/i,'').replace(/[_-]/g,' ').trim()||'Баннер',w,h,bytes:data.length,base,issues,frames:source.includes('var atlas = new Image()')&&source.includes('draw(2500)')}
}
function defaults(){
 campaigns=[{name:'Новогодняя кампания',id:'winter'},{name:'Пудинг',id:'pudding'}];
 items=originals.map(([c,n,t,s])=>parse(n,bytes(s),c,t,c+'/'+n));current='winter';
}
let publishing=false,statusTimer,revision,personal;
async function syncStatus(retry=false){
 clearTimeout(statusTimer);
 const label=el('sync'),button=el('retry');
 try{
  const res=await fetch(retry?'/api/publish':'/api/status',retry?{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'}:{cache:'no-store'});
  if(!res.ok)throw Error();
  const state=await res.json();
  publishing=state!=='disabled';
  label.hidden=!publishing;
  button.hidden=!['failed','pending'].includes(state);
  el('syncText').textContent=({sending:'Публикуем на GitHub…',sent:'Отправлено на GitHub',failed:'Сохранено на Mac. Не удалось опубликовать.',pending:'Ожидает публикации'})[state]||'';
  if(state==='sending')statusTimer=setTimeout(()=>syncStatus(),2000);
 }catch{
  label.hidden=button.hidden=false;
  el('syncText').textContent='Нет связи с локальным сервером';
 }
}
el('copySite').onclick=async()=>{
 const url=el('publicSite').href;
 try{
  await navigator.clipboard.writeText(url);
 }catch{
  const field=document.createElement('textarea');
  field.value=url;
  field.style.cssText='position:fixed;left:-9999px;top:0';
  document.body.append(field);
  field.select();
  let copied=false;
  try{copied=document.execCommand('copy')}catch{}
  field.remove();
  el('copySite').focus({preventScroll:true});
  if(!copied){toast('Не удалось скопировать ссылку');return}
 }
 toast('Ссылка скопирована');
};
el('retry').onclick=()=>syncStatus(true);
window.addEventListener('online',()=>{if(localServer&&publishing)syncStatus(true)});
async function shared(){
 const res=await fetch('shared.json?t='+Date.now(),{cache:'no-store'});
 if(!res.ok)throw Error('Не удалось получить общую библиотеку');
 const data=await res.json();
 if(!data.campaigns.length||!Array.isArray(data.items))throw Error('Пустой каталог');
 if(data.version===revision)return null;
 // Keep pre-existing browser-only imports accessible without publishing them.
 for(const c of personal?.campaigns||[]){
  const local=personal.items.filter(a=>a.c===c.id&&!a.base);
  if(!local.length)continue;
  const id='private-'+c.id;
  data.campaigns.push({id,name:c.name+' (в браузере)'});
  data.items.push(...local.map(a=>({...a,c:id})));
 }
 data.current=data.campaigns[0].id;
 data.mode='grid';
 revision=data.version;
 return data;
}
async function refreshShared(){
 if(document.hidden||modal.open||selected.size)return;
 try{
  const data=await shared();
  if(!data)return;
  if(modal.open||selected.size){revision=undefined;return}
  campaigns=data.campaigns;items=data.items;
  go(campaigns.some(c=>c.id===current)?current:data.current,false);
  toast('Библиотека обновлена');
 }catch{toast('Не удалось обновить библиотеку')}
}
async function boot(){
 if(location.protocol==='file:'){location.replace('http://127.0.0.1:8771/');return}
 const error=el('diskError');
 document.body.inert=true;
 try{
  let stored;
  if(localServer){
   const res=await fetch('/api/library',{cache:'no-store'});
   if(!res.ok)throw Error('Сервер недоступен');
   stored=await res.json();await syncStatus();
  }else{
   for(const id of ['manage','new','delete'])el(id).hidden=true;
   try{db=await openDB();personal=await read('state','library')}catch{}
   stored=await shared();
   setInterval(refreshShared,60000);
   document.addEventListener('visibilitychange',refreshShared);
  }
  if(stored){
   ({version,campaigns,items,current,mode}=stored);
   try{
    const pref=JSON.parse(localStorage.getItem(layoutKey));
    if(pref&&campaigns.some(c=>c.id===pref.current))current=pref.current;
    if(pref&&['grid','list'].includes(pref.mode))mode=pref.mode
   }catch{}
  }else if(!localServer){defaults()}else{
   db=await openDB();
   const old=await read('state','library');
   if(old)({campaigns,items,current,mode}=old);else defaults();
   const add=[];
   for(const item of items){
    const data=item.base?bytes(originalMap.get(item.base)):await read('archives',item.id);
    if(!data||data.length!==item.bytes)throw Error('Не найден архив '+item.name);
    add.push({item,data})
   }
   await save(add);
   db.close();db=null
  }
  go(current,false);
 }catch(e){
  error.hidden=false;error.textContent=!localServer?'Не удалось загрузить кампании. Обновите страницу.':'Не удалось открыть библиотеку. Запустите «Запустить.command» из HTML5 maker и обновите страницу. '+e.message;
  $('main').hidden=true;$('aside').hidden=true;
 }finally{document.body.inert=false}
}
function safeSave(){try{localStorage.setItem(layoutKey,JSON.stringify({current,mode}))}catch{}}
function go(id,saveIt=true){
 current=id;selected.clear();el('query').value='';el('orientation').value='';el('character').value='';el('characterField').hidden=id!=='winter';el('filterbar').hidden=true;
 const hasMasters=id==='winter'&&items.some(isMaster);
 const hasSizes=items.some(a=>a.c===id&&!isMaster(a));
 masters=hasMasters&&(masters||!hasSizes);
 el('editions').hidden=!hasMasters;
 for(const b of el('editions').children)b.setAttribute('aria-pressed',String((b.dataset.section==='masters')===masters));
 const set=group(),dims=[...new Set(set.map(size))].sort((a,b)=>parseInt(a)-parseInt(b));
 const campaignButton=c=>'<button data-c="'+c.id+'" class="'+(c.id===id?'current':'')+'">'+icon(['winter','pudding'].includes(c.id)?c.id:'folder')+'<span>'+esc(c.name)+'</span></button>';
 const archived=campaigns.filter(c=>c.id==='pudding');
 el('activeCampaigns').innerHTML=campaigns.filter(c=>c.id!=='pudding').map(campaignButton).join('');
 el('pastCampaigns').innerHTML=archived.map(campaignButton).join('');
 el('archive').hidden=!archived.length;
 if(id==='pudding')el('archive').open=true;
 $('h1').textContent=campaign().name;
 el('hero').className=id==='winter'?'':id==='pudding'?'pudding':'custom';
 el('art').innerHTML=id==='winter'?'':id==='pudding'?'<span></span>':icon('folder');
 el('summary').textContent=[count(set.length),plural(dims.length,'размер','размера','размеров'),kb(set.reduce((v,a)=>v+a.bytes,0))].join('　·　');
 el('dimensions').innerHTML='<option value="">Все размеры</option>'+dims.map(d=>'<option>'+d+'</option>').join('');
 if(saveIt)safeSave();render();
}
const framesAvailable=a=>a.frames||a.base?.startsWith('pudding/');
const cardFrames=new Map();
function frameOptions(frame){
 return [0,1,2].map(n=>'<button data-frame="'+n+'" aria-pressed="'+(frame===n)+'">'+(n?'Кадр '+n:icon('play')+'Анимация')+'</button>').join('');
}
function frameButtons(a){
 if(!framesAvailable(a))return '';
 return '<div class="framebar" role="group" aria-label="Режим просмотра">'+frameOptions(cardFrames.get(a.id)??1)+'</div>';
}
const allFrames=el('allFrames');
allFrames.innerHTML=frameOptions(1);
function syncAllFrames(){
 const supported=visible.filter(framesAvailable);
 const modes=new Set(supported.map(a=>cardFrames.get(a.id)??1));
 allFrames.hidden=!visible.length;
 for(const b of allFrames.children){
  const n=Number(b.dataset.frame);
  b.disabled=n!==0&&!supported.length;
  b.setAttribute('aria-pressed',String(modes.size===1&&modes.has(n)));
 }
}
function setFrame(node,n){
 const a=lookup(node),p=node.querySelector('.poster');
 cardFrames.set(a.id,n);
 node.querySelectorAll('[data-frame]').forEach(b=>b.setAttribute('aria-pressed',String(+b.dataset.frame===n)));
 if(p.dataset.near)mount(p,a,n)
}
function render(){
 closePicker();syncPickers();el("filters").setAttribute("aria-expanded",String(!el("filterbar").hidden));
 let q=el('query').value.toLowerCase().replace(/\s/g,'').replace(/[×х]/g,'x'),orient=el('orientation').value,dim=el('dimensions').value,character=el('character').value;
 visible=group().filter(a=>(!character||a.title===character)&&(!orient||orient===(a.w>a.h?'h':a.w===a.h?'s':'v'))&&(!dim||size(a)===dim)&&(a.title+' '+a.name+' '+size(a)).toLowerCase().replace(/\s/g,'').replace(/[×х]/g,'x').includes(q));
 el('filters').classList.toggle('on',!!(dim||orient||character||!el('filterbar').hidden));
 for(const k of ['grid','list'])el(k).classList.toggle('on',mode===k);
 const cards=el('cards');cards.className=mode;obs?.disconnect();
 cards.innerHTML=visible.map(a=>'<article data-tall="'+(a.h>a.w?1:0)+'" data-id="'+a.id+'"><div class="poster" role="button" tabindex="0" aria-label="Открыть '+esc(a.title)+' '+size(a)+'"></div>'+frameButtons(a)+'<div class="bottom"><input type="checkbox" aria-label="Выбрать '+esc(a.title)+' '+size(a)+'"><div class="info"><span class="name" title="'+esc(a.title)+'">'+esc(a.title)+(isMaster(a)?'<span class="master-label">Мастер-крео</span>':'')+'</span><span class="meta">'+size(a)+' <b>·</b> '+kb(a.bytes)+(a.issues.length?' <span class="error" title="'+esc(a.issues.join(', '))+'">⚠</span>':'')+'</span></div><div class="row">'+(framesAvailable(a)?'':btn('replay','Повторить'))+btn('expand','Открыть')+btn('download','Скачать ZIP')+'</div></div></article>').join('');
 obs=new IntersectionObserver(entries=>{
  for(const {target:p,isIntersecting} of entries){
   if(!p.isConnected)continue;
   if(isIntersecting){
    p.dataset.near='1';
    const a=lookup(p);
    if(!p.dataset.token)mount(p,a,cardFrames.get(a.id)??(framesAvailable(a)?1:0));
   }else if(p.dataset.near){
    delete p.dataset.near;
    delete p.dataset.token;
    p.onpointerleave?.();
    ro.unobserve(p);
    p.replaceChildren();
   }
  }
 },{rootMargin:'650px 0px'});
 cards.querySelectorAll('.poster').forEach(p=>{
  obs.observe(p);
  let hover;
  p.onpointerenter=e=>{
   if(e.pointerType==='touch'||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
   const a=lookup(p);
   if(!a||cardFrames.get(a.id)===0||hover)return;
   if(!p.dataset.token)mount(p,a,cardFrames.get(a.id)??(framesAvailable(a)?1:0));
   hover=document.createElement('div');
   hover.className='hover-preview';
   hover.setAttribute('aria-hidden','true');
   p.append(hover);
   mount(hover,a,0);
  };
  p.onpointerleave=()=>{
   if(!hover)return;
   ro.unobserve(hover);hover.remove();hover=null;
  };
 });
 el('empty').hidden=!!visible.length;el('empty').innerHTML=group().length?'Ничего не найдено. <button id="emptyReset">Сбросить фильтры</button>':!localServer?'Здесь пока нет баннеров.':'Здесь пока нет баннеров. <button id="emptyAdd">Добавить ZIP</button>';
 update();
}
function lookup(node){return items.find(a=>a.id===node.closest('article').dataset.id)}
function update(){
 document.querySelectorAll('article').forEach(node=>{const on=selected.has(node.dataset.id);node.classList.toggle('selected',on);node.querySelector('input').checked=on});
 const n=selected.size,m=visible.filter(a=>selected.has(a.id)).length;
 el('all').checked=m>0&&m===visible.length;el('all').indeterminate=m>0&&m<visible.length;el('all').disabled=!visible.length;
 el('selectlabel').textContent=n?'Выбрано '+n:'Выбрать все';
 el('clear').hidden=!n;el('delete').hidden=!localServer||!n;
 el('found').textContent=visible.length===group().length?'':'Найдено '+visible.length;
 el('download').disabled=!group().length;el('download').innerHTML=icon('download')+(n?'Скачать ('+n+')':'Скачать ZIP');
 syncAllFrames();
}
const uri=(name,a)=>'data:'+({js:'text/javascript',css:'text/css',jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',svg:'image/svg+xml',webp:'image/webp',gif:'image/gif',woff:'font/woff',woff2:'font/woff2',json:'application/json'}[name.split('.').pop().toLowerCase()]||'application/octet-stream')+';base64,'+b64(a);
function preview(data,a,frame){
 const pack=unpack(data),names=Object.keys(pack),html=names.find(n=>/\.html?$/i.test(n));
 let code=str(pack[html]);
 const deps=new Map();
 for(const n of names)if(!/\.(html?|js|css)$/i.test(n))deps.set(n,uri(n,pack[n]));
 function rewrite(s,from){
  const base='https://preview.invalid/';
  return s.replace(/(["'(])([^"'()\n]{1,400}\.(?:js|css|jpg|jpeg|png|gif|webp|svg|woff2?|json)(?:\?[^"'()\n]*)?)(?=["')])/gi,(full,p,ref)=>{
   if(/createjs(\.min)?\.js/i.test(ref))return p+'data:text/javascript;base64,'+createLib;
   let key;try{key=decodeURIComponent(new URL(ref,new URL(from,base)).pathname.slice(1))}catch{return full}
   return p+(deps.get(key)||deps.get(ref.replace(/^\.\//,''))||ref)
  })
 }
 for(const n of names)if(/\.(css|js)$/i.test(n))deps.set(n,uri(n,fflate.strToU8(rewrite(str(pack[n]).replace(/\{src:\s*(?=["\x27][^"\x27]+\.(?:jpg|jpeg|png)["\x27])/gi,'{type:"image",src:'),/\.js$/i.test(n)?html:n))));
 code=rewrite(code,html);
 if(frame&&a.frames)code=code.replace('atlas.onload = start;', 'atlas.onload=function(){draw('+(frame===2?7500:2500)+')};');
 if(frame&&a.base?.startsWith('pudding/')){
  code=code.replace(/createjs\.Ticker\.addEventListener\(["']tick["'],\s*stage\);/,'exportRoot.gotoAndStop('+(frame===2?159:68)+');stage.update();');
 }
 const csp="default-src 'none'; script-src 'unsafe-inline' data:; style-src 'unsafe-inline' data:; img-src data: blob:; font-src data:; media-src data:; connect-src data:; base-uri 'none'; form-action 'none'";
 return '<!doctype html><meta http-equiv="Content-Security-Policy" content="'+csp+'"><script>window.yandexHTML5BannerApi={getClickURLNum:function(){return "#"}};<\/script>'+code.replace(/<!doctype html>/i,'');
}
function resize(node){
 let iframe=node.querySelector('iframe');if(!iframe)return;
 let pad=node.classList.contains('viewer')?24:mode==='grid'?17:5;
 const k=Math.min(1,(node.clientWidth-pad*2)/iframe.width,(node.clientHeight-pad*2)/iframe.height);
 iframe.style.transform='translate(-50%,-50%) scale('+Math.max(.01,k)+')'
}
const ro=new ResizeObserver(es=>es.forEach(e=>resize(e.target)));
async function mount(node,a,frame=0){
 if(!a)return;
 const token=node.dataset.token=uid();
 try{
 const data=await archive(a);
 if(!node.isConnected||node.dataset.token!==token)return;
 const f=document.createElement('iframe');
 f.setAttribute('sandbox','allow-scripts');f.setAttribute('tabindex','-1');f.title=a.title;f.width=a.w;f.height=a.h;
 f.srcdoc=preview(data,a,frame);
 if(node.classList.contains('hover-preview')){
  f.onload=()=>requestAnimationFrame(()=>requestAnimationFrame(()=>{
   if(f.isConnected)node.style.opacity='1';
  }));
 }
 const overlay=node.querySelector('.hover-preview');
 if(overlay)node.insertBefore(f,overlay);
 else node.replaceChildren(f);
 resize(node);ro.observe(node)
 }catch(e){if(!node.isConnected||node.dataset.token!==token)return;node.textContent='Не удалось открыть ZIP';console.error(e)}
}
function download(data,name){
 const link=document.createElement('a');link.href=URL.createObjectURL(new Blob([data],{type:'application/zip'}));link.download=name;document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(link.href),60000)
}
async function downloadSet(){
 const files=group().filter(a=>!selected.size||selected.has(a.id));
 if(!files.length)return;
 if(files.length===1)return download(await archive(files[0]),files[0].name);
 const zip=Object.create(null);
 for(const a of files){
 let name=a.name.replace(/[^A-Za-z0-9._~-]/g,'_'),i=2;
 if(!/[a-z0-9]/i.test(name.slice(0,-4)))name='banner-'+a.w+'x'+a.h+'.zip';
 const stem=name.slice(0,-4);
 while(zip[name])name=stem+'-'+(i++)+'.zip';
 zip[name]=await archive(a);
 }
 download(fflate.zipSync(zip,{level:0}),(campaign().name+(current==='winter'?(masters?' — Мастер-крео':' — Ресайзы'):'')).replace(/[\\/:*?"<>|]/g,'-')+'.zip')
}
function show(title,body,big=false){
 modal.className=big?'big':'';modal.innerHTML='<div class="dialoghead"><h2>'+esc(title)+'</h2>'+btn('close','Закрыть')+'</div>'+body;
 if(!modal.open)modal.showModal()
}
modal.onclose=()=>{viewer=null;modal.replaceChildren()};
function view(a){
 viewer=a;
 show(a.title+(isMaster(a)?' · Мастер-крео':'')+' · '+size(a),'<div class="viewer"></div><div class="note">'+esc(a.name)+' · '+kb(a.bytes)+(a.issues.length?' · '+esc(a.issues.join(' · ')):'')+'</div><div class="confirm"><div class="row">'+btn('prev','Предыдущий')+'<button data-a="again">'+icon('replay')+'Повторить</button>'+(framesAvailable(a)?'<button data-a="one">Кадр 1</button><button data-a="two">Кадр 2</button>':'')+btn('next','Следующий')+'</div><button class="primary" data-a="download">'+icon('download')+'Скачать ZIP</button></div>',true);
 showViewerFrame(cardFrames.get(a.id)??(framesAvailable(a)?1:0));
}
function showViewerFrame(frame){
 ['again','one','two'].forEach((action,index)=>{
  const button=modal.querySelector('[data-a="'+action+'"]');
  if(!button)return;
  button.classList.toggle('on',index===frame);
  button.setAttribute('aria-pressed',String(index===frame));
 });
 mount($('.viewer'),viewer,frame);
}
function advance(d){view(visible[(visible.indexOf(viewer)+d+visible.length)%visible.length])}
modal.onkeydown=e=>{if(viewer&&['ArrowLeft','ArrowRight'].includes(e.key))advance(e.key==='ArrowRight'?1:-1)};
modal.onclick=async e=>{
 const b=e.target.closest('button');if(!b)return;
 const action=b.dataset.a;
 if(action==='close')modal.close();
 if(action==='prev'||action==='next')advance(action==='next'?1:-1);
 if(['one','two','again'].includes(action)){
 showViewerFrame(action==='one'?1:action==='two'?2:0);
 }
 if(action==='download')download(await archive(viewer),viewer.name);
};
el('cards').onclick=async e=>{
 const node=e.target.closest('article');if(!node)return;
 const a=lookup(node),action=e.target.closest('button')?.dataset.a;
 const choice=e.target.closest('[data-frame]');if(choice){setFrame(node,+choice.dataset.frame);syncAllFrames();return}
 if(e.target.matches('input')){if(e.target.checked)selected.add(a.id);else selected.delete(a.id);update()}
 else if(action==='download')download(await archive(a),a.name);
 else if(action==='replay')mount(node.querySelector('.poster'),a);
 else view(a)
};
el('cards').onkeydown=e=>{if(e.key==='Enter'&&e.target.matches('.poster'))view(lookup(e.target))};
el('activeCampaigns').onclick=el('pastCampaigns').onclick=e=>{const b=e.target.closest('button');if(b)go(b.dataset.c)};
el('all').onchange=e=>{visible.forEach(a=>e.target.checked?selected.add(a.id):selected.delete(a.id));update()};
el('clear').onclick=()=>{selected.clear();update()};
allFrames.onclick=e=>{
 const b=e.target.closest('button[data-frame]');
 if(!b||b.disabled)return;
 const n=Number(b.dataset.frame);
 for(const a of visible)if(n===0||framesAvailable(a))cardFrames.set(a.id,n);
 for(const node of document.querySelectorAll('#cards article')){
  if(n===0||framesAvailable(lookup(node)))setFrame(node,n);
 }
 syncAllFrames();
};
el('filters').onclick=()=>{el('filterbar').hidden=!el('filterbar').hidden;el('filters').setAttribute('aria-expanded',String(!el('filterbar').hidden));el('filters').classList.toggle('on',!el('filterbar').hidden||!!(el('character').value||el('dimensions').value||el('orientation').value))};
function updateResults(){
 const controls=$('.gallery-controls');
 const pinned=controls.getBoundingClientRect().top<=0;
 render();
 if(pinned){
  const first=el('cards').hidden?el('empty'):el('cards');
  window.scrollBy(0,first.getBoundingClientRect().top-controls.getBoundingClientRect().bottom);
 }
}
el('query').oninput=updateResults;
for(const k of ['character','dimensions','orientation'])el(k).onchange=el('query').oninput;
for(const k of ['grid','list'])el(k).onclick=()=>{mode=k;render();safeSave()};
el('reset').onclick=()=>{for(const k of ['character','dimensions','orientation','query'])el(k).value='';updateResults()};
el('empty').onclick=e=>{if(e.target.id==='emptyReset')el('reset').click();if(e.target.id==='emptyAdd')upload(false)};
el('download').onclick=()=>downloadSet().catch(()=>toast('Не удалось собрать архив'));
function inspect(data,name,c,out,errors,depth=0){
 if(depth>3)throw Error('Слишком много уровней вложенности');
 if(++budget>240)throw Error('Добавляйте не более 200 ZIP за один раз');
 const p=unpack(data),nested=Object.keys(p).filter(n=>/\.zip$/i.test(n));
 if(nested.length){
 for(const k of nested)try{inspect(p[k],k.split('/').pop(),c,out,errors,depth+1)}catch(e){errors.push(k+' — '+e.message)}
 }else out.push({data,item:parse(name,data,c)})
}
async function commit(add,remove,changes,id){
 if(modal.inert)return;modal.inert=true;const old={items,campaigns,current};
 try{
 items=items.filter(a=>!remove.includes(a)).concat(add.map(x=>x.item));campaigns=changes;current=id;
 await save(add,remove);safeSave();

 if(add.length)masters=false;
 modal.close();go(id,false)
 }catch(e){({items,campaigns,current}=old);const message=localServer&&e instanceof TypeError?'Не удалось подключиться к серверу. Проверьте «Запустить.command».':e.message;const target=modal.querySelector('.error');if(target)target.textContent=message;else toast(message)}finally{modal.inert=false}
}
function upload(create,initial){
 if(!localServer)return;
 const id=create?uid():current;
 let files=[],busy=false;
 show(create?'Новая кампания':'Добавить баннеры','<form>'+(create?'<label>Название кампании<input id="cname" placeholder="Например, Зимние каникулы" required maxlength="80"></label>':'')+'<label class="drop">'+icon('upload')+'<b>Выберите ZIP-файлы</b><br>или перетащите их сюда<input id="files" type="file" accept=".zip" multiple hidden></label><p class="note" id="fileinfo">Можно добавить несколько HTML5-баннеров или общий ZIP с архивами внутри. Размер читается из ad.size.</p><p class="note">'+(publishing?'Кампания и ZIP автоматически попадут в открытый репозиторий GitHub и станут доступны всем по ссылке. Обновление сайта займёт несколько минут.':'ZIP автоматически сохранятся в HTML5 maker → Кампании.')+'</p><div class="error"></div><div class="confirm"><button type="button" data-a="close">Отмена</button><button id="submit" class="primary">'+(create?'Создать':'Добавить')+'</button></div></form>');
 const drop=$('.drop'),error=modal.querySelector('.error'),submit=el('submit');
 function setFiles(list){
 files=Array.from(list);el('fileinfo').textContent=files.length+' ZIP · '+kb(files.reduce((s,f)=>s+f.size,0));error.textContent='';submit.disabled=!files.length&&!create
 }
 submit.disabled=!create;
 if(initial)setFiles(initial);
 el('files').onchange=e=>setFiles(e.target.files);
 drop.ondragover=e=>{e.preventDefault();drop.classList.add('over')};drop.ondragleave=()=>drop.classList.remove('over');
 drop.ondrop=e=>{e.preventDefault();drop.classList.remove('over');setFiles(e.dataTransfer.files)};
 if(create)el('cname').focus();
 $('form').onsubmit=async e=>{
 e.preventDefault();if(busy)return;busy=true;submit.disabled=true;
 try{
 const name=create?el('cname').value.trim():campaign().name;
 if(!name||create&&campaigns.some(c=>c.name.toLowerCase()===name.toLowerCase()))throw Error('Введите уникальное название кампании');
 const add=[],errors=[];budget=0;
 for(const f of files){
 if(!/\.zip$/i.test(f.name)||f.size>90000000)throw Error('Выберите ZIP до 90 МБ');
 try{inspect(new Uint8Array(await f.arrayBuffer()),f.name,id,add,errors)}catch(err){errors.push(f.name+' — '+err.message)}
 }
 if(!submit.isConnected)return;
 if(errors.length)throw Error(errors.join('\n'));
 if(files.length&&!add.length)throw Error('Не найдены баннеры');
 const unique=[];
 for(const a of add){
 const existing=items.filter(x=>x.c===id&&x.bytes===a.data.length);
 let dupe=false;
 for(const b of existing){const buf=await archive(b);if(buf.every((x,j)=>a.data[j]===x)){dupe=true;break}}
 if(!dupe&&!unique.some(x=>x.data.length===a.data.length&&x.data.every((v,i)=>a.data[i]===v)))unique.push(a)
 }
 if(files.length&&!unique.length)throw Error('Эти баннеры уже добавлены');
 if(!submit.isConnected)return;
 await commit(unique,[],create?[...campaigns,{name,id}]:campaigns,id);
 if(!modal.open)toast(unique.length?'Добавлено: '+unique.length:'Кампания создана')
 }catch(err){error.textContent=err.message}finally{busy=false;submit.disabled=false}
 }
}
el('new').onclick=()=>upload(true);
document.ondragover=e=>e.preventDefault();document.ondrop=e=>{e.preventDefault();if(!modal.open&&e.dataTransfer.files.length)upload(false,e.dataTransfer.files)};
function removeConfirm(whole){
 const remove=whole?items.filter(x=>x.c===current):group().filter(x=>selected.has(x.id));
 show(whole?'Удалить кампанию?':'Удалить выбранные баннеры?','<p>'+esc(campaign().name)+' · '+count(remove.length)+'</p><p class="note">Удаление из библиотеки нельзя отменить. '+(publishing?'Изменения появятся на сайте. Архивы останутся в истории GitHub.':'Скачанные архивы останутся на устройстве.')+'</p><div class="error"></div><div class="confirm"><button data-a="close">Отмена</button><button id="yes" class="danger">Удалить</button></div>');
 el('yes').onclick=()=>{const left=campaigns.filter(c=>!whole||c.id!==current);commit([],remove,left,whole?left[0].id:current)}
}
el('delete').onclick=()=>removeConfirm(false);
el('manage').onclick=()=>{
 show('Настройки кампании','<form><label>Название<input id="edit" value="'+esc(campaign().name)+'" required maxlength="80"></label><div class="error"></div><div class="confirm">'+(campaigns.length>1?'<button type="button" id="remove" class="danger">Удалить кампанию</button>':'')+'<button class="primary">Сохранить</button></div></form>');
 modal.querySelector('label').insertAdjacentHTML('afterend','<button class="source" type="button" id="add">'+icon('plus')+'Добавить баннеры</button>');
 el('add').onclick=()=>upload(false);
 if(current==='winter')modal.querySelector('label').insertAdjacentHTML('afterend','<a class="source" href="ui/winter-sources.zip" download="Yasno_New_Year.zip">'+icon('download')+'Исходники четырёх мастер-крео</a>');
 if(el('remove'))el('remove').onclick=()=>removeConfirm(true);
 $('form').onsubmit=e=>{e.preventDefault();const name=el('edit').value.trim();if(!name||campaigns.some(c=>c.id!==current&&c.name.toLowerCase()===name.toLowerCase()))return modal.querySelector('.error').textContent='Введите уникальное название';commit([],[],campaigns.map(c=>c.id===current?{...c,name}:c),current)}
};
const pickers=[];
function closePicker(){
 for(const {menu,toggle} of pickers){
  menu.hidden=true;
  toggle.setAttribute('aria-expanded','false');
 }
}
function syncPickers(){
 for(const {source,toggle,title} of pickers){
  const text=source.options[source.selectedIndex]?.textContent||'';
  toggle.firstChild.textContent=text;
  toggle.setAttribute('aria-label',title+': '+text);
  toggle.classList.toggle('chosen',!!source.value);
 }
}
for(const source of document.querySelectorAll('#filterbar select')){
 const field=source.parentElement,title=field.firstChild.textContent;
 source.hidden=true;
 const toggle=document.createElement('button'),menu=document.createElement('div');
 toggle.className='pick';toggle.innerHTML='<span></span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>';
 menu.id='choices-'+source.id;menu.className='choices';menu.hidden=true;
 menu.setAttribute('role','listbox');menu.setAttribute('aria-label',title);
 toggle.setAttribute('aria-haspopup','listbox');toggle.setAttribute('aria-controls',menu.id);toggle.setAttribute('aria-expanded','false');
 field.append(toggle,menu);pickers.push({source,toggle,menu,title});
 function open(){
  closePicker();
  menu.replaceChildren();
  for(const opt of source.options){
   const b=document.createElement('button');
   b.setAttribute('role','option');b.setAttribute('aria-selected',String(opt.selected));b.tabIndex=-1;
   b.textContent=opt.textContent;
   if(opt.selected)b.insertAdjacentHTML('beforeend','<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12 4 4L19 6"/></svg>');
   b.onclick=()=>{source.value=opt.value;closePicker();source.dispatchEvent(new Event('change'));toggle.focus({preventScroll:true})};
   menu.append(b);
  }
  toggle.setAttribute('aria-expanded','true');menu.hidden=false;
  menu.children[source.selectedIndex]?.focus({preventScroll:true});
 }
 toggle.onclick=()=>menu.hidden?open():closePicker();
 field.onkeydown=e=>{
  if(e.key==='Escape'){closePicker();toggle.focus();return}
  if(e.key==='Tab'){closePicker();return}
  if(!['ArrowUp','ArrowDown','Home','End'].includes(e.key))return;
  e.preventDefault();
  if(menu.hidden)return open();
  const options=Array.from(menu.children),idx=options.indexOf(document.activeElement);
  options[e.key==='Home'?0:e.key==='End'?options.length-1:(idx+(e.key==='ArrowDown'?1:-1)+options.length)%options.length].focus()
 };
}
document.addEventListener('pointerdown',e=>{if(!e.target.closest('.field'))closePicker()});
el('filters').setAttribute('aria-controls','filterbar');
el('filters').setAttribute('aria-expanded','false');
el('reset').insertAdjacentHTML('afterbegin',icon('replay'));

boot();
