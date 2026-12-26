/* Static seasonal guide generated from the same event records as the weekly radar. */
const fs = require('node:fs'), path = require('node:path');
const {eventPath} = require('../event-share.js');
const root = path.resolve(__dirname,'..');
const base = 'https://dfwdaily.midnightmeta.dev';
const zone = 'America/Chicago';
const target = '2026-12-31';
const activeWindow = new Date('2027-01-01T06:00:00-06:00');
const esc = s => String(s ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const key = t => new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(t));
const types = {fireworks:'Fireworks & countdowns',family:'Family / early countdowns',dining:'Restaurants & special dinners',music:'Live music',nightlife:'Bars, clubs & nightlife',activity:'Games & experiences'};
const time = t => new Intl.DateTimeFormat('en-US',{timeZone:zone,hour:'numeric',minute:'2-digit'}).format(new Date(t));
function confirmedEvents(rows,clock) {
 const active = clock < activeWindow && key(clock) >= '2026-12-24';
 if(!active) return [];
 const out = rows.filter(e=>e?.newYearEve?.year===2026 && types[e.newYearEve.kind] && Number.isFinite(Date.parse(e.start)) && key(e.start)===target &&
  /^[a-z0-9][a-z0-9_-]*$/i.test(e.id||'') && e.title && e.address && e.area && e.venue &&
  /^https:\/\//.test(e.sourceUrl||e.url||'') && /^https:\/\//.test(e.url||'') &&
  Number.isFinite(Date.parse(e.end)) && Date.parse(e.end)>=Date.parse(e.start) &&
  Date.parse(e.end)>=+clock && !['sold-out','cancelled','canceled'].includes(e.newYearEve.status));
 return [...new Map(out.map(e=>[e.id,e])).values()].sort((a,b)=>Date.parse(a.start)-Date.parse(b.start)||a.title.localeCompare(b.title));
}
function renderCard(e) {
 const tag = types[e.newYearEve.kind];
 const when = e.timeTBD ? 'Hours: see organizer' : time(e.start)+(e.endTBD?' · End: see organizer':' – '+time(e.end)+(key(e.end)!==target?' Jan 1':''));
 const free = /^free\b/i.test(e.price||'');
 const age = e.familyEvidence?.minimumRequired >= 18 ? e.familyEvidence.minimumRequired+'+ only' : e.familyEvidence?.allAges?'All ages (organizer)':'Check age policy';
 const link = fs.existsSync(path.join(root,'event',e.id+'.html')) ? eventPath(e.id) : e.url;
 return '<article class="nye-card" data-nye-card data-city="'+esc(e.area)+'" data-kind="'+esc(e.newYearEve.kind)+'" data-free="'+free+'"><div class="nye-card-top"><span>'+esc(tag)+'</span><span>'+esc(e.area)+'</span></div><p class="nye-time">'+esc(when)+'</p><h2><a href="'+esc(link)+'">'+esc(e.title)+'</a></h2><p class="nye-venue">'+esc(e.venue)+'<br>'+esc(e.address)+'</p><p>'+esc(e.description||'')+'</p><p class="nye-price">'+esc(e.price||'Price: see organizer')+'</p><p class="nye-age">'+esc(age)+'</p><div class="nye-links"><a href="'+esc(link)+'">Event details ↗</a><a href="'+esc(e.sourceUrl||e.url)+'" target="_blank" rel="noopener noreferrer">Organizer ↗</a></div></article>';
}
module.exports = function buildNewYearsEve({header,write}) {
 const now = process.env.DFW_BUILD_NOW ? new Date(process.env.DFW_BUILD_NOW) : new Date();
 const available = confirmedEvents(JSON.parse(fs.readFileSync(path.join(root,'data/events.json'),'utf8')),now);
 const season = now < activeWindow && key(now) >= '2026-12-24';
 const cities = [...new Set(available.map(e=>e.area))].sort((a,b)=>a.localeCompare(b));
 const filter = '<section class="nye-filter" aria-label="Filter New Year’s Eve events"><div class="nye-filter-grid"><label>City<select id="nye-city"><option value="">All cities</option>'+cities.map(c=>'<option value="'+esc(c)+'">'+esc(c)+'</option>').join('')+'</select></label><label>Celebration type<select id="nye-kind"><option value="">All types</option>'+Object.entries(types).map(([k,v])=>'<option value="'+k+'">'+esc(v)+'</option>').join('')+'</select></label><label>Find an event<input id="nye-query" type="search" placeholder="Venue, city or event name" /></label><label class="nye-check"><input id="nye-free" type="checkbox"> Free admission options</label></div><p id="nye-result" aria-live="polite">'+available.length+' listings</p></section>';
 const body = season ? '<section class="nye-hero"><div class="wrap nye-hero-inner"><div><p class="change-eyebrow">DECEMBER 31, 2026 · NORTH TEXAS</p><h1>Ring in <span>2027.</span></h1><p>From midnight fireworks and neighborhood bars to chef-driven dinners, live music and countdowns before bedtime. Find a celebration anywhere in DFW.</p><a href="#nye-listings" class="nye-button">Explore celebrations ↓</a></div><div class="nye-stats"><b>'+available.length+'</b><span>SOURCE-CHECKED LISTINGS</span><b>'+cities.length+'</b><span>CITIES REPRESENTED</span><small>Coverage grows daily. Verify availability with the organizer before heading out.</small></div></div></section><main class="wrap nye-main" id="nye-listings"><h2 class="nye-section-title">Find your New Year’s Eve.</h2>'+filter+'<div class="nye-grid">'+available.map(renderCard).join('')+'</div><p id="nye-empty" '+(available.length?'hidden':'')+'>No matching verified events. Try another city or celebration type.</p><p class="nye-note">Listings are curated from organizer and official venue sources; times are Central. A listed event is not a guarantee of ticket availability. Pet and child admission policies vary. <a href="/submit-event/">Submit a celebration we missed.</a></p></main>' : '<main class="wrap nye-main" id="nye-listings"><h1>New Year’s Eve in DFW</h1><p>The 2026 celebration guide has ended. Browse the current calendar for upcoming outings.</p><a class="nye-button" href="/events.html">Explore this week →</a></main>';
 const title = 'New Year’s Eve 2026 in Dallas–Fort Worth | Out & About DFW';
 const desc = 'Browse DFW New Year’s Eve 2026 celebrations by city and type: fireworks, family countdowns, dining, live music and nightlife.';
 write('new-years-eve/index.html','<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+esc(title)+'</title><meta name="description" content="'+esc(desc)+'"><meta property="og:title" content="'+esc(title)+'"><meta property="og:description" content="'+esc(desc)+'"><meta property="og:url" content="'+base+'/new-years-eve/"><link rel="canonical" href="'+base+'/new-years-eve/"><link rel="icon" href="/assets/favicon.svg"><link rel="stylesheet" href="/styles.css"><link rel="stylesheet" href="/assets/new-years-eve.css"></head><body class="nye-page"><a class="skip" href="#nye-listings">Skip to celebrations</a>'+header.replace(/ aria-current="page"/g,'')+body+'<footer class="foot"><div class="wrap credit-footer"><a class="neon small" href="/">Out &amp; About DFW</a><p>Less scrolling. More living.</p><p class="studio-credit">Made by <a href="https://midnightmeta.dev/">Midnight Meta</a> with Vibe Coding Engineers <a href="https://justinliles.com/">Justin Liles</a> and <a href="https://nayrasalamanca.com/">Nayra Salamanca</a>.</p><nav class="intake-footer-links"><a href="/advertise/">Advertise With Us</a><a href="/submit-event/">Submit Your Event</a></nav></div></footer><script src="/assets/new-years-eve.js" defer></script></body></html>');
 const homePath = path.join(root,'index.html');let home=fs.readFileSync(homePath,'utf8');
 home=home.replace(/<section class="wrap nye-home"[^>]*>[\s\S]*?<\/section>/g,'').replace(/<link rel="stylesheet" href="\/assets\/new-years-eve.css">/g,'');
 if(season){const banner='<section class="wrap nye-home" aria-labelledby="nye-home-heading"><div class="nye-home-panel"><div><p class="change-eyebrow">SPECIAL EDITION · DECEMBER 31</p><h2 id="nye-home-heading">New Year’s Eve<span> · Ring in 2027.</span></h2><p>'+available.length+' source-checked celebrations across '+cities.length+' cities. Restaurants, parties, fireworks, family countdowns and more.</p></div><a class="nye-button" href="/new-years-eve/">See all New Year’s Eve plans ↗</a></div></section>';home=home.replace('</head>','<link rel="stylesheet" href="/assets/new-years-eve.css"></head>').replace('<section class="wrap featured-strip"',banner+'<section class="wrap featured-strip"');}
 fs.writeFileSync(homePath,home);
 const menuLink='<a data-nye-nav href="/new-years-eve/">New Year’s Eve</a>';
 function navigation(html,isGuide) {
  html=html.replace(/<a\b[^>]*\bdata-nye-nav\b[^>]*>[\s\S]*?<\/a>/g,'');
  if(!season)return html;
  const link=isGuide?menuLink.replace('data-nye-nav','data-nye-nav aria-current="page"'):menuLink;
  return html.replace(/(<nav\b[^>]*class="(?:site-nav|event-nav)"[^>]*>[\s\S]*?)(<\/nav>)/,(_,x,z)=>x+link+z).replace(/(<nav aria-label="More about Out &amp; About DFW">)/, '$1'+link);
 }
 return {season, count:available.length, cities:cities.length, navigation};
};
module.exports.confirmedEvents=confirmedEvents;
