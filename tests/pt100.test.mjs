import {test} from 'node:test';
import assert from 'node:assert/strict';
import {contactCues} from '../dist/client/cues.mjs';
import {parseYouTube,guestSummary} from '../dist/client/youtube.mjs';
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
test('Parse single YouTube videos and strip sharing parameters',()=>{
  const id='-_JUmbgcOlU';
  for(const s of ['youtu.be/'+id,'https://www.youtube.com/watch?v='+id,'https://m.youtube.com/shorts/'+id,'youtube.com/live/'+id,'https://www.youtube-nocookie.com/embed/'+id])
    assert.equal(parseYouTube(s).id,id);
  const x=parseYouTube('https://youtu.be/'+id+'?si=discard&t=1m53s');
  assert.equal(x.watch,'https://www.youtube.com/watch?v='+id+'&t=113s');
  assert.equal(x.embed,'https://www.youtube-nocookie.com/embed/'+id+'?playsinline=1&start=113');
});
test('Reject third-party hosts, bad schemes, playlists and malformed IDs',()=>{
  for(const url of ['https://youtube.com.invalid/watch?v=-_JUmbgcOlU','file://youtube.com/watch?v=-_JUmbgcOlU','https://foo@youtu.be/-_JUmbgcOlU','youtube.com/playlist?list=x','youtu.be/a','youtu.be/abcd?x=3','javascript:alert(1)'])
    assert.equal(parseYouTube(url),null);
});
test('Guest match books pressure and error exactly once, doubles separate',()=>{
  const r=guestSummary([{actor:0,kind:'winner'},{actor:1,kind:'unforced'},{actor:2,kind:'forced',by:0},{actor:3,kind:'double'}]);
  assert.deepEqual(r.team,[3,1]);assert.equal(r.players[0].created,1);assert.equal(r.players[2].forced,1);
  assert.equal(r.players[3].unforced,0);assert.equal(r.players[3].double,1);
  assert.throws(()=>guestSummary([{actor:0,kind:'forced',by:1}]));
  assert.throws(()=>guestSummary([{actor:0,kind:'pause'}]));
});
