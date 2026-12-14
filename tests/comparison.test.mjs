import test from 'node:test';
import assert from 'node:assert/strict';
import {score,profiles} from '../dist/client/match.mjs';
import {matchComparison,profileComparison,criteria} from '../dist/client/comparison.mjs';
import {comparisonView} from '../dist/client/comparison-view.mjs';

const roster=['a','b','c','d'],teams=['A','A','B','B'];
function fixture(created=1,n=48){
  const points=Array.from({length:n},(_,i)=>{
    const actor=i%4,server=(actor+2)%4,start=i*4,t=start+3;
    return {start,t,actor,server,kind:'winner',serve:1,win:teams[actor],confirmed:true,
      shots:[{t:start,i:server,stroke:'Aufschlag'},{t:t-1,i:actor,stroke:'Return'}]};
  });
  return {version:1,duration:n*4,roster,teams,id:'m'+created,created,final:true,points};
}
const update=(p,kind)=>Object.assign(p,{kind,by:kind==='forced'?p.server:null,win:kind==='winner'?teams[p.actor]:teams[p.server]});
const result=log=>score(log,log.duration);
const match=log=>matchComparison(result(log));
const winners=(model,key)=>model.rows.find(row=>row.key===key).leaders;

test('Five independent rows. Pressure is credited to the preceding opponent once',()=>{
 const log=fixture();
 update(log.points[0],'forced');update(log.points[4],'unforced');
 const m=match(log);
 assert.deepEqual(criteria.map(r=>r.key),['winner','created','ue','serve','spread']);
 assert.equal(m.columns[0].cells.winner.value,10);
 assert.equal(m.columns[2].cells.created.value,1);
 assert.equal(m.columns[0].cells.ue.value,4.2); // 1 / 24
 assert.equal(m.columns[2].cells.serve.value,16.7); // 2 / 12
 assert.deepEqual(winners(m,'ue'),[1,2,3]);
 assert.deepEqual(winners(m,'created'),[2]);
 assert.deepEqual(winners(m,'winner'),[1,2,3]);
 assert.deepEqual(winners(m,'serve'),[2]);
});
test('Uniform values receive no best mark and numeric zero remains distinct from missing',()=>{
 const m=match(fixture());
 assert.ok(m.rows.every(row=>!row.leaders.length));
 assert.equal(m.columns[0].cells.ue.value,0);
 assert.equal(m.columns[0].cells.spread.value,0);
 const empty=profileComparison(new Map(),roster);
 assert.ok(empty.columns.every(p=>Object.values(p.cells).every(c=>c.value===null)));
 assert.ok(empty.rows.every(row=>!row.leaders.length));
});
test('Low sample sizes, partial shot coverage and unknown server suppress relevant bests',()=>{
 const short=fixture(1,24);update(short.points[0],'unforced');
 const s=match(short);
 assert.deepEqual(winners(s,'ue'),[]);assert.deepEqual(winners(s,'serve'),[]);
 assert.equal(s.columns[0].cells.spread.value,null);
 const log=fixture();update(log.points[0],'unforced');
 delete log.points[0].shots;delete log.points[0].server;
 const m=match(log);
 assert.equal(m.columns[0].cells.ue.count,0);
 assert.equal(m.columns[0].cells.ue.errors,1);
 assert.equal(m.columns[0].cells.ue.total,23);
 assert.equal(m.columns[0].cells.ue.partial,true);
 assert.deepEqual(winners(m,'ue'),[]);assert.deepEqual(winners(m,'serve'),[]);
 for(const p of log.points)delete p.shots;
 assert.equal(match(log).columns[0].cells.ue.value,null);
});
test('Double faults affect serve success and decisions but never the actual-contact UE rate',()=>{
 const log=fixture();const p=log.points[0];
 Object.assign(p,{start:null,actor:p.server,serve:2,kind:'double',shots:null});
 const m=match(log);
 assert.equal(m.columns[2].cells.serve.total,12);
 assert.equal(m.columns[2].cells.serve.count,0);
 assert.equal(m.columns[2].cells.ue.total,23);
 assert.equal(m.columns[2].cells.ue.partial,false);
 assert.equal(m.columns[2].cells.ue.value,0);
});
test('Match consistency uses equally sized thirds and the same formula as the score',()=>{
 const log=fixture();
 for(let i=0;i<16;i+=4)update(log.points[i],'unforced');
 const r=result(log);
 assert.deepEqual(r.players[0].phaseScores,[33.3,66.7,66.7]);
 assert.equal(match(log).columns[0].cells.spread.value,15.7);
 assert.deepEqual(winners(match(log),'spread'),[1,2,3]);
 const shifts=log.points.map(p=>({...p,start:p.start+10,t:p.t+10,shots:p.shots.map(s=>({...s,t:s.t+10}))}));
 assert.deepEqual(match({...log,duration:log.duration+10,points:shifts}),match(log));
});
test('Profile rates pool unequal matches by player ID and ignore duplicate IDs and drafts',()=>{
 const a=fixture(1),b=fixture(2,96),c=fixture(3);
 b.roster=['b','a','c','d'];
 for(let i=1;i<96;i+=4)update(b.points[i],'unforced');
 const all=profiles([b,a,b,{...c,final:false}]);
 const model=profileComparison(all,roster);
 const x=model.columns[0];
 assert.equal(x.games,2);
 assert.equal(x.cells.winner.value,8.3); // 12 / 144
 assert.equal(x.cells.ue.value,33.3); // 24 / 72
 assert.equal(x.cells.spread.value,null);
 assert.equal(model.columns[1].cells.ue.value,0);
 assert.equal(model.columns[2].cells.serve.total,36);
 assert.ok(profileComparison(profiles([a,b,c]),roster).columns[0].cells.spread.value>0);
});
test('The comparison renders every player in a single table even before the first score',()=>{
 for(const data of [profileComparison(new Map(),roster),match(fixture())]){
   const html=comparisonView(data,['A','B','C','D'],0);
   assert.equal((html.match(/scope="row"/g)||[]).length,5);
   assert.equal((html.match(/aria-label="Details für /g)||[]).length,4);
   assert.equal((html.match(/<td /g)||[]).length,20);
   assert.doesNotMatch(html,/NaN|undefined|Infinity/);
 }
});
