const test=require('node:test'),assert=require('node:assert/strict');
const {confirmedEvents}=require('./build-new-years-eve.cjs');
const row={id:'test-2026-12-31',title:'Test',area:'Plano',venue:'Venue',address:'Street',start:'2026-12-31T19:00:00-06:00',end:'2027-01-01T01:00:00-06:00',url:'https://example.com/event',newYearEve:{year:2026,kind:'dining'}};
test('seasonal guide accepts only exact NYE records and deduplicates stable IDs',()=>{
 const rows=[row,{...row}, {...row,id:'not-nye',newYearEve:undefined},{...row,id:'next-day',start:'2027-01-01T01:00:00-06:00'},{...row,id:'bad-date',start:'unknown'},{...row,id:'bad-link',url:'javascript:alert(1)'},{...row,id:'sold-out',newYearEve:{year:2026,kind:'dining',status:'sold-out'}}];
 assert.deepEqual(confirmedEvents(rows,new Date('2026-12-25T09:00:00-06:00')).map(e=>e.id),[row.id]);
});
test('cross-midnight events survive until real end, then disappear; guide closes next morning',()=>{
 assert.equal(confirmedEvents([row],new Date('2027-01-01T00:15:00-06:00')).length,1);
 assert.equal(confirmedEvents([row],new Date('2027-01-01T01:01:00-06:00')).length,0);
 assert.equal(confirmedEvents([row],new Date('2027-01-02T00:00:00-06:00')).length,0);
});
