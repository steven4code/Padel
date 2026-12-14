import test from 'node:test';
import assert from 'node:assert/strict';
import {validate,score,profiles,expected} from '../dist/client/match.mjs';
import {liveView,observations} from '../dist/client/live.mjs';
import {activity,suggestions} from '../dist/client/signals.mjs';
import {contacts} from '../dist/client/ball.mjs';
const point=(p={})=>({confirmed:true,serve:1,win:'A',kind:'winner',actor:0,start:1,t:5,...p});
const log=(points,extras={})=>({version:1,duration:100,roster:['p','q','r','s'],teams:['A','A','B','B'],points,...extras});
const rated=(created=1,reverse=false)=>log(Array.from({length:24},(_,i)=>{
 const actor=i%4,good=reverse?actor!==0:actor===0;
 return point({start:3*i,t:3*i+2,server:0,actor,kind:good?'winner':'unforced',win:(actor<2)===good?'A':'B'});
}),{id:'m'+created,created,final:true});
const shot=(t,i,stroke)=>({t,i,stroke});
test('Pressure is attributed once. A forced error does not cost another point',()=>{
 const r=score(log([point({actor:2,by:0,kind:'forced',shots:[shot(1,0,'Aufschlag'),shot(3,2,'Return')]})]),100);
 assert.equal(r.players[0].created,1);assert.equal(r.players[2].forced,1);assert.equal(r.players[2].decisions,0);
 assert.equal(r.players[0].shots.Aufschlag.pressure,1);assert.equal(r.teams.A.won,1);
 assert.equal(r.players[2].involvement,1);assert.equal(r.players[0].involvement,null);
});
test('Separate double fault, no rally time, contacts or UE denominator',()=>{
 const r=score(log([point({kind:'double',actor:2,server:2,start:null,serve:2})]),100);
 assert.equal(r.live,0);assert.equal(r.players[2].ueRate,null);assert.equal(r.players[2].unforced,0);
 assert.equal(r.players[2].net,-1);assert.equal(r.teams.A.double,1);assert.equal(r.players[2].serveRate,0);
});
test('Unknown outcome source affects scoreboard only and no unreviewed ranking',()=>{
 const r=score(log([point({kind:'unknown',actor:null})]),100);
 assert.equal(r.teams.A.unknown,1);assert.equal(r.known,0);assert.equal(r.best,null);
 assert.ok(r.players.every(p=>!p.decisions&&p.rating===null));
});
test('No first fault, let, overlapping interval or unsafe measurement allowed',()=>{
 for(const item of [{confirmed:false},{t:101},{phase:'pause'},{phase:'let'},{phase:'fault'},{kind:'fault'},{serve:0},{fault:0},{kind:'unforced',actor:2,stroke:'Aufschlag'},{kind:'double',serve:2,start:null},{kind:'forced',by:2},{speed:150,method:'pixels'},{flaw:'Schlagwahl'},{t:1},{start:null},{actor:'0'}])
   assert.throws(()=>validate(log([point(item)]),100),JSON.stringify(item));
 assert.throws(()=>validate(log([point(),point({start:4,t:6})]),100));
});
test('Only complete valid alternating shot lists can supply own-contact UE rates',()=>{
 const shots=[shot(1,2,'Aufschlag'),shot(2,0,'Return'),shot(4,2,'Volley')];
 const p=point({actor:2,server:2,serve:2,fault:.4,kind:'unforced',shots});
 const r=score(log([p]),100);assert.equal(r.players[2].ueRate,.5);assert.equal(r.players[2].bins[0].n,2);
 for(const bad of [[shots[0]],[...shots,shot(4.5,2,'Volley')],[shots[0],shot(3,0,'Aufschlag'),shots[2]]])
   assert.throws(()=>score(log([{...p,shots:bad}]),100));
});
test('Tied leaders share rank. Too many open causes suppress the ranking',()=>{
 const m=rated(2,true),r=score(m,100);
 assert.equal(r.best,null);assert.equal(r.players[1].rank,1);assert.equal(r.players[0].rank,4);
 for(const p of m.points.slice(0,5))Object.assign(p,{kind:'unknown',actor:null});
 assert.equal(score(m,100).eligible,false);
});
test('Averages include first match. EWMA is chronological and recalculated after correction',()=>{
 const a=rated(),b=rated(2,true),c=rated(3);
 const p=profiles([c,b,a,c,{...rated(4),final:false}]).get('p');
 assert.equal(p.history.length,3);assert.equal(p.history[0].average,p.history[0].match);
 assert.equal(p.history[1].average,50);assert.equal(p.history[1].form,62.8);
 assert.equal(p.history[2].average,p.sum/3);assert.ok(p.dispersion>0);
 assert.equal(profiles([a,rated(2),c]).get('p').dispersion,0);
 assert.equal(profiles([a,c]).get('p').dispersion,null);
});
test('xP uses only prior matches, correct pairs, distinct games and known servers',()=>{
 const m=rated(3),a=rated(1),b=rated(2);
 assert.equal(expected(m,[a,a,m,rated(4)]),null);
 assert.equal(expected(m,[a,{...b,teams:['A','B','B','A']}]),null);
 const xp=expected(m,[a,b]);assert.equal(xp.A+xp.B,24);
 assert.equal(xp.A,expected(rated(3,true),[a,b]).A);
 assert.equal(expected({...m,points:[point()]},[a,b]),null);
});
const raw=()=>({players:[{}],duration_s:100,calibrated:true,playback_hz:4,
 playback_positions:Array.from({length:400},(_,i)=>[[i/4%4,18]])});
