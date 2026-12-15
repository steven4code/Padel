// Contact proposals only. Parameters selected on PadelTracker100 v2 FinalM.
// A sound, a near ball or a raised arm alone does not determine the point.
import {suggestions} from './signals.mjs';

export function contactCues(activity,near,audio=[]){
  const moves=[...activity.candidates].sort((a,b)=>a.t-b.t);
  const hits=[],buckets=new Map();
  function nearby(t,r){
    const found=[];
    for(let s=Math.floor(t-r);s<=Math.floor(t+r);s++)
      for(const h of buckets.get(s)||[])if(Math.abs(h.t-t)<=r)found.push(h);
    return found;
  }
  function insert(item){
    hits.push(item);
    const k=Math.floor(item.t);
    if(!buckets.has(k))buckets.set(k,[]);
    buckets.get(k).push(item);
  }
  let start=0;
  for(const h of [...near].sort((a,b)=>a.t-b.t)){
    while(start<moves.length&&moves[start].t<h.t-.28)start++;
    for(let j=start;j<moves.length&&moves[j].t<=h.t+.28;j++){
      if(moves[j].i===h.i&&moves[j].v>=2.2){
        insert({...h,sound:false});
        break;
      }
    }
  }
  if(audio.length){
    for(const cue of suggestions({candidates:moves},audio)){
      if(!cue.sound)continue;
      const close=nearby(cue.t,.45);
      const same=close.find(h=>h.i===cue.i);
      if(same)same.sound=true;
      else if(!close.some(h=>Math.abs(h.t-cue.t)<.25))insert(cue);
    }
  }
  // Prefer peaks over the first arm sample. Suppress duplicate arm-only
  // suggestions around stronger cues, including those from other players.
  for(const m of moves.filter(m=>m.high&&m.v>=4).sort((a,b)=>b.v-a.v)){
    if(!nearby(m.t,.85).some(h=>Math.abs(h.t-m.t)<(m.i===h.i ? .85 : .38)))
      insert({i:m.i,t:m.t,high:true,sound:false});
  }
  return hits.sort((a,b)=>a.t-b.t);
}
