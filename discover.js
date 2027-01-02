/* Out & About DFW: short home + independent search experience. No APIs, no keys. */
(() => {
'use strict';
const loc=window.DFWLocations;
const q=s=>document.querySelector(s);
const escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=(date,opts)=>new Intl.DateTimeFormat('en-US',{timeZone:'America/Chicago',...opts}).format(new Date(date));
const key=date=>{const p=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Chicago',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date(date));const x=Object.fromEntries(p.map(y=>[y.type,y.value]));return x.year+'-'+x.month+'-'+x.day};
const dateKey=d=>key(d);
const time=e=>e.timeTBD?(e.timeNote || 'Hours: See organizer'):fmt(e.start,{hour:'numeric',minute:'2-digit'});
const pretty=e=>fmt(e.start,{weekday:'short',month:'short',day:'numeric'});
const https=u=>typeof u==='string'&&u.startsWith('https://');
const today=key(new Date());
const startOfDay=day=>new Date(day+'T00:00:00-06:00');
function valid(e){
  const s=new Date(e.start),end=e.end?new Date(e.end):new Date(+s+10800000);
  if(Number.isNaN(+s)||Number.isNaN(+end)||end<new Date()||!https(e.url))return false;
  const first=key(s),last=key(e.end?end:s);
  const seven=new Date(today+'T12:00:00-06:00');seven.setUTCDate(seven.getUTCDate()+6);
  return last>=today&&first<=key(seven);
}
let events=[];
function textFor(e){return [e.title,e.venue,e.area,e._county,e.category,e.description,e.price].join(' ').toLowerCase()}
function details(e){
 return '<a href="/event/'+encodeURIComponent(e.id)+'">Event details →</a>';
}
function luckyCard(e){
 return '<div class="lucky-note" data-dfw-event="'+escape(e.id)+'"><span>✦ YOUR SURPRISE PICK</span><h3>'+escape(e.title)+'</h3><p>'+escape(pretty(e))+' · '+escape(time(e))+' · '+escape(e.venue)+' · '+escape(e.area)+'</p><p>'+escape(e.description)+'</p>'+window.DFWFamily.badge(e)+details(e)+window.DFWShare.button(e)+'</div>';
}
function pick(pool){if(!pool.length)return null;const candidates=pool.filter(e=>e.featured);const arr=candidates.length?candidates:pool;let i=0;try{const n=new Uint32Array(1);crypto.getRandomValues(n);i=n[0]%arr.length}catch{i=Math.floor(Math.random()*arr.length)}return arr[i]}
// Build-time cards remain useful without JS. Reconcile them against the live
// rolling feed and real time when a visitor opens or returns to the home page.
const deadline=e=>!e.endTBD&&Number.isFinite(Date.parse(e.end))&&key(e.start)!==key(e.end)?Date.parse(e.end):Date.parse(e.start);
const series=e=>[e.title,e.venue].map(v=>String(v||'').normalize('NFKC').toLowerCase().replace(/\s+/g,' ').trim()).join('|');
const currentPick=e=>!e.timeTBD&&deadline(e)>Date.now();
function trimExpired(){
 for(const container of ['#home-cards','#family-cards']){
   document.querySelectorAll(container+' [data-pick-deadline]').forEach(el=>{if(Number(el.dataset.pickDeadline)<=Date.now())el.remove()});
 }
}
function renderPick(e,rank,family=false){
 const label=family?'':rank===0?'<span class="weekend-label">THE ONE WE’D PICK</span>':'';
 const tile=family?'':'<div class="weekend-art weekend-art-empty" aria-hidden="true"><svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M24 5v38M5 24h38M11 11l26 26M37 11 11 37" stroke-linecap="round"/><circle cx="24" cy="24" r="14" opacity=".35"/></svg><small>'+escape(e.category||'Local event')+'</small><strong>'+escape(e.area)+'</strong></div>';
 const ongoing=Date.parse(e.start)<Date.now()&&!e.endTBD? 'Ongoing through '+fmt(e.end,{dateStyle:'medium'}):pretty(e)+' · '+time(e);
 return '<article class="home-pick'+(family?'':rank===0?' week-lead':' week-side')+'" data-dfw-event="'+escape(e.id)+'" data-pick-deadline="'+deadline(e)+'">'+tile+'<div'+(family?'':' class="weekend-copy"')+'>'+label+'<span class="home-pick-date">'+escape(ongoing)+'</span><h3><a href="/event/'+encodeURIComponent(e.id)+'">'+escape(e.title)+'</a></h3><p>'+escape(e.venue)+' · '+escape(e.area)+'</p>'+(family?'':'<p class="weekend-price">'+escape(e.price||'Price: See organizer')+'</p><p>'+escape(e.description||'')+'</p>')+window.DFWFamily.badge(e,false,!family)+(family?'':details(e))+window.DFWShare.button(e)+'</div></article>';
}
let fetched=false;
function refreshHome(){
 const list=q('#home-cards'),status=q('#home-status'),family=q('#family-cards');
 if(!list)return;
 trimExpired();
 if(!fetched)return;
 const pool=events.filter(currentPick), live=new Map(pool.map(e=>[e.id,e]));
 const reconcile=(container,ordered,isFamily)=>{
  if(!container)return;
  const cards=Array.from(container.querySelectorAll('.home-pick'));
  for(const card of cards)if(!live.has(card.dataset.dfwEvent)|| (isFamily&&window.DFWFamily.assess(live.get(card.dataset.dfwEvent)).status!=='recommended'))card.remove();
  const remaining=Array.from(container.querySelectorAll('.home-pick'));
  const used=new Set(remaining.map(card=>series(live.get(card.dataset.dfwEvent))));
  if(remaining.length===0)container.replaceChildren();
  else if(container.querySelector('.home-empty'))container.querySelector('.home-empty').remove();
  for(const e of ordered){
   if(container.querySelectorAll('.home-pick').length>=3)break;
   if(used.has(series(e)))continue;
   const n=container.querySelectorAll('.home-pick').length;
   container.insertAdjacentHTML('beforeend',renderPick(e,n,isFamily));used.add(series(e));
  }
  if(!container.querySelector('.home-pick'))container.innerHTML='<p class="home-muted home-empty">No upcoming '+(isFamily?'scored family picks':'shortlist picks')+' right now. <a href="/events.html">Browse all events →</a></p>';
 };
 const order=[...pool.filter(e=>e.featured),...pool.filter(e=>!e.featured)];
 reconcile(list,order,false);
 reconcile(family,pool.map(e=>[e,window.DFWFamily.assess(e)]).filter(([,r])=>r.status==='recommended'&&r.score!==null).sort((a,b)=>b[1].score-a[1].score||Date.parse(a[0].start)-Date.parse(b[0].start)).map(([e])=>e),true);
 const actual=Array.from(list.querySelectorAll('.home-pick'));
 status.textContent=events.filter(valid).length+' upcoming listings · '+actual.length+' handpicked highlights';
 const schema=q('#weekend-itemlist');if(schema)schema.textContent=JSON.stringify({'@context':'https://schema.org','@type':'ItemList',name:'The Weekend Edit',itemListElement:actual.map((card,i)=>({'@type':'ListItem',position:i+1,name:card.querySelector('h3').textContent,url:'https://dfwdaily.midnightmeta.dev/event/'+encodeURIComponent(card.dataset.dfwEvent)}))});
}
function home(){
 const list=q('#home-cards'),lucky=q('#lucky'),box=q('#lucky-result');
 if(!list)return;
 loc.showCities(q('#city-event-links'),events);
 refreshHome();
 if(lucky)lucky.addEventListener('click',()=>{const e=pick(events.filter(valid));box.hidden=false;box.innerHTML=e?luckyCard(e):'<p>No upcoming events to choose from yet.</p>';box.scrollIntoView({behavior:'smooth',block:'nearest'})});
}
if(q('#home-cards')){trimExpired();document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshHome()});setInterval(refreshHome,60000);}
function search(){
 const input=q('#query');if(!input)return;
 const date=q('#search-date'),category=q('#search-category'),county=q('#search-county'),results=q('#search-list'),pagination=q('#search-pagination'),count=q('#result-count');
 const params=new URLSearchParams(location.search);input.value=params.get('q')||'';
 loc.fillCounties(county,events);
 county.value=loc.slug(loc.countyName(params.get('county')))||'all';
 const sync=()=>{const url=new URL(location.href);for(const [k,v] of [['q',input.value.trim()],['county',county.value==='all'?'':county.value]]){if(v)url.searchParams.set(k,v);else url.searchParams.delete(k)}history.replaceState(null,'',url)};
 const days=[];
 const todayLocal=new Date(today+'T12:00:00-06:00');
 for(let i=0;i<7;i++){const d=new Date(todayLocal);d.setUTCDate(d.getUTCDate()+i);days.push([key(d),fmt(d,{weekday:'short',month:'short',day:'numeric'})])}
 days.forEach(([k,label])=>date.insertAdjacentHTML('beforeend','<option value="'+escape(k)+'">'+escape(label)+'</option>'));
 [...new Set(events.map(e=>e.category))].filter(Boolean).sort().forEach(c=>category.insertAdjacentHTML('beforeend','<option value="'+escape(c)+'">'+escape(c)+'</option>'));
 let page=1;const SIZE=12;
 const matches=()=>{const terms=input.value.toLowerCase().trim().split(/\s+/).filter(Boolean);return events.filter(e=>
   (date.value==='all'||(dateKey(e.start)<=date.value&&dateKey(e.end||e.start)>=date.value))&&
   (category.value==='all'||e.category===category.value)&&(county.value==='all'||loc.slug(e._county)===county.value)&&terms.every(t=>textFor(e).includes(t))
 )};
 function draw(){
   const arr=matches(),pages=Math.max(1,Math.ceil(arr.length/SIZE));page=Math.min(page,pages);
   const slice=arr.slice((page-1)*SIZE,page*SIZE);
   count.textContent=arr.length+' matching events';
   q('#result-heading').textContent=input.value.trim()?'Results for “'+input.value.trim()+'”':'Explore this week';
   results.innerHTML=slice.length?slice.map(e=>'<article class="search-hit" data-dfw-event="'+escape(e.id)+'"><div class="search-hit-date">'+escape(pretty(e))+'<small>'+escape(time(e))+'</small></div><div><a class="search-title" href="/event/'+encodeURIComponent(e.id)+'">'+escape(e.title)+'</a><p>'+escape(e.venue)+' · '+escape(e.area)+' · '+escape(e.category)+'</p><p>'+escape(e.description||'')+'</p>'+window.DFWFamily.badge(e)+window.DFWShare.button(e)+'</div><a class="search-arrow" href="/event/'+encodeURIComponent(e.id)+'.html" aria-label="View '+escape(e.title)+'">↗</a></article>').join(''):'<p class="search-empty">No verified events match. Try a different keyword or day.</p>';
   pagination.innerHTML=arr.length>SIZE?'<button type="button" data-step="-1" '+(page===1?'disabled':'')+'>← Previous</button><span>Page '+page+' of '+pages+'</span><button type="button" data-step="1" '+(page===pages?'disabled':'')+'>Next →</button>':'';
 }
 pagination.addEventListener('click',ev=>{const el=ev.target.closest('[data-step]');if(!el)return;page+=Number(el.dataset.step);draw();q('#search-results').scrollIntoView()});
 q('#search-form').addEventListener('submit',ev=>{ev.preventDefault();page=1;sync();draw();q('#search-results').scrollIntoView({behavior:'smooth'})});
 input.addEventListener('input',()=>{page=1;draw()});
 for(const el of [date,category,county])el.addEventListener('change',()=>{page=1;sync();draw()});
 q('#search-reset').addEventListener('click',()=>{input.value='';date.value='all';category.value='all';county.value='all';page=1;sync();draw()});
 q('#search-lucky').addEventListener('click',()=>{const e=pick(matches().length?matches():county.value==='all'?events:[]);if(!e){results.innerHTML='<p class="search-empty">No events found yet.</p>';return;}input.value=e.title;date.value='all';category.value='all';page=1;draw();q('#search-results').scrollIntoView({behavior:'smooth'})});
 draw();
}
fetch('data/events.json',{cache:'no-store'}).then(r=>{if(!r.ok)throw Error('Event data unavailable');return r.json()}).then(async data=>{const geography=await loc.loadLocations();events=data.map(geography.enrich).filter(valid).sort((a,b)=>new Date(a.start)-new Date(b.start));fetched=true;home();search()}).catch(()=>{const s=q('#home-status');if(s){trimExpired();s.textContent='The radar is temporarily unavailable.';}const h=q('#search-list');if(h)h.innerHTML='<p class="search-empty">Could not load event data. Try refreshing.</p>';});
})();