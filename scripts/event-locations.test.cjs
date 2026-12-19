const test = require('node:test');
const assert = require('node:assert/strict');
const {countyFor, cityCounts, countyName, northTexasCounties} = require('../locations.js');
const boundaries = require('../data/north-texas-counties.json');
test('official regional county set and North Texas extensions have boundaries',()=>{
 assert.equal(northTexasCounties.length,18);
 assert.deepEqual(Object.keys(boundaries),northTexasCounties);
 assert.equal(countyName('Palo-Pinto'),'Palo Pinto');
});
test('multi-county city events use venue, not city label',()=>{
 assert.equal(countyFor({area:'Dallas',lat:32.788973,lng:-96.801395},boundaries),'Dallas');
 assert.equal(countyFor({area:'Dallas',lat:32.952245,lng:-97.062654},boundaries),'Tarrant');
 assert.equal(countyFor({area:'Frisco'},boundaries),'');
 assert.equal(countyFor({area:'Frisco',county:'Denton'},boundaries),'Denton');
});
test('city totals dedupe identifiers and blank areas',()=>{
 assert.deepEqual(cityCounts([{id:'1',area:'Dallas'},{id:'1',area:'Dallas'},{id:'2',area:' Dallas '},{id:'3',area:'Plano'},{id:'4'}]),[{key:'dallas',name:'Dallas',count:2},{key:'plano',name:'Plano',count:1}]);
});
