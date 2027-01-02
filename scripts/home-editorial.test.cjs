const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),cp=require('node:child_process');
const root=path.resolve(__dirname,'..'),{badge}=require('../family-picks.js');
test('shortlist hides unknown age signals, but preserves safety, score and sentence case',()=>{
 const e={title:'Concert',url:'https://example.org/event',start:'2027-01-02T17:00:00-06:00',end:'2027-01-02T19:00:00-06:00',description:'Concert.'};
 assert.equal(badge(e,false,true),'');
 assert.match(badge(e,true),/Kids Score: not rated/);
 assert.match(badge({...e,description:'Adults only.'},false,true),/Adults only/);
 assert.match(badge({...e,title:'Robotics workshop',description:'Hands-on robotics workshop for ages 8–12.',price:'Free'},false,true),/Kids Score <b>/);
 assert.match(badge({...e,title:'Robotics workshop',description:'Hands-on robotics workshop for ages 8–12.',price:'Free'},false,true),/family-why">A hands-on building/);
});
test('shortlist cutoff, linked ItemList, free offer and no invented price or availability',t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'dfw-home-qa-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 for(const n of ['scripts','data','assets','index.html','events.html','family-picks.js','saved-plans.js','event-share.js'])fs.cpSync(path.join(root,n),path.join(dir,n),{recursive:true});
 const e={title:'Verified music show',category:'Music',venue:'Example Venue',address:'1 Main Street, Dallas, TX',area:'Dallas',price:'Free',url:'https://example.org/event',featured:true,start:'2027-01-02T11:00:00-06:00',end:'2027-01-02T13:00:00-06:00',description:'A concert.'};
 const rows=[{...e,id:'upcoming'},{...e,id:'already-started',title:'Earlier concert',start:'2027-01-02T08:00:00-06:00',end:'2027-01-02T12:00:00-06:00'},{...e,id:'expired',title:'Past hike',start:'2027-01-01T08:30:00-06:00',end:'2027-01-01T16:00:00-06:00'},{...e,id:'unverified-price',title:'Other concert',price:'From $16; fees vary',start:'2027-01-03T11:00:00-06:00',end:'2027-01-03T13:00:00-06:00'},{...e,id:'unknown-end',title:'Unknown end',endTBD:true,end:undefined,start:'2027-01-04T11:00:00-06:00'}];
 fs.writeFileSync(path.join(dir,'data/events.json'),JSON.stringify(rows));
 cp.execFileSync(process.execPath,['scripts/build-event-pages.cjs'],{cwd:dir,env:{...process.env,DFW_BUILD_NOW:'2027-01-02T15:00:00Z'}});
 const html=fs.readFileSync(path.join(dir,'index.html'),'utf8');
 const json=JSON.parse(html.match(/id="weekend-itemlist" type="application\/ld\+json">([^<]+)<\/script>/)[1]);
 assert.deepEqual(json.itemListElement.map(x=>x.url.split('/').pop()),['upcoming','unverified-price','unknown-end']);assert.doesNotMatch(html,/Kids Score: not rated|>Illustration</);
 const get=id=>JSON.parse(fs.readFileSync(path.join(dir,'event',id+'.html'),'utf8').match(/<script type="application\/ld\+json">([^<]+)<\/script>/)[1]);
 assert.equal(get('upcoming').offers.price,0);assert.equal(get('upcoming').offers.availability,undefined);assert.equal(get('unverified-price').offers,undefined);assert.equal(get('unknown-end').endDate,undefined);
});
test('mobile header keeps organizer access inside Menu, not another action',()=>{
 const build=require('./build-mobile-navigation.cjs');const html=build('<html><head></head><body><header class="top"><nav class="site-nav"></nav></header><footer></footer></body></html>','index.html');
 assert.doesNotMatch(html,/class="dfw-phone-submit"/);assert.match(html,/dfw-phone-organizers[\s\S]*?Submit your event/);assert.match(html,/Main mobile navigation/);
});
