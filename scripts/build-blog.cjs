const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),base='https://dfwdaily.midnightmeta.dev';
const posts=JSON.parse(fs.readFileSync(path.join(root,'data/blog.json'),'utf8'));
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const href=p=>'/blog/'+p.slug+'/';
const sorted=[...posts].sort((a,b)=>b.date.localeCompare(a.date));
if(new Set(posts.map(p=>p.slug)).size!==posts.length)throw Error('Duplicate blog slug');
for(const p of posts)if(!/^[a-z0-9-]+$/.test(p.slug)||!/^\d{4}-\d{2}-\d{2}$/.test(p.date)||!p.title||!p.series||!p.description||!p.sections?.length||!p.sources?.every(s=>/^https:\/\//.test(s.url)))throw Error('Invalid article '+p.slug);

const authorList=[{'@type':'Person',name:'Justin Liles',url:'https://justinliles.com/'},{'@type':'Person',name:'Nayra Salamanca',url:'https://nayrasalamanca.com/'}];
const homeSource=fs.readFileSync(path.join(root,'index.html'),'utf8');
const sharedHeader=homeSource.match(/<header class="top">[\s\S]*?<\/header>/)?.[0];
if(!sharedHeader)throw Error('Shared site header missing');
const nav=sharedHeader.replace(/ aria-current="page"/g,'').replace('href="/blog/"','href="/blog/" aria-current="page"');
const aliases={'Bonnie Wenk Dog Park':['Bonnie Wenk Park'],'Visit McKinney public art':['Tiny Doors public-art trail','Tiny Doors','public-art hunt'],'McKinney library calendar':['McKinney library calendar','library calendar','library craft program','library program'],'Sammons Center':['Sammons Center for the Arts'],'Historic Nash Farm':['historic Nash Farm'],'Handel’s':['Handel’s']};
const internal=[
 ['event directory','/events.html'],['current listings','/events.html'],['daily directory','/events.html'],['Mood Finder','/mood.html'],['Save an interesting event','/saved.html'],['live jazz search','/search.html?q=jazz'],['dated performances','/events.html'],['creative stop','/search.html?q=art'],['board games','/blog/beyond-the-arcade/'],['independent bookstore browsing','/blog/independent-bookstores-north-texas/'],['public-art hunt','/blog/mckinney-city-you-think-you-know/']
];
function paragraph(value,p){
 const raw=String(value);const candidates=[];
 for(const source of p.sources){if(!/^https:\/\//.test(source.url))continue;for(const label of [source.name,...(aliases[source.name]||[])])candidates.push([label,source.url]);}
 for(const [label,url] of internal)if(url!==href(p))candidates.push([label,url]);
 // Match original text, not generated HTML; longest overlapping anchor wins.
 candidates.sort((a,b)=>b[0].length-a[0].length);
 const hits=[];for(const [label,url] of candidates){const at=raw.toLowerCase().indexOf(label.toLowerCase());if(at>=0&&!hits.some(h=>at<h.end&&at+label.length>h.start))hits.push({start:at,end:at+label.length,url});}
 hits.sort((a,b)=>a.start-b.start);let result='',cursor=0;
 for(const h of hits){result+=esc(raw.slice(cursor,h.start))+'<a href="'+esc(h.url)+'"'+(h.url.startsWith('https:')?' rel="noopener noreferrer"':'')+'>'+esc(raw.slice(h.start,h.end))+'</a>';cursor=h.end;}
 return result+esc(raw.slice(cursor));
}
function renderParagraph(value,p){
 const raw=String(value);
 // Convert only paragraphs beginning with a numbered sequence into semantic lists.
 if(!/^\s*\d+\.\s+/.test(raw))return '<p>'+paragraph(raw,p)+'</p>';
 const matches=[...raw.matchAll(/(?:^|\s)(\d+)\.\s+/g)];
 if(matches.length<2||matches.some((m,i)=>i>0&&Number(m[1])!==Number(matches[i-1][1])+1))return '<p>'+paragraph(raw,p)+'</p>';
 const items=matches.map((m,i)=>raw.slice(m.index+m[0].length,i+1<matches.length?matches[i+1].index:raw.length).trim());
 // Preserve all text, including any concluding sentence on the final item.
 return '<ol start="'+Number(matches[0][1])+'">'+items.map(x=>'<li>'+paragraph(x,p)+'</li>').join('')+'</ol>';
}

const relatedMap={
 '25-things-to-do-dfw':'creative-outings-non-artists','intimate-live-jazz-dfw':'where-to-go-dfw','mckinney-city-you-think-you-know':'art-of-going-nowhere','where-to-go-dfw':'free-things-dallas','creative-outings-non-artists':'25-things-to-do-dfw','free-things-dallas':'saturday-without-a-screen','saturday-without-a-screen':'beyond-the-arcade','art-of-going-nowhere':'mckinney-city-you-think-you-know','beyond-the-arcade':'saturday-without-a-screen','independent-bookstores-north-texas':'art-of-going-nowhere'
};
function continuation(p){const q=posts.find(x=>x.slug===relatedMap[p.slug])||sorted.find(x=>x.slug!==p.slug);return '<p>Keep exploring: '+(q?'<a href="'+href(q)+'">'+esc(q.title)+'</a>, or ':'')+'<a href="/events.html">browse this week’s events</a> and <a href="/mood.html">find a plan by mood</a>.</p>'}


const guideTopics={
 '25-things-to-do-dfw':['art','games','music'],
 'intimate-live-jazz-dfw':['jazz','piano','acoustic'],
 'mckinney-city-you-think-you-know':['McKinney'],
 'where-to-go-dfw':['McKinney','market','art'],
 'creative-outings-non-artists':['workshop','pottery','painting','craft'],
 'free-things-dallas':['free'],
 'saturday-without-a-screen':['family','museum','nature'],
 'art-of-going-nowhere':['McKinney','walking','historic'],
 'beyond-the-arcade':['chess','arcade','board game','games'],
 'independent-bookstores-north-texas':['book','author','library']
};
const seriesTopics={'The Hidden Room':['jazz','piano','music'],'Make Something':['workshop','art','craft'],'The $50 Adventure':['free','market'],'After Dark':['concert','lights'],'The Weekend Edit':['market','festival'],'Small Humans. Big Adventures.':['family','museum'],'The Quiet Side of DFW':['book','garden','historic']};
function topics(p){return (Array.isArray(p.topics)?p.topics:guideTopics[p.slug]||seriesTopics[p.series]||[]).filter(t=>typeof t==='string'&&t.trim()).slice(0,5)}
const events=JSON.parse(fs.readFileSync(path.join(root,'data/events.json'),'utf8'));
const buildClock=process.env.DFW_BUILD_NOW?new Date(process.env.DFW_BUILD_NOW):new Date();
const activeEvents=events.filter(e=>/^[a-z0-9][a-z0-9_-]*$/i.test(e.id||'')&&Date.parse(e.end)>=+buildClock&&fs.existsSync(path.join(root,'event',e.id+'.html')));
const eventHref=e=>'/event/'+encodeURIComponent(e.id);
function score(p,e){const terms=topics(p);const strong=[e.title,e.venue,e.area,e.category].join(' ').toLowerCase();const all=strong+' '+String(e.description||'').toLowerCase();if(p.slug==='mckinney-city-you-think-you-know'&&String(e.area).toLowerCase()!=='mckinney')return 0;if(p.slug==='free-things-dallas'&&!/^free\b/i.test(String(e.price||'')))return 0;return terms.reduce((n,t)=>n+(strong.includes(t.toLowerCase())?3:all.includes(t.toLowerCase())?1:0),0)+(p.slug==='free-things-dallas'?3:0)}
function picks(p){return activeEvents.map(e=>({e,n:score(p,e)})).filter(x=>x.n>0).sort((a,b)=>b.n-a.n||Date.parse(a.e.start)-Date.parse(b.e.start)).filter((x,i,a)=>a.findIndex(y=>y.e.title===x.e.title&&y.e.venue===x.e.venue)===i).slice(0,4).map(x=>x.e)}
function relevantEvents(p){const terms=topics(p);const items=picks(p);return '<section aria-label="Related current events"><h2>Put this guide into practice</h2><p>Explore current listings: '+(terms.length?terms.map(t=>'<a href="/search.html?q='+encodeURIComponent(t)+'">'+esc(t)+'</a>').join(' · '):'<a href="/events.html">all upcoming events</a>')+'.</p>'+(items.length?'<ul>'+items.map(e=>'<li><a href="'+eventHref(e)+'">'+esc(e.title)+'</a> · '+esc(e.area)+' · '+esc(new Intl.DateTimeFormat('en-US',{timeZone:'America/Chicago',dateStyle:'medium'}).format(new Date(Math.max(Date.parse(e.start),+buildClock))))+'</li>').join('')+'</ul>':'<p>No closely matching upcoming event pages are available in the current build. Check the filtered listings for new discoveries.</p>')+'</section>'}
function linkEventsBack(){let linked=0;for(const e of activeEvents){const matches=posts.map(p=>({p,n:score(p,e)})).filter(x=>x.n>0).sort((a,b)=>b.n-a.n).slice(0,3);if(!matches.length)continue;const file=path.join(root,'event',e.id+'.html');let html=fs.readFileSync(file,'utf8');const block='<section aria-label="Related Detour guides" style="margin:2rem 0"><h2 style="font-size:1.4rem;white-space:normal">Explore more with The Detour</h2><ul>'+matches.map(({p})=>'<li><a style="color:#9de4db;text-decoration:underline;text-underline-offset:3px" href="'+href(p)+'">'+esc(p.title)+'</a></li>').join('')+'</ul></section>';html=html.replace(/<!-- detour-related:start -->[\s\S]*?<!-- detour-related:end -->/g,'').replace('</main>','<!-- detour-related:start -->'+block+'<!-- detour-related:end --></main>');fs.writeFileSync(file,html);linked++}console.log('Detour reciprocal event pages: '+linked)}

const css='*{box-sizing:border-box}body.detour{margin:0;background:#142e35;color:#fff5df;font-family:system-ui,sans-serif} .detour a{color:inherit;text-underline-offset:4px} .detour main,.detour footer{width:min(1100px,calc(100% - 36px));margin:auto}.detour main{padding:48px 0}.detour h1{font:800 clamp(2.4rem,7vw,5.5rem)/1.02 system-ui;letter-spacing:-.045em;overflow-wrap:anywhere;margin:16px 0;white-space:normal}.detour h2{font:700 1.65rem/1.2 system-ui;white-space:normal;overflow-wrap:anywhere}.detour p{line-height:1.75}.detour .kicker{font-size:.75rem;letter-spacing:.14em;text-transform:uppercase;color:#e6bf81;font-weight:700}.detour .deck{font-size:1.25rem;max-width:670px;color:#dbe4de}.detour .grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,280px),1fr));gap:18px;margin-top:32px}.detour .tile{padding:24px;border:1px solid #617176;border-radius:12px;background:#203c43}.detour .tile h2{margin:12px 0}.detour .article{max-width:730px}.detour .article section{margin:32px 0}.detour .sources{border-top:1px solid #617176;padding-top:22px}.detour footer{padding:24px 0;border-top:1px solid #617176}.detour .cta{display:inline-block;padding:12px 18px;border-radius:8px;background:#e6bf81;color:#142e35;font-weight:700;text-decoration:none}.detour .meta{color:#b8ccca;font-size:.85rem}.detour .article a:not(.cta),.detour .tile a{color:#9de4db;text-decoration:underline;text-decoration-thickness:2px;text-underline-offset:3px;font-weight:600}.detour .article a[href^="https://"]:not(.cta){color:#f6ce8b}.detour .article a:hover,.detour .tile a:hover{text-decoration-thickness:3px}.detour a:focus-visible{outline:2px solid #fff5df;outline-offset:4px;border-radius:2px}.detour .article ol{padding-inline-start:1.8rem;margin:1rem 0;line-height:1.75}.detour .article li{padding-inline-start:.3rem;margin-bottom:.65rem}.detour .article ol li::marker{color:#e6bf81;font-weight:700}.detour .article h2{text-transform:none}';
const shell=(title,desc,url,body,schema='')=>'<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+esc(title)+'</title><meta name="description" content="'+esc(desc)+'"><link rel="canonical" href="'+base+url+'"><meta property="og:title" content="'+esc(title)+'"><meta property="og:description" content="'+esc(desc)+'"><meta property="og:url" content="'+base+url+'"><link rel="stylesheet" href="/styles.css"><style>'+css+'</style>'+schema+'</head><body class="detour">'+nav+'<main>'+body+'</main><footer><a href="/">Out &amp; About DFW</a> · <a href="/how-it-works.html">How It Works</a> · <a href="/changelog.html">Changelog</a></footer></body></html>';
const tile=p=>'<article class="tile"><div class="kicker">'+esc(p.series)+'</div><h2><a href="'+href(p)+'">'+esc(p.title)+'</a></h2><p>'+esc(p.description)+'</p><p class="meta">'+esc(p.date)+'</p><a href="'+href(p)+'">Read the story →</a></article>';
function write(url,html){const dir=path.join(root,url);fs.mkdirSync(dir,{recursive:true});fs.writeFileSync(path.join(dir,'index.html'),html)}
write('/blog/',shell('The Detour | Out & About DFW','Local stories, hidden places and unexpected experiences across Dallas–Fort Worth.','/blog/','<p class="kicker">An Out &amp; About DFW publication</p><h1>THE DETOUR.</h1><p class="deck">Life happens beyond your usual route. Local stories. Hidden places. Unexpected experiences.</p><a class="cta" href="/events.html">Find something to do →</a><div class="grid">'+sorted.map(tile).join('')+'</div>'));
for(const p of sorted){const schema={'@context':'https://schema.org','@type':'BlogPosting',headline:p.title,description:p.description,datePublished:p.date,dateModified:p.dateModified||p.date,author:authorList,publisher:{'@type':'Organization',name:'Out & About DFW'},mainEntityOfPage:base+href(p)};const body='<article class="article"><a href="/blog/">← The Detour</a><p class="kicker">'+esc(p.series)+'</p><h1>'+esc(p.title)+'</h1><p class="deck">'+esc(p.description)+'</p><p class="meta">By <a href="/about/#justin-liles">Justin Liles</a> and <a href="/about/#nayra-salamanca">Nayra Salamanca</a> · '+esc(p.date)+'</p>'+p.sections.map(s=>'<section><h2>'+esc(s.heading)+'</h2>'+s.paragraphs.map(x=>renderParagraph(x,p)).join('')+'</section>').join('')+continuation(p)+relevantEvents(p)+'<section class="sources"><h2>Plan your outing</h2><p>Check opening hours, prices and admission directly with each venue.</p><ul>'+p.sources.map(s=>'<li><a href="'+esc(s.url)+'" rel="noopener noreferrer">'+esc(s.name)+'</a></li>').join('')+'</ul><a class="cta" href="/events.html">Explore this week’s events →</a></section></article><h2>More from The Detour</h2><div class="grid">'+sorted.filter(q=>q.slug!==p.slug).slice(0,3).map(tile).join('')+'</div>';write(href(p),shell(p.title+' | The Detour',p.description,href(p),body,'<script type="application/ld+json">'+JSON.stringify(schema).replace(/</g,'\\u003c')+'</script>'))}
linkEventsBack();
const indexPath=path.join(root,'index.html');let index=fs.readFileSync(indexPath,'utf8');const teasers='<section class="wrap home-section" id="detour-editorial"><div class="home-heading"><div><p class="change-eyebrow">THE DETOUR · LOCAL STORIES</p><h2>Beyond the usual route.</h2></div><a href="/blog/">Read The Detour →</a></div><div class="home-grid">'+sorted.slice(0,3).map(p=>'<article class="home-pick"><p class="change-eyebrow">'+esc(p.series)+'</p><h3><a href="'+href(p)+'">'+esc(p.title)+'</a></h3><p>'+esc(p.description)+'</p><a href="'+href(p)+'">Read the story →</a></article>').join('')+'</div></section>';index=index.replace(/<!-- detour-start -->[\s\S]*?<!-- detour-end -->/,'');index=index.replace('</main>','<!-- detour-start -->'+teasers+'<!-- detour-end --></main>');fs.writeFileSync(indexPath,index);
const sitemapPath=path.join(root,'sitemap.xml');let sitemap=fs.readFileSync(sitemapPath,'utf8');sitemap=sitemap.replace(/<url><loc>https:\/\/dfwdaily\.midnightmeta\.dev\/blog\/[^<]*<\/loc><\/url>\s*/g,'');sitemap=sitemap.replace('</urlset>',['/blog/',...sorted.map(href)].map(u=>'<url><loc>'+base+u+'</loc></url>').join('\n')+'\n</urlset>');fs.writeFileSync(sitemapPath,sitemap);console.log('Detour: '+posts.length+' articles generated');
