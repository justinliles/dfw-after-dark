const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const crypto=require('node:crypto');
const {execFileSync}=require('node:child_process');
const root=path.resolve(__dirname,'..');
function build(t, transform) {
 const fixture=fs.mkdtempSync(path.join(os.tmpdir(),'dfw-weekend-'));
 t.after(()=>fs.rmSync(fixture,{recursive:true,force:true}));
 for(const name of ['scripts','assets','data','family-picks.js','saved-plans.js','event-share.js','index.html','events.html']) fs.cpSync(path.join(root,name),path.join(fixture,name),{recursive:true});
 const file=path.join(fixture,'data','events.json');
 const frozen=JSON.parse(fs.readFileSync(path.join(root,'scripts','fixtures','weekend-art.json')));
 fs.writeFileSync(file,JSON.stringify(transform?transform(frozen):frozen));
 execFileSync(process.execPath,['scripts/build-event-pages.cjs'],{cwd:fixture,env:{...process.env,DFW_BUILD_NOW:'2026-12-14T16:39:00Z'}});
 const html=fs.readFileSync(path.join(fixture,'index.html'),'utf8');
 assert.equal([...html.matchAll(/<article class="home-pick week-(?:lead|side)"/g)].length,3);
 const photos=[...html.matchAll(/<img src="(\/assets\/weekend-edit\/[^"]+\.webp)"/g)].map(m=>m[1]);
 const hashes=photos.map(photo=>crypto.createHash('sha256').update(fs.readFileSync(path.join(fixture,photo))).digest('hex'));
 assert.equal(new Set(hashes).size, photos.length,'Each visible image is a distinct file, including the discovery tiles');
 return {html,photos};
}
test('current tea, symphony and tenors get distinct event art; Live Jazz keeps the original',t=>{
 const {photos}=build(t);
 assert.deepEqual(photos.map(p=>path.basename(p)),['holiday-tea.webp','orchestral-brass.webp','winter-stage.webp','jazz.webp','cinema.webp','clay.webp','garden.webp']);
});
test('three events in the same lane get a text tile once relevant images run out',t=>{
 const {html,photos}=build(t,events=>events.slice(0,3).map((e,i)=>({...e,featured:true,title:'Jazz recital '+i,category:'Music',start:'2026-12-'+(14+i)+'T23:00:00Z',end:'2026-12-'+(15+i)+'T01:00:00Z',timeTBD:false})));
 assert.equal(photos.length,6);
 assert.equal([...html.matchAll(/class="weekend-art weekend-art-empty"/g)].length,1);
});

test('repeated series across dates never fills multiple Weekend Edit picks',t=>{
 const {html}=build(t,events=>{
  const a=events[0],b=events[1],c=events[2];
  return [{...a,featured:true,title:'Shared Exhibition',venue:'Same Gallery',start:'2026-12-14T19:00:00Z',end:'2026-12-14T23:00:00Z'},{...a,id:'repeat-series-next-day',featured:true,title:' Shared Exhibition ',venue:'Same Gallery',start:'2026-12-15T19:00:00Z',end:'2026-12-15T23:00:00Z'},{...b,featured:true,start:'2026-12-14T20:00:00Z',end:'2026-12-14T23:00:00Z'},{...c,featured:true,start:'2026-12-16T19:00:00Z',end:'2026-12-16T23:00:00Z'}];
 });
 assert.equal([...html.matchAll(/<h3><a[^>]*>\s*Shared Exhibition\s*<\/a><\/h3>/g)].length,1);
});
