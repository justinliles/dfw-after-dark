const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const child=require('node:child_process');
const path=require('node:path');
const os=require('node:os');
const share=require('../event-share.js');
const id='dallas-kwp-flamenco-2026-12-19';
const title='Christmas Villancicos with Flamenco Fever';
const url='https://dfwdaily.midnightmeta.dev/event/'+id;
test('native share receives the event title and exact clean URL', async()=>{
 let payload;const action=await share.shareEvent({share: x=>{payload=x;}},id,title);
 assert.deepEqual(payload,{title,url});assert.deepEqual(action,{kind:'shared',url});
});
test('cancel is quiet, never copying instead',async()=>{
 let copied=false;
 const action=await share.shareEvent({share:()=>Promise.reject({name:'AbortError'}),clipboard:{writeText(){copied=true;}}},id,title);
 assert.equal(copied,false); assert.deepEqual(action,{kind:'cancelled'});
});
test('absent/unsupported native share copies; denied clipboard returns exact manual URL',async()=>{
 let copy;
 const blocked={share:()=>Promise.reject({name:'NotAllowedError'}),clipboard:{writeText(v){copy=v;}}};
 assert.deepEqual(await share.shareEvent(blocked,id,title),{kind:'copied',url});assert.equal(copy,url);
 assert.deepEqual(await share.shareEvent({clipboard:{writeText(){copy='copy-only'}}},id,title),{kind:'copied',url});
 assert.equal(copy,'copy-only');
 assert.deepEqual(await share.shareEvent({clipboard:{writeText:()=>Promise.reject(Error('denied'))}},id,title),{kind:'manual',url});
});
test('only local event paths can share; share button text and labels are escaped',()=>{
 assert.equal(share.eventPath('https://elsewhere.example'),null);
 assert.equal(share.button({id:'../bad',title:'bad'}),'');
 assert.match(share.button({id,title:'"A&B<"'}),/aria-label="Share &quot;A&amp;B&lt;&quot;"/);
});
test('built event markup has canonical share, initial social metadata, image fallback and site guide',()=>{
 const sandbox=fs.mkdtempSync(path.join(os.tmpdir(),'dfw-share-test-'));
 try {
  for(const file of ['scripts/build-event-pages.cjs','family-picks.js','saved-plans.js','event-share.js','index.html','events.html','data/events.json']) {fs.mkdirSync(path.dirname(path.join(sandbox,file)),{recursive:true});fs.copyFileSync(path.join(__dirname,'..',file),path.join(sandbox,file));}
  const sample=JSON.parse(fs.readFileSync(path.join(__dirname,'fixtures/event-share.json')));
  assert.ok(sample); assert.equal(sample.image,undefined); assert.equal(sample.timeTBD,true);
  fs.writeFileSync(path.join(sandbox,'data/events.json'),JSON.stringify([sample,{...sample,id:'test-unknown',title:'Plain Neighborhood Gathering',category:'Other',timeTBD:false,endTBD:false,start:'2026-12-19T12:00:00-06:00',end:'2026-12-19T14:00:00-06:00'}]));
  child.execFileSync(process.execPath,['scripts/build-event-pages.cjs'],{cwd:sandbox,env:{...process.env,DFW_BUILD_NOW:'2026-12-17T15:00:00Z'}});
  const page=fs.readFileSync(path.join(sandbox,'event',id+'.html'),'utf8');
  const html=fs.readFileSync(path.join(sandbox,'events.html'),'utf8');
  const generic=fs.readFileSync(path.join(sandbox,'event','test-unknown.html'),'utf8');
  assert.ok(page.includes('<link rel="canonical" href="'+url+'">'));
  assert.ok(page.includes('<meta property="og:url" content="'+url+'">'));
  assert.match(page,/<meta property="og:title" content="Christmas Villancicos with Flamenco Fever/);
  assert.match(page,/<meta property="og:image" content="https:\/\/dfwdaily\.midnightmeta\.dev\/assets\/event-share\/dfw-music-v1\.jpg">/);
  assert.match(page,/<meta name="twitter:card" content="summary_large_image">/);
  assert.match(page,/<meta property="og:image:type" content="image\/jpeg">/);
  assert.match(page,/<meta property="og:image:width" content="1200">/);
  assert.match(page,/<meta property="og:image:height" content="630">/);
  assert.match(page,/<meta property="og:image:alt" content="Out &amp; About DFW event guide/);
  assert.ok(page.includes('data-event-share="'+id+'"'));assert.ok(html.includes('href="/event/'+id+'"')); assert.ok(!html.includes('data-event-share="'+id+'"'));
  assert.match(generic,/dfw-weekend-v1\.jpg/);
  assert.match(page,/Time varies by source; check with organizer/);
  assert.doesNotMatch(page,/"@type":"Event"|12:00 PM|11:59 PM/);
  assert.match(generic,/"@type":"Event"/);
  for(const kind of ['music','market','stage','weekend']){
   const jpg=fs.readFileSync(path.join(__dirname,'..','assets','event-share','dfw-'+kind+'-v1.jpg'));
   assert.ok(jpg.length>10000&&jpg.length<300000);
   assert.deepEqual([...jpg.subarray(0,2)],[255,216]);assert.deepEqual([...jpg.subarray(-2)],[255,217]);
   const start=jpg.indexOf(Buffer.from([255,192]));assert.ok(start>2);
   assert.equal(jpg.readUInt16BE(start+5),630);assert.equal(jpg.readUInt16BE(start+7),1200);
  }
  assert.match(fs.readFileSync(path.join(__dirname,'../app.js'),'utf8'),/DFWShare\.button\(e\)/);
  assert.match(fs.readFileSync(path.join(__dirname,'../how-it-works.html'),'utf8'),/Send a specific event/);
 } finally {fs.rmSync(sandbox,{recursive:true,force:true});}
});
