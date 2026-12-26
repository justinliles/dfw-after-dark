const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'), path=require('node:path'), os=require('node:os'), cp=require('node:child_process');
test('event URLs survive rollover without advertising expired events or returning fake 200s',()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'dfw-archive-test-'));
 const write=(name,value)=>{const file=path.join(root,name);fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,value);};
 const read=name=>fs.readFileSync(path.join(root,name),'utf8');
 const build=now=>cp.execFileSync(process.execPath,['scripts/build-event-pages.cjs'],{cwd:root,env:{...process.env,DFW_BUILD_NOW:now}});
 try {
  for(const name of ['scripts/build-event-pages.cjs','family-picks.js','saved-plans.js','event-share.js','index.html','events.html']) write(name,fs.readFileSync(path.join(__dirname,'..',name)));
  const fixture=JSON.parse(fs.readFileSync(path.join(__dirname,'fixtures/event-share.json')));
  const id=fixture.id, file='event/'+id+'.html', url='https://dfwdaily.midnightmeta.dev/event/'+id;
  write('data/events.json',JSON.stringify([fixture]));
  const hist=[{type:'added',eventId:id,title:fixture.title,area:fixture.area,url:fixture.url,date:'2026-12-17T15:00:00Z'},{type:'removed',eventId:'already-gone',title:'Historical & event',area:'Dallas',url:'https://example.org/event',date:'2026-12-16T15:00:00Z'},{type:'removed',eventId:'../unsafe',title:'Bad',url:'javascript:alert(1)'},{type:'removed',eventId:'unsafe-link',title:'Unsafe link',url:'javascript:alert(1)'}];
  write('data/changelog.json',JSON.stringify(hist));
  build('2026-12-17T15:00:00Z');
  assert.ok(read(file).includes('href="'+url+'"'));
  assert.doesNotMatch(read(file),/Archived listing/);
  assert.match(read('event/already-gone.html'),/Historical &amp; event/);
  assert.match(read('event/already-gone.html'),/noindex,follow/);
  assert.doesNotMatch(read('event/unsafe-link.html'),/javascript:/);
  assert.equal(fs.existsSync(path.join(root,'unsafe.html')),false);
  assert.ok(read('sitemap.xml').includes(url));
  write('event/unknown.html','not a known published page');
  hist.push({type:'removed',eventId:id,title:fixture.title,area:fixture.area,url:fixture.url,date:'2026-12-22T15:00:00Z'});
  write('data/changelog.json',JSON.stringify(hist));write('data/events.json','[]');
  build('2026-12-22T15:00:00Z');
  assert.match(read(file),/Archived listing/);
  assert.ok(read(file).includes('href="'+url+'"'));
  assert.match(read(file),/not a cancellation notice/);
  assert.doesNotMatch(read(file),/EventScheduled|Official event details/);
  assert.ok(!read('sitemap.xml').includes(url));
  assert.ok(!read('events.html').includes('/event/'+id+'"'));
  assert.equal(fs.existsSync(path.join(root,'event/unknown.html')),false);
  write('data/events.json',JSON.stringify([fixture]));
  build('2026-12-17T15:00:00Z');
  assert.doesNotMatch(read(file),/Archived listing/);
 } finally {fs.rmSync(root,{recursive:true,force:true});}
});
