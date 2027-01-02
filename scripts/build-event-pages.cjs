/* Build-time static event pages and sitemap. No API credentials or network calls. */
const fs = require('node:fs');
const path = require('node:path');
const family = require('../family-picks.js');
const { source } = require('../saved-plans.js');
const share = require('../event-share.js');
const root = path.resolve(__dirname, '..');
const base = share.base;
const zone = 'America/Chicago';
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const dayKey = date => {
 const p = new Intl.DateTimeFormat('en-US',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(date);
 const get = k => p.find(x=>x.type===k).value;
 return get('year')+'-'+get('month')+'-'+get('day');
};
const clock = process.env.DFW_BUILD_NOW ? new Date(process.env.DFW_BUILD_NOW) : new Date();
const today = dayKey(clock);
const after = n => {const [y,m,d]=today.split('-').map(Number);return new Date(Date.UTC(y,m-1,d+n,18));};
const last = dayKey(after(6));
const events = JSON.parse(fs.readFileSync(path.join(root,'data/events.json'),'utf8'));
// Only display end hours independently verified against the exact current listing and source.
const endEvidencePath=path.join(root,'data/event-time-evidence.json');
const endEvidence=fs.existsSync(endEvidencePath)?JSON.parse(fs.readFileSync(endEvidencePath,'utf8')):{};
if(!Array.isArray(events)) throw Error('Expected array of events');
// Unknown organizer end times still get stable event pages. A three-hour display
// window is internal only, matching the browser's visibility fallback; it is not
// exported as an event end date, an actual duration, or calendar-day evidence.
const effectiveEnd = e => Number.isFinite(Date.parse(e.end)) ? Date.parse(e.end) : e.endTBD && Number.isFinite(Date.parse(e.start)) ? Date.parse(e.start)+10800000 : NaN;
const coveredDay = e => dayKey(new Date(Number.isFinite(Date.parse(e.end)) ? Date.parse(e.end) : Date.parse(e.start)));
const valid = events.filter(e=>e && e.id && e.title && e.venue && e.area && e.address && /^https:\/\//.test(e.url||'') && Number.isFinite(Date.parse(e.start)) && Number.isFinite(effectiveEnd(e)) && effectiveEnd(e)>=Date.parse(e.start) && coveredDay(e)>=today && dayKey(new Date(e.start))<=last);
const unique = new Map(valid.map(e=>[e.id,e]));
const active = [...unique.values()].sort((a,b)=>Date.parse(a.start)-Date.parse(b.start));
const eventDir = path.join(root,'event');
fs.mkdirSync(eventDir,{recursive:true});
const keep = new Set();
// Keep physical .html files for legacy URLs; use clean public event URLs.
const eventPath=e=>share.eventPath(e.id);
const socialArt = {music:'A warmly lit room with a piano',market:'A sunlit outdoor market aisle',stage:'A cinema marquee lit at blue hour',weekend:'A stylized North Texas art scene'};
function socialFor(e, url) {
 const label = String(e.category || '') + ' ' + String(e.title || '');
 const kind = /music|jazz|concert|flamenco|orchestra|piano|choir/i.test(label) ? 'music' : /market|shopping|makers/i.test(label) ? 'market' : /theat(?:er|re)|cinema|film|comedy/i.test(label) ? 'stage' : 'weekend';
 const image = base + '/assets/event-share/dfw-' + kind + '-v1.jpg';
 const title = e.title + ' | Out & About DFW';
 const description = (e.description || e.title) + ' • ' + dateLabel(e) + ' • ' + e.area;
 const alt = 'Out & About DFW event guide. ' + socialArt[kind] + ' (illustration).';
 const property = (key, value) => '<meta property="og:'+key+'" content="'+esc(value)+'">';
 const twitter = (key,value) => '<meta name="twitter:'+key+'" content="'+esc(value)+'">';
 return Object.entries({type:'website',site_name:'Out & About DFW',url,title,description,image,'image:secure_url':image,'image:type':'image/jpeg','image:width':'1200','image:height':'630','image:alt':alt}).map(([key,value])=>property(key,value)).join('') + Object.entries({card:'summary_large_image',title,description,image,'image:alt':alt}).map(([key,value])=>twitter(key,value)).join('');
}
const staticPaths = ['/','/events.html','/search.html','/mood.html','/how-it-works.html','/changelog.html','/advertise/','/submit-event/','/sponsored/'];
function dateLabel(e) {
 const d = new Date(e.start);
 if (Number.isFinite(Date.parse(e.end)) && dayKey(d)<today && dayKey(new Date(e.end))>=today) {
  return 'Ongoing through '+new Intl.DateTimeFormat('en-US',{timeZone:zone,dateStyle:'full'}).format(new Date(e.end));
 }
 return new Intl.DateTimeFormat('en-US',{timeZone:zone,dateStyle:'full',...(e.timeTBD?{}:{timeStyle:'short'})}).format(d);
}
function detailDateLabel(e) {
 const label=dateLabel(e);
 const proof=Object.prototype.hasOwnProperty.call(endEvidence,e.id)?endEvidence[e.id]:null;
 const officialSource=e.sourceUrl||e.url;
 if (!proof || e.timeTBD || e.endTBD || proof.start!==e.start || proof.end!==e.end || proof.source!==officialSource || !/^https:\/\//.test(officialSource||'') || !/^\d{4}-\d{2}-\d{2}$/.test(proof.checked||'') || proof.checked>today || dayKey(new Date(e.start))<today) return label;
 const sameDay=dayKey(new Date(e.start))===dayKey(new Date(e.end));
 const fmt=new Intl.DateTimeFormat('en-US',{timeZone:zone,...(sameDay?{timeStyle:'short'}:{dateStyle:'full',timeStyle:'short'})});
 const labels={seating:'Seatings through ',gallery:'Gallery hours through ',menu:'Special hours through '};
 if(proof.kind && !Object.hasOwn(labels,proof.kind)) return label;
 return label+' · '+(proof.kind?labels[proof.kind]:'Ends ')+fmt.format(new Date(e.end))+' (Central time)';
}
function schemaFor(e,url) {
 // Do not use date-local midnight placeholders as confirmed event hours in structured data.
 if(e.timeTBD) return null;
 const schema = {'@context':'https://schema.org','@type':'Event',name:e.title,startDate:e.start,...((e.endTBD || !Number.isFinite(Date.parse(e.end)) || (endEvidence[e.id]?.kind && ['seating','gallery','menu'].includes(endEvidence[e.id].kind)))?{}:{endDate:e.end}),eventStatus:'https://schema.org/EventScheduled',eventAttendanceMode:'https://schema.org/OfflineEventAttendanceMode',url,description:e.description||e.title,location:{'@type':'Place',name:e.venue,address:{'@type':'PostalAddress',streetAddress:e.address,addressLocality:e.area,addressRegion:'TX',addressCountry:'US'}}};
 // Price strings with ranges/fees are not safe numeric offers; never infer availability.
 if(/^free$/i.test(String(e.price||'').trim())) {
  schema.isAccessibleForFree=true;
  schema.offers={'@type':'Offer',price:0,priceCurrency:'USD'};
  if(/^https:\/\//.test(e.ticketUrl||''))schema.offers.url=e.ticketUrl;
 }
 // A price/fee range or an unverified ticket link is not a valid fixed-price offer.
 // No inferred ticket availability, performer or venue imagery.
 return schema;
}
for(const e of active) {
 if(!/^[a-z0-9][a-z0-9_-]*$/i.test(e.id)) throw Error('Unsafe event id: '+e.id);
 const slug=e.id+'.html';keep.add(slug);
 const url=base+eventPath(e);
 const json=schemaFor(e,url);
 const head=json?'<script type="application/ld+json">'+JSON.stringify(json).replace(/</g,'\\u003c')+'</script>':'';
 const html=`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#102B36"><title>${esc(e.title)} | Out & About DFW</title><meta name="description" content="${esc(e.description||e.title)}"><link rel="canonical" href="${url}"><link rel="stylesheet" href="/styles.css?v=20261217-share"><link rel="icon" href="/assets/favicon.svg" type="image/svg+xml">${socialFor(e,url)}${head}
<style>
*,*::before,*::after{box-sizing:border-box}
html{max-width:100%;overflow-x:clip}
body.event-detail-page{margin:0;max-width:100%;overflow-x:clip;background:#142a35;color:#fff9ed}
.event-detail-page .event-header{display:flex;align-items:center;justify-content:space-between;gap:1rem;padding:1.1rem clamp(1rem,4vw,3rem);max-width:1200px;margin:auto}
.event-detail-page .event-brand{font-size:clamp(1rem,2.5vw,1.3rem);font-weight:700;white-space:normal;min-width:0}
.event-detail-page .event-brand a{color:inherit;text-decoration:none}
.event-detail-page .event-nav{display:flex;gap:1rem;flex-wrap:wrap;align-items:center}
.event-detail-page .event-nav a{color:#dce9e8;text-decoration:none;font-size:.95rem}
.event-detail-page .event-shell{width:min(100% - 2rem,780px);margin:clamp(2rem,7vw,5rem) auto 4rem;min-width:0}
.event-detail-page .event-kicker{color:#f3c576;letter-spacing:.12em;text-transform:uppercase;font-size:.76rem;font-weight:700;line-height:1.6;overflow-wrap:anywhere}
.event-detail-page .event-title{font-family:inherit;font-size:clamp(2.1rem,7vw,4.4rem);line-height:1.08;letter-spacing:-.035em;font-weight:800;text-transform:none;margin:1.1rem 0 1.6rem;max-width:100%;overflow-wrap:anywhere;word-break:normal;hyphens:auto}
.event-detail-page .event-info{display:grid;gap:.8rem;margin:0 0 1.5rem}
.event-detail-page .event-info p{font-size:clamp(1rem,2.6vw,1.15rem);line-height:1.55;margin:0;overflow-wrap:anywhere}
.event-detail-page .event-description{font-size:1.08rem;line-height:1.75;margin:1.5rem 0 2rem;overflow-wrap:anywhere}
.event-detail-page .event-cta{display:inline-flex;align-items:center;justify-content:center;max-width:100%;min-height:3.3rem;padding:.9rem 1.3rem;border-radius:1rem;background:#f18a73;color:#142a35;text-decoration:none;font-weight:750;text-align:center;overflow-wrap:anywhere}
.event-detail-page .event-note{font-size:.9rem;line-height:1.6;color:#cad8d7;margin-top:1.3rem}
.event-detail-page .event-back{display:inline-block;margin-top:1.3rem;color:#fff9ed;text-underline-offset:4px}
@media(max-width:600px){
.event-detail-page .event-header{padding:1rem;align-items:flex-start;flex-direction:column;gap:.7rem}
.event-detail-page .event-nav{gap:1.1rem}
.event-detail-page .event-nav a{font-size:.86rem}
.event-detail-page .event-shell{width:calc(100% - 2rem);margin:2.25rem auto 3rem}
.event-detail-page .event-title{font-size:clamp(2rem,10vw,2.8rem);line-height:1.12;letter-spacing:-.025em;margin:.8rem 0 1.5rem}
.event-detail-page .event-cta{width:100%}
}
</style></head><body class="event-detail-page"><header class="event-header"><div class="event-brand"><a href="/">✳ Out &amp; About DFW</a></div><nav class="event-nav" aria-label="Event navigation"><a href="/">Home</a><a href="/events.html">All events</a><a href="/mood.html">Mood Finder</a><a href="/saved.html">Saved Plans<span data-dfw-count></span></a></nav></header><main class="event-shell"><p class="event-kicker">${esc(e.category||'Local event')} · ${esc(e.area)}</p><h1 class="event-title">${esc(e.title)}</h1><div class="event-info"><p>📅 ${esc(detailDateLabel(e))}${e.timeTBD?' · '+esc(e.timeNote || 'Hours: See organizer'):''}</p><p>📍 ${esc(e.venue)} · ${esc(e.address)}</p><p>🎟 ${esc(e.price||'Price: See organizer')}</p></div><p class="event-description">${esc(e.description||'')}</p>${family.badge(e,true)}<div class="dfw-event-actions"><a class="event-cta" href="${esc(e.url)}" rel="noopener noreferrer" target="_blank">Official event details ↗</a>${share.button(e)}</div>${source(e)}<div data-dfw-event="${esc(e.id)}" data-dfw-save-only></div><p class="event-note">Confirm schedule, admission policies and tickets with the organizer.</p><a class="event-back" href="/events.html">← Browse more DFW events</a></main><footer class="foot"><div class="wrap"><nav class="intake-footer-links" aria-label="Get involved"><a href="/advertise/">Advertise With Us</a><a href="/submit-event/">Submit Your Event</a></nav></div></footer><script src="/saved-plans.js" defer></script><script src="${share.scriptUrl}" defer></script></body></html>`;
 fs.writeFileSync(path.join(eventDir,slug),html);
}
// Preserve previously published IDs using the append-only feed change ledger.
// An old URL is not proof of cancellation; only publish facts we actually retained.
// Active pages win over historical records. Unknown URLs remain genuine 404s.
const historyPath=path.join(root,'data/changelog.json');
const history=fs.existsSync(historyPath)?JSON.parse(fs.readFileSync(historyPath,'utf8')):[];
if(!Array.isArray(history)) throw Error('Expected array of event change records');
const archived=new Map();
const safeId=id=>typeof id==='string'&&/^[a-z0-9][a-z0-9_-]*$/i.test(id);
const timestamp=x=>Number.isFinite(Date.parse(x))?Date.parse(x):-Infinity;
// Older changelog records stored the event ID in a typed commit-scoped key.
function historyEventId(record) {
 if(!record||!['added','removed'].includes(record.type)) return null;
 if(safeId(record.eventId)) return record.eventId;
 if(typeof record.id!=='string') return null;
 const match=/^(added|removed):[a-f0-9]{40}:([a-z0-9][a-z0-9_-]*)$/i.exec(record.id);
 return match&&match[1]===record.type&&safeId(match[2])?match[2]:null;
}
for(const record of history) {
 const id=historyEventId(record);
 if(!id||!record.title) continue;
 const prev=archived.get(id);
 if(!prev||timestamp(record.date)>timestamp(prev.date)) archived.set(id,{...record,eventId:id});
}
// Retain full details when a past event remains in the source feed.
for(const e of events) {
 if(!e||!safeId(e.id)||!e.title||!Number.isFinite(effectiveEnd(e))||effectiveEnd(e)>=+clock) continue;
 archived.set(e.id,{...archived.get(e.id),...e,eventId:e.id});
}
for(const [id,record] of archived) {
 const slug=id+'.html';
 if(keep.has(slug)) continue;
 const canonical=base+eventPath({id});
 const title=esc(record.title);
 const area=record.area?'<p>Location: '+esc(record.area)+'</p>':'';
 const venue=record.venue?'<p>Venue: '+esc(record.venue)+'</p>':'';
 const date=Number.isFinite(Date.parse(record.start))?'<p>Originally listed for: '+esc(new Intl.DateTimeFormat('en-US',{timeZone:zone,dateStyle:'full'}).format(new Date(record.start)))+'</p>':'';
 const sourceLink=typeof record.url==='string'&&/^https:\/\//i.test(record.url)?'<p><a href="'+esc(record.url)+'" rel="noopener noreferrer">Original event source ↗</a></p>':'';
 const note=record.type==='removed'&&Number.isFinite(Date.parse(record.date))?'<p>Removed from the rolling feed on '+esc(new Intl.DateTimeFormat('en-US',{timeZone:zone,dateStyle:'long'}).format(new Date(record.date)))+'.</p>':'';
 const description=record.start&&record.description?'<p>'+esc(record.description)+'</p>':'';
 const html='<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,follow"><title>'+title+' | Out &amp; About DFW — Event archive</title><link rel="canonical" href="'+esc(canonical)+'"><link rel="stylesheet" href="/styles.css"><link rel="icon" href="/assets/favicon.svg" type="image/svg+xml"></head><body><main style="max-width:48rem;margin:3rem auto;padding:1rem"><p><a href="/">Out &amp; About DFW</a></p><h1 style="font-size:clamp(2rem,7vw,4rem);white-space:normal;overflow-wrap:anywhere">'+title+'</h1><p><strong>Archived listing — not in the current event guide.</strong></p><p>This event may have ended, been rescheduled, or been removed from the rolling guide. This is not a cancellation notice; verify current details with the organizer.</p>'+area+venue+date+note+description+sourceLink+'<p><a href="/events">Browse current DFW events →</a></p></main></body></html>';
 fs.writeFileSync(path.join(eventDir,slug),html);
 keep.add(slug);
}
// Never resurrect an unknown event as a generic 200 or redirect it to the homepage.
for(const filename of fs.readdirSync(eventDir)) {
 if(filename.endsWith('.html')&&!keep.has(filename)) fs.unlinkSync(path.join(eventDir,filename));
}
const indexPath=path.join(root,'index.html');
let index=fs.readFileSync(indexPath,'utf8');
// Prefer future, confirmed-time featured events and avoid hard-coded daily IDs.
const now = +clock;
// A one-off stops being an editorial recommendation at its start; multi-day
// confirmed listings may remain featured until their actual end.
const pickDeadline=e=>!e.endTBD && Number.isFinite(Date.parse(e.end)) && dayKey(new Date(e.start))!==dayKey(new Date(e.end))?Date.parse(e.end):Date.parse(e.start);
const upcoming=active.filter(e=>!e.timeTBD&&effectiveEnd(e)>now&&pickDeadline(e)>now);
const featured=upcoming.filter(e=>e.featured);
const ordered=[...featured,...upcoming].filter((e,i,a)=>a.findIndex(x=>x.id===e.id)===i);
const shortlist=[];
const seriesKey=e=>[e.title,e.venue].map(v=>String(v||'').normalize('NFKC').toLowerCase().replace(/[\s]+/g,' ').trim()).join('|');
const notRepeated=e=>!shortlist.some(x=>seriesKey(x)===seriesKey(e));
for(const e of ordered) {
 if(shortlist.length===3)break;
 if(notRepeated(e)&&!shortlist.some(x=>dayKey(new Date(x.start))===dayKey(new Date(e.start))))shortlist.push(e);
}
for(const e of ordered) {
 if(shortlist.length===3)break;
 if(notRepeated(e))shortlist.push(e);
}
// Pick illustrative art, never actual photos of the named event or performer.
function weekendArtwork(e) {
 const details=(e.title+' '+String(e.category||'')).toLowerCase();
 if(/chocolate\s+tea|afternoon\s+tea|tea\s+service/.test(details)) return ['holiday-tea'];
 if(/\b(brass|brassy|symphony|orchestra|classical)\b/.test(details)) return ['orchestral-brass','winter-stage','backstage-piano'];
 if(/\b(tenors?|choir|vocal|carols?|musical)\b/.test(details)) return ['winter-stage','backstage-piano'];
 if(/\b(jazz|music|concert|piano|recital|live band)\b/.test(details)) return ['backstage-piano','winter-stage'];
 if(/market|makers|shopping|fair/.test(details)) return ['market'];
 if(/film|cinema|theat(?:er|re)/.test(details)) return ['cinema'];
 if(/workshop|pottery|craft|hands.on/.test(details)) return ['clay'];
 if(/outdoor|garden|park|trail/.test(details)) return ['garden'];
 return ['art'];
}
// The discovery tiles own their art. No shortlist card may reuse it or a previous card's photo.
const usedArt = new Set([...index.matchAll(/class="weekend-tile"[^>]*>\s*<img src="\/assets\/weekend-edit\/([\w-]+)\.webp"/g)].map(m=>m[1]));
const categoryIcon='<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><path d="M24 5v38M5 24h38M11 11l26 26M37 11 11 37" stroke-linecap="round"/><circle cx="24" cy="24" r="14" opacity=".35"/></svg>';
function renderWeekendArt(e,i) {
 const art=weekendArtwork(e).find(name=>!usedArt.has(name)&&fs.existsSync(path.join(root,'assets','weekend-edit',name+'.webp')));
 if(!art) return '<div class="weekend-art weekend-art-empty" aria-hidden="true">'+categoryIcon+'<small>'+esc(e.category||'Local event')+'</small><strong>'+esc(e.area)+'</strong></div>';
 usedArt.add(art);
 const fresh=['holiday-tea','orchestral-brass','winter-stage','backstage-piano'].includes(art);
 return '<div class="weekend-art"><img src="/assets/weekend-edit/'+art+'.webp" width="508" height="'+(fresh?'381':'508')+'" alt="" '+(i===0?'fetchpriority="high"':'loading="lazy"')+'></div>';
}
const cards=shortlist.map((e,i)=>{
 const event=eventPath(e),rank=i===0?' week-lead':' week-side',price=e.price||'Price: See organizer';
 return '<article class="home-pick'+rank+'" data-dfw-event="'+esc(e.id)+'" data-pick-deadline="'+pickDeadline(e)+'">'+renderWeekendArt(e,i)+'<div class="weekend-copy">'+(i===0?'<span class="weekend-label">THE ONE WE’D PICK</span>':'')+'<span class="home-pick-date">'+esc(dateLabel(e))+'</span><h3><a href="'+event+'">'+esc(e.title)+'</a></h3><p>'+esc(e.venue)+' · '+esc(e.area)+'</p><p class="weekend-price">'+esc(price)+'</p><p>'+esc(e.description||'')+'</p>'+family.badge(e,false,true)+'<a class="weekend-detail" href="'+event+'">Event details →</a>'+share.button(e)+'</div></article>';
}).join('');
index=index.replace(/(<div id="home-cards"[^>]*>)[\s\S]*?(<\/div><\/section>)/,(_,open,close)=>open+cards+close);
index=index.replace(/(<p id="home-status"[^>]*>)[\s\S]*?(<\/p>)/,(_,open,close)=>open+'Updated daily · '+shortlist.length+' handpicked DFW plans'+close);
const familyShortlist = upcoming.map(e=>[e,family.assess(e)])
 .filter(([,r])=>r.status==='recommended' && r.score!==null)
 .sort((a,b)=>b[1].score-a[1].score||Date.parse(a[0].start)-Date.parse(b[0].start))
 .filter(([e],i,a)=>a.findIndex(([x])=>x.title===e.title&&x.venue===e.venue)===i)
 .slice(0,3);
const familyCards=familyShortlist.map(([e])=>'<article class="home-pick" data-dfw-event="'+esc(e.id)+'" data-pick-deadline="'+pickDeadline(e)+'"><span class="home-pick-date">'+esc(dateLabel(e))+'</span><h3><a href="/event/'+encodeURIComponent(e.id)+'">'+esc(e.title)+'</a></h3><p>'+esc(e.venue)+' · '+esc(e.area)+'</p>'+family.badge(e)+share.button(e)+'</article>').join('');
index=index.replace(/(<div id="family-cards"[^>]*>)[\s\S]*?(<\/div><!-- \/family-cards -->)/,(_,open,close)=>open+(familyCards||'<p>No scored family picks right now. Check the full calendar for other listings.</p>')+close);
const listSchema={'@context':'https://schema.org','@type':'ItemList',name:'The Weekend Edit',itemListElement:shortlist.map((e,i)=>({'@type':'ListItem',position:i+1,name:e.title,url:base+eventPath(e)}))};
const listNode='<script id="weekend-itemlist" type="application/ld+json">'+JSON.stringify(listSchema).replace(/</g,'\\u003c')+'</script>';
index=index.replace(/<script id="weekend-itemlist"[^>]*>[\s\S]*?<\/script>/,'').replace('</head>',listNode+'</head>');
fs.writeFileSync(indexPath,index);
// Keep a directory in the HTML itself; filters, pagination and map still run separately.
const browsePath=path.join(root,'events.html');
const browse=fs.readFileSync(browsePath,'utf8');
const marker=/(<!-- event-directory:start -->)[\s\S]*?(<!-- event-directory:end -->)/g;
if([...browse.matchAll(marker)].length!==1) throw Error('Expected one event directory marker pair');
// Group only exact normalized titles at the same venue and city. Keep every
// occurrence's distinct, crawlable canonical detail link with its date/time.
const directoryGroups = new Map();
const normalizeDirectoryKey = v => String(v||'').trim().replace(/\s+/g,' ').toLowerCase();
for(const e of active){
 const key = JSON.stringify([e.title,e.venue,e.area,e.address].map(normalizeDirectoryKey));
 if(!directoryGroups.has(key))directoryGroups.set(key,[]);
 directoryGroups.get(key).push(e);
}
function directoryDate(e){
 const d = new Date(e.start),end=new Date(e.end);
 const short = x=>new Intl.DateTimeFormat('en-US',{timeZone:zone,weekday:'short',month:'short',day:'numeric'}).format(x);
 if(Number.isFinite(+end)&&dayKey(d)<today&&dayKey(end)>=today)return 'Through '+short(end);
 return short(d)+(e.timeTBD?' · Check hours':' · '+new Intl.DateTimeFormat('en-US',{timeZone:zone,timeStyle:'short'}).format(d));
}
const eventLinks=[...directoryGroups.values()].map(group=>{
 const e=group[0];
 return '<li class="directory-event"><div><strong>'+esc(e.title)+'</strong><small>'+esc(e.venue)+' · '+esc(e.area)+'</small></div><div class="directory-dates">'+group.map(o=>'<a href="'+eventPath(o)+'" aria-label="'+esc(o.title+' — '+dateLabel(o))+'">'+esc(directoryDate(o))+'</a>').join('')+'</div></li>';
}).join('\n');
const eventDirectory=eventLinks?'<ul class="directory-groups">\n'+eventLinks+'\n</ul>':'<p>No listings in this week’s calendar yet.</p>';
fs.writeFileSync(browsePath,browse.replace(marker,(_,start,end)=>start+'\n'+eventDirectory+'\n'+end).replace(/(<span id="directory-count">)[\s\S]*?(<\/span>)/,(_,open,close)=>open+active.length+' listings · '+directoryGroups.size+' groups'+close));
const urls=[...staticPaths,...active.map(eventPath)];
const sitemap='<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+urls.map(u=>'<url><loc>'+base+u+'</loc></url>').join('\n')+'\n</urlset>\n';
fs.writeFileSync(path.join(root,'sitemap.xml'),sitemap);
fs.writeFileSync(path.join(root,'robots.txt'),'User-agent: *\nAllow: /\nSitemap: '+base+'/sitemap.xml\n');
console.log(JSON.stringify({today,last,sourceCount:events.length,activeCount:active.length,familyScored:active.filter(e=>effectiveEnd(e)>=now&&family.assess(e).score!==null).length,shortlist:shortlist.map(e=>e.id),sitemapUrls:urls.length}));
