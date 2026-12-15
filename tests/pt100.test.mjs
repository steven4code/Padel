import {test} from 'node:test';
import assert from 'node:assert/strict';
import {contactCues} from '../dist/client/cues.mjs';
import {windows,evaluate} from '../tools/tracker100.mjs';

const move=(i,t,v=3,high=false)=>({i,t,v,high});
const cue=(i,t)=>({i,t,gap:.6,ball:[.3,.5]});
test('A close ball requires nearby motion from the same player',()=>{
  const a={candidates:[move(2,1.25,2.2)]};
  const b=contactCues(a,[cue(1,1),cue(2,1),cue(2,2)]);
  assert.deepEqual(b.map(h=>[h.i,h.t]),[[2,1]]);
  assert.deepEqual(contactCues({candidates:[]},[cue(0,0)]),[]);
});
test('Adjacent arm frames and echo from same motion create one suggestion',()=>{
  const a={candidates:[move(0,1.25,5,true),move(0,1.5,7,true)]};
  const hints=contactCues(a,[cue(0,1.25)],[{t:1},{t:1.28}]);
  assert.equal(hints.length,1);assert.equal(hints[0].sound,true);
  assert.deepEqual(hints[0].ball,[.3,.5]);
  assert.equal(contactCues(a,[])[0].t,1.5);
  assert.equal(hints[0].confirmed,undefined);
});
test('Fast responses on opposing side survive suppression and timestamps do not drift',()=>{
  const a={candidates:[move(0,3601,5,true),move(2,3601.5,6,true),move(0,3602.5,3,true)]};
  assert.deepEqual(contactCues(a,[]).map(h=>h.t),[3601,3601.5]);
});
test('Shot windows preserve missing frame IDs, count duplicates once and ignore unknown frames',()=>{
  const truth=windows('file_name;has_shot;category\nframe_000000.PNG;1;Serve\nframe_000001.PNG;1;Serve\nframe_000003.PNG;1;Serve\nframe_000004.PNG;0;0');
  assert.equal(truth.events.length,2);
  assert.deepEqual(evaluate([0,1,2,4].map(f=>({t:f/30})),truth),{tp:1,fp:2,fn:1,precision:33.33,recall:50,f1:40});
});