const pose={hz:4,dimensions:[1280,720],frames:Array.from({length:400},()=>[null])};
test('Paused movement and failed first serve leave heat, motion, pose and UE unchanged',()=>{
 const a=raw(),b=raw(),points=[point({start:4,t:8,serve:2,fault:2}),point({start:88,t:92})];
 b.playback_positions.forEach((v,k)=>{if(k<16||k>=32&&k<352||k>=368)v[0]=[9,1]});
 const x=liveView(a,pose,points),y=liveView(b,pose,points);
 assert.deepEqual(x.data.players,y.data.players);
 assert.deepEqual(activity(x.data,x.pose),activity(y.data,y.pose));
 assert.equal(x.data.players[0].visible,8);assert.equal(x.data.playback_positions[32][0],null);
 assert.equal(activity(x.data,x.pose).players[0].metres,7);
 assert.equal(activity(x.data,x.pose).players[0].poseTotal,32);
 const metrics=list=>score(log(list),100).players.map(({incidents,...stats})=>stats);
 assert.deepEqual(metrics(points),metrics(points.map(p=>({...p,serve:1,fault:undefined}))));
});
test('No aggregate without review, fractional boundary clipped, no double faults',()=>{
 const r=observations(raw());assert.equal(r.players[0].visible,0);
 const v=liveView(r,null,[point({start:.1,t:.6}),point({kind:'double',start:null,serve:2,t:1}),point({phase:'pause'})]);
 assert.equal(v.data.players[0].visible,.35);assert.equal(v.data.liveSeconds,.5);
});
test('No phantom contact from ambiguous arm or bright shirt',()=>{
 assert.deepEqual(suggestions({candidates:[0,1].map(i=>({i,t:1,v:4}))},[{t:1}]),[]);
 const j=[];for(const k of [11,12,23,24,15])j[k]=[k%2?480:520,k>=23?550:450,99];
 assert.deepEqual(contacts([[[.5,.5]]],{...pose,frames:[[j]]}),[]);
});

import {videoKey,importReview} from '../dist/client/protocol.mjs';
test('Match a portable review to the same file and remap the four tracks by profile',async()=>{
 const key=await videoKey(new Blob(['first clip']));
 const input=log([point({actor:2,server:0,by:0,kind:'forced',shots:[shot(1,0,'Aufschlag'),shot(3,2,'Return')]})],{videoKey:key});
 const target={duration:100,videoKey:key,roster:['s','r','q','p']};
 const m=importReview(input,target);
 assert.equal(m.points[0].actor,1);assert.equal(m.points[0].by,3);assert.equal(m.points[0].server,3);
 assert.deepEqual(m.teams,['B','B','A','A']);assert.equal(m.points[0].shots[0].i,3);
 const other=await videoKey(new Blob(['other clip']));
 assert.throws(()=>importReview(input,{...target,videoKey:other}));
 assert.throws(()=>importReview(input,{...target,roster:['s','r','p','p']}));
 assert.throws(()=>importReview(input,{...target,duration:97}));
});
test('End of a point and start of next point stay isolated even at the same sample rate',()=>{
 const points=[point({start:0,t:4.01}),point({start:4.02,t:8})];
 const v=liveView(raw(),pose,points);
 assert.notEqual(v.data.ids[16],v.data.ids[17]);
 assert.equal(activity(v.data,v.pose).players[0].seconds,(13+12)/4);
});
test('Result must conserve points across all five causes',()=>{
 const list=[point(),point({start:6,t:7,actor:2,by:0,kind:'forced'}),point({start:8,t:9,actor:3,kind:'unforced'}),
  point({start:null,t:10,actor:2,server:2,serve:2,kind:'double'}),point({start:11,t:12,actor:null,kind:'unknown'})];
 const {teams,players,known}=score(log(list),100);
 assert.deepEqual(teams.A,{won:5,winner:1,created:1,gifts:1,double:1,unknown:1});
 assert.equal(known,4);assert.equal(players.reduce((n,p)=>p.decisions+n,0),4);
});
