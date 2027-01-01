const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),cp=require('node:child_process');
test('only exact, source-confirmed current ends get visible hours; controls and archived routes stay safe',()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'dfw-end-evidence-'));
 const write=(name,v)=>{const p=path.join(root,name);fs.mkdirSync(path.dirname(p),{recursive:true});fs.writeFileSync(p,v)};
 try {
  for(const p of ['scripts/build-event-pages.cjs','family-picks.js','saved-plans.js','event-share.js','index.html','events.html'])write(p,fs.readFileSync(path.join(__dirname,'..',p)));
  const ev={title:'Synthetic event',venue:'Venue',area:'City',address:'123 Example Street',price:'See organizer',start:'2026-12-29T18:00:00-06:00',end:'2026-12-29T20:00:00-06:00',url:'https://example.org/event',sourceUrl:'https://example.org/event'};
  const rows=[{...ev,id:'verified'}, {...ev,id:'seating'}, {...ev,id:'gallery'}, {...ev,id:'menu'}, {...ev,id:'unknown'}, {...ev,id:'bad-source'}, {...ev,id:'changed-end'}, {...ev,id:'unknown-end',endTBD:true}, {...ev,id:'missing-end',end:undefined,endTBD:true}, {...ev,id:'unknown-start',timeTBD:true}, {...ev,id:'future-proof'}, {...ev,id:'stale-start'}, {...ev,id:'overnight',end:'2026-12-30T02:00:00-06:00'}];
  const proof=e=>({start:e.start,end:e.end,source:e.sourceUrl,checked:'2026-12-29'});
  const evidence=Object.fromEntries(rows.filter(e=>e.id!=='unknown').map(e=>[e.id,proof(e)]));
  for(const k of ['seating','gallery','menu']) evidence[k].kind=k;
  evidence['bad-source'].source='https://example.net/event';evidence['changed-end'].end='2026-12-29T21:00:00-06:00';evidence['future-proof'].checked='2026-12-30';evidence['stale-start'].start='2026-12-29T17:00:00-06:00';
  write('data/events.json',JSON.stringify(rows));write('data/event-time-evidence.json',JSON.stringify(evidence));
  const run=now=>cp.execFileSync(process.execPath,['scripts/build-event-pages.cjs'],{cwd:root,env:{...process.env,DFW_BUILD_NOW:now}});
  const read=id=>fs.readFileSync(path.join(root,'event',id+'.html'),'utf8');
  run('2026-12-29T16:00:00Z');
  assert.match(read('verified'),/Ends 8:00 PM \(Central time\)/);assert.match(read('overnight'),/Ends Wednesday, December 30, 2026 at 2:00 AM \(Central time\)/);
  for(const id of ['unknown','bad-source','changed-end','unknown-end','missing-end','unknown-start','future-proof','stale-start'])assert.doesNotMatch(read(id),/ · Ends /,id);
  for (const [k,label] of [['seating','Seatings through'],['gallery','Gallery hours through'],['menu','Special hours through']]) { assert.ok(read(k).includes(label+' 8:00 PM')); assert.doesNotMatch(read(k),/ · Ends |\"endDate\"/); }
  assert.doesNotMatch(read('unknown-end'),/"endDate"/);assert.doesNotMatch(read('missing-end'),/"endDate"/);assert.match(read('missing-end'),/Official event details/);assert.match(fs.readFileSync(path.join(root,'sitemap.xml'),'utf8'),/event\/missing-end/);assert.doesNotMatch(read('unknown-start'),/"@type":"Event"/);
  run('2026-12-31T16:00:00Z');assert.match(read('verified'),/Archived listing/);assert.doesNotMatch(read('verified'),/ · Ends |EventScheduled|Official event details/);
 }finally{fs.rmSync(root,{recursive:true,force:true})}
});
