'use strict';
// Candidate-only parser for the publisher's full public calendar. Do not
// promote a row to an event without a separately checked original source.
function decode(s='') {
  return s.replace(/&(?:amp|quot|apos|lt|gt|#39|#x27|#8217|#8211|#160);/g, e => ({'&amp;':'&','&quot;':'"','&apos;':"'",'&lt;':'<','&gt;':'>','&#39;':"'",'&#x27;':"'",'&#8217;':'’','&#8211;':'–','&#160;':' '})[e])
    .replace(/&#(\d+);/g,(_,n)=>String.fromCodePoint(Number(n)));
}
function parseAreaInsider(html, from, to) {
  const results=[],seen=new Set();
  for(const m of html.matchAll(/<li class="ev\s[^>]*>[\s\S]*?<\/li>/g)){
    const row=m[0],a=Object.fromEntries([...row.matchAll(/\b(data-[\w-]+)="([^"]*)"/g)].map(x=>[x[1],decode(x[2])]));
    const title=row.match(/class="ev-title" href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/);
    if(!title||!a['data-d']||!a['data-id']||a['data-d']<from||a['data-d']>to) continue;
    const date=a['data-d'],time=a['data-t']||null,sourceUrl=decode(title[1]), venue=a['data-w']||'';
    if(!/^https?:\/\//i.test(sourceUrl))continue;
    const key=[date,time,venue,sourceUrl,a['data-id']].join('|');
    if(seen.has(key))continue;seen.add(key);
    results.push({publisher:'DFW Area Insider',publisherID:a['data-id'],candidateOnly:true,date,time,title:decode(title[2].replace(/<[^>]*>/g,'')),venue,sourceUrl, discoveryUrl:'https://dfwareainsider.com/ics.php?k='+encodeURIComponent(a['data-id'])});
  }
  return results;
}
module.exports={parseAreaInsider};
if(require.main===module){
 const fs=require('node:fs');
 const [path,from,to=from]=process.argv.slice(2);
 if(!path||!from)throw Error('Usage: node extract-area-insider.cjs downloaded-full-calendar.html YYYY-MM-DD [YYYY-MM-DD]');
 process.stdout.write(JSON.stringify(parseAreaInsider(fs.readFileSync(path,'utf8'),from,to),null,2)+'\n');
}
