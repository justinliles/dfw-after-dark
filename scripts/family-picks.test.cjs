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
 assert.equal(assess({...d,endTBD:true,timeTBD:true,price:'See organizer'}).score,null);
});
test('missing sources and malicious text cannot create an unsafe link',()=>{
 const row={...d,url:'javascript:alert(1)',familyEvidence:{audienceMin:8,audienceLabel:'<img onerror=alert(1)>'}};
 assert.equal(assess(row).status,'unknown'); assert.doesNotMatch(badge(row,true),/javascript:|<img/);
 assert.match(badge({...row,url:d.url},true),/&lt;img/);
});
test('published duration contributes only when verified and matches Central date',()=>{
 assert.equal(assess(d).score-assess({...d,endTBD:true}).score,10);
});
