const {test} = require('node:test');
const assert = require('node:assert/strict');
const {assess,qualifies,badge} = require('../family-picks.js');
const d={title:'Robot workshop',url:'https://example.com/robot',start:'2026-12-05T11:00:00-06:00',end:'2026-12-05T12:00:00-06:00',price:'Free',description:'Hands-on robotics workshop for ages 8–12.'};
test('separate audience fit from requirements; filter by inclusive age',()=>{
 const r=assess({...d,familyEvidence:{minimumRequired:8}});
 assert.equal(r.score,97); assert.equal(r.rule,'Ages 8+ required');
 assert.equal(qualifies(r,7),false);assert.equal(qualifies(r,8),true);
 assert.equal(qualifies(r,12),true);assert.equal(qualifies(r,13),false);
});
test('verified door policy gets zero; drink policy and child price do not',()=>{
 const r=assess({...d,description:'21+ only. Show starts at 9.'});
 assert.equal(r.score,0);assert.equal(r.rule,'21+ only'); assert.equal(qualifies(r,17),false);
 assert.equal(assess({...d,description:d.description+' Drinks for ages 21 and older.',price:'Children under 3 free'}).rule,'');
});
test('mature descriptor is not an admission rule',()=>{
 const r=assess({...d,title:'Evening comedy',description:'Late-night adult show rated Mature/18+.'});
 assert.equal(r.status,'not-recommended');assert.equal(r.rule,'');assert.equal(r.score,null);
});
test('all ages and unavailable evidence are not a recommendation or zero',()=>{
 assert.equal(assess({...d,title:'Exhibition',description:'All ages welcome.'}).status,'unknown');
 assert.equal(assess({...d,title:'Exhibition',description:'All ages welcome.'}).score,null);
 assert.equal(assess({...d,endTBD:true,timeTBD:true,price:'See organizer'}).score,65);
});
test('missing sources and malicious text cannot create an unsafe link',()=>{
 const row={...d,url:'javascript:alert(1)',familyEvidence:{audienceMin:8,audienceLabel:'<img onerror=alert(1)>'}};
 assert.equal(assess(row).status,'unknown'); assert.doesNotMatch(badge(row,true),/javascript:|<img/);
 assert.match(badge({...row,url:d.url},true),/&lt;img/);
});
test('published duration contributes only when verified and matches Central date',()=>{
 assert.equal(assess(d).score-assess({...d,endTBD:true}).score,10);
});
test('verified all-ages admission is distinct from a narrower age-fit filter',()=>{
 const row={...d,familyEvidence:{allAges:true,ageSource:'https://example.com/age-policy',audienceMin:8,visitorNote:'<script>alert(1)</script>'}};
 const out=badge(row,true);
 assert.match(out,/Best for ages 8\+/); assert.match(out,/All ages welcome/);
 assert.match(out,/https:\/\/example.com\/age-policy/); assert.doesNotMatch(out,/<script>/);
 assert.equal(qualifies(assess(row),6),false);
 assert.doesNotMatch(badge({...row,familyEvidence:{...row.familyEvidence,minimumRequired:8}},true),/All ages welcome/);
});
test('ICE admission does not turn free child tickets or supervision into a minimum',()=>{
 const row=require('../data/events.json').find(e=>e.id==='grapevine-ice-harry-potter-2026');
 const r=assess(row), out=badge(row,true);
 assert.equal(r.status,'recommended');assert.equal(r.rule,'');
 for(const age of [0,3,8,17]) assert.equal(qualifies(r,age),true);
 assert.match(out,/All ages welcome/);assert.match(out,/Ages 3 and (?:under enter free|younger free)/);
 assert.match(out,/(?:Guests under 18 need a paying adult|under 18 must accompany a paying adult)/);assert.match(out,/9°F/);
 assert.doesNotMatch(out,/Age fit not verified/);assert.equal(r.score,69);
 assert.match(out,/20–40 minutes/); assert.match(out,/start time not scored/);
});
test('organizer age source cannot become an unsafe link',()=>{
 const row={...d,familyEvidence:{allAges:true,ageSource:'javascript:alert(1)',admissionNote:'untrusted note'}};
 assert.doesNotMatch(badge(row,true),/All ages welcome|untrusted note|javascript:/);
});

test('maximum score is 100 when every category is confirmed',()=>{
 const row={...d,description:d.description+' Wheelchair accessible; advance registration required.'};
 assert.equal(assess(row).score,100);
});

test('free admission and a required reservation never imply walk-in access',()=>{
 const row=require('../data/events.json').find(e=>e.id==='fort-worth-carter-print-party-2027-01-02');
 const r=assess(row),html=badge(row,true);
 assert.equal(r.status,'recommended');assert.equal(r.min,6);assert.equal(r.max,12);
 assert.match(html,/free with required reservation/);assert.doesNotMatch(html,/walk-in access/);
 assert.match(assess(d).reason,/free admission/);assert.doesNotMatch(assess(d).reason,/walk-in/);
});
