import test from 'node:test';
import assert from 'node:assert/strict';
import {score,reconcile,validate,checkFinal} from '../dist/client/match.mjs';
import {groupCues,reviewGaps} from '../dist/client/audit.mjs';
import {importReview} from '../dist/client/protocol.mjs';
import fs from 'node:fs';
import vm from 'node:vm';
const source=fs.readFileSync(new URL('../dist/client/stadium.js',import.meta.url),'utf8');
const {camera}=vm.runInNewContext(source+'\ncourtStudio;');
const teams=['A','A','B','B'],roster=['p','q','r','s'];
const full={teams,roster,duration:150,version:1,points:Array.from({length:24},(_,j)=>({
  start:6*j+1,t:6*j+4,actor:j%4,kind:'winner',serve:1,win:teams[j%4],confirmed:true
}))};
const audit={mode:'counts',A:12,B:12,order:'AABB'.repeat(6)};
test('Even eligible matches need a complete review or an independent tally to close',()=>{
 assert.equal(score(full,150).eligible,true);
 assert.throws(()=>checkFinal(full));assert.throws(()=>checkFinal({...full,audit:{mode:'review',checked:false}}));
 checkFinal({...full,audit});checkFinal({...full,audit:{mode:'review',checked:true}});
 assert.throws(()=>checkFinal({...full,points:full.points.slice(1),audit}));
 assert.throws(()=>checkFinal({...full,audit:{mode:'counts',A:11,B:13}}));
 assert.throws(()=>checkFinal({...full,audit:{mode:'counts',A:'12',B:12}}));
 assert.throws(()=>checkFinal({...full,audit:{...audit,order:'AB'}}));
 assert.throws(()=>checkFinal({...full,audit:{mode:'review',checked:true},points:full.points.slice(0,19)}));
});
test('Two incorrect team awards can cancel in the total but not in an independent point sequence',()=>{
 const swapped=full.points.slice();[swapped[0],swapped[2]]=[swapped[2],swapped[0]];
 assert.equal(reconcile(swapped,{mode:'counts',A:12,B:12}).ok,true);
 assert.match(reconcile(swapped,audit).reason,/Punkt 1$/);
 assert.throws(()=>validate({...full,final:true,audit:{...audit,order:'ABAB'.repeat(6)}},150));
});
test('Cues inside confirmed play never inflate remaining hints or suppress silent gaps',()=>{
 const points=[full.points[0],{kind:'double',t:6,serve:2,server:2,actor:2,win:'A',confirmed:true},full.points[1]];
 const log={...full,points,duration:12};
 const gaps=reviewGaps(log,[0,1,2.4,4,4.2,4.4,6,7,10].map(t=>({t,i:1})));
 assert.deepEqual(gaps.map(g=>[g.from,g.to,g.cues.length]),[[0,1,1],[4,6,1],[6,7,0],[10,12,0]]);
 assert.equal(gaps[1].cues[0].count,2);
 assert.equal(gaps.reduce((s,g)=>s+g.to-g.from,0)+score(log,12).live,12);
 assert.deepEqual(reviewGaps({duration:12,points:[]}),[{from:0,to:12,cues:[]}]);
});
test('Repeated same-player proposals group only for review, never across opponents',()=>{
 const hints=[{i:0,t:2.42},{i:0,t:2.73,high:true},{i:1,t:2.74},{i:0,t:2.75}];
 const groups=groupCues(hints);assert.equal(groups.length,3);assert.equal(groups[0].count,2);
 assert.equal(groups[0].high,true);assert.equal(hints[0].high,undefined);
});
test('A return belongs to the receiving team and second contact',()=>{
 const p={...full.points[0],server:1,stroke:'Return'};
 assert.throws(()=>validate({...full,points:[p]},150));
 assert.throws(()=>validate({...full,points:[{...p,stroke:'Volley',shots:[
  {i:1,t:1,stroke:'Aufschlag'},{i:3,t:1.5,stroke:'Volley'},{i:0,t:2,stroke:'Return'},{i:3,t:3,stroke:'Volley'},{i:0,t:4,stroke:'Volley'}]}]},150));
});
test('Import rejects a different recording even with the same job ID, and clears approval',()=>{
 const dest={duration:150,roster,id:'same',videoKey:'k'};
 assert.throws(()=>importReview({...full,id:'same',videoKey:'other'},dest));
 const log=importReview({...full,id:'same',final:true,played:42,audit,videoKey:'k'},dest);
 assert.equal(log.final,false);assert.equal(log.audit,undefined);assert.equal(log.played,42);
});
test('Deterministic generated logs conserve team points, penalty attribution and active time',()=>{
 let seed=12345678;
 const draw=n=>{seed=(1664525*seed+1013904223)>>>0;return Math.floor(n*seed/4294967296)};
 for(let round=0;round<100;round++){
   const points=[],wins=[0,0],net=[0,0,0,0];let live=0;
   for(let j=0;j<100;j++){
     const kind=['winner','forced','unforced','double','unknown'][draw(5)];
     const actor=draw(4),by=(actor<2?2:0)+draw(2),win=kind==='winner'?teams[actor]:teams[by];
     const p={confirmed:true,kind,actor:kind==='unknown'?null:actor,start:j*5+1,t:j*5+4,serve:1+draw(2),win};
     if(kind==='forced'){p.by=by;net[by]++}
     if(kind==='double'){p.server=actor;p.start=null;p.serve=2}
     else live+=3;
     if(kind==='winner')net[actor]++;
     if(kind==='double'||kind==='unforced')net[actor]--;
     wins[win==='A'?0:1]++;points.push(p);
   }
   const r=score({...full,duration:500,points},500);
   assert.deepEqual([r.teams.A.won,r.teams.B.won],wins);
   assert.deepEqual(r.players.map(p=>p.net),net);
   assert.equal(r.live,live);
   for(const t of Object.values(r.teams))assert.equal(t.won,t.winner+t.created+t.gifts+t.double+t.unknown);
 }
});
test('The court stays in frame on phone and desktop throughout rotation and zoom',()=>{
 for(const [w,h] of [[350,230],[390,400],[840,625],[980,484]])for(let k=0;k<=100;k++)for(let turn=0;turn<360;turn+=30){
  const cam=camera(w,h,k/100,turn);
  for(const x of [-5,5])for(const z of [-10,10])for(const y of [-.38,4]){
   const [u,v]=cam.project([x,z,y]);
   assert.ok(u>0&&u<w&&v>0&&v<h);
  }
 }
});
