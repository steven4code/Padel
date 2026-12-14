// Inputs: normalised MediaPipe joints (per mille, confidence 0..100), metric feet, mono PCM.
const median=a=>a.length?a.sort((x,y)=>x-y)[Math.floor(a.length/2)]:null;
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
function angle(a,b,c){
  if(!a||!b||!c||Math.min(dist(a,b),dist(b,c))<12)return null;
  const d=Math.atan2(a[1]-b[1],a[0]-b[0])-Math.atan2(c[1]-b[1],c[0]-b[0]);
  return Math.round(Math.acos(Math.cos(d))*180/Math.PI);
}
export function activity(data,pose){
  const n=data.players.length,hz=data.playback_hz;
  const candidates=[],positions=data.playback_positions;
  const players=data.players.map((_,i)=>{
    let metres=0,seconds=0,nets=0,frames=0;
    const knees=[],elbows=[],depth=[],samples=[];
    const xy=k=>positions[k]?.[i];
    let last=null;
    for(let k=0;data.calibrated&&k<positions.length;k++){
      const p=xy(k);
      if(!p){last=null;continue}
      if(data.ids&&(data.ids[k-1]!==data.ids[k]||data.ids[k+1]!==data.ids[k])){last=null;continue}
      const triple=[xy(k-1),p,xy(k+1)];
      if(triple.some(q=>!q)||triple.some(q=>dist(q,p)>8/hz+.25)){last=null;continue}
      const now=[0,1].map(j=>median(triple.map(q=>q[j])));
      if(last){
        const d=dist(now,last);
        if(d>0.08)metres+=d;
        seconds+=1/hz;
      }
      last=now;depth.push(now[1]);
      if(Math.abs(now[1]-10)<3)nets++;
    }
    const [w,h]=pose.dimensions;
    for(let k=0;k<pose.frames.length;k++){
      const joints=pose.frames[k]?.[i];
      if(!joints)continue;
      const at=j=>joints[j]?.[2]>=76?[joints[j][0]*w/1000,joints[j][1]*h/1000]:null;
      if(!at(11)||!at(12)||!at(23)||!at(24))continue;
      frames++;
      for(const side of [0,1]){
        const arm=angle(at(11+side),at(13+side),at(15+side));
        const knee=angle(at(23+side),at(25+side),at(27+side));
        if(arm!=null)elbows.push(arm);
        if(knee!=null)knees.push(knee);
        const wrist=at(15+side),shoulder=at(11+side);
        const scale=dist(shoulder,at(23+side));
        if(!wrist||scale<18)continue;
        const rel=[(wrist[0]-shoulder[0])/scale,(wrist[1]-shoulder[1])/scale];
        const prev=samples[side];
        if(prev?.k===k-1&&(!pose.ids||pose.ids[k]===pose.ids[k-1])){
          const v=dist(rel,prev.rel)*pose.hz;
          if(v>=2.2&&v<13)candidates.push({i,t:k/pose.hz,v,high:Math.min(rel[1],prev.rel[1])<-.42});
        }
        samples[side]={k,rel};
      }
    }
    return {metres:seconds>=3?Math.round(metres):null,seconds,net:depth.length?nets/depth.length:null,
      poseFrames:frames,poseTotal:pose.ids?pose.ids.filter(Boolean).length:pose.frames.length,knee:median(knees),elbow:median(elbows)};
  });
  let teams=null;
  if(data.calibrated&&n===4){
    const votes=new Map();
    for(const row of positions){
      if(row.length!==4||row.some(p=>!p||Math.abs(p[1]-10)<.4))continue;
      const key=row.map(p=>(p[1]<10)=== (row[0][1]<10)?'A':'B').join('');
      if(key.split('A').length===3)votes.set(key,(votes.get(key)||0)+1);
    }
    const best=[...votes].sort((a,b)=>b[1]-a[1])[0];
    if(best&&best[1]>=hz*2&&best[1]>=.85*[...votes.values()].reduce((a,b)=>a+b,0))teams=[...best[0]];
  }
  return {teams,players,candidates};
}

// Short, impulsive broadband sounds. They can also be wall or ground impacts.
export function impulses(pcm,rate){
  const step=Math.round(.01*rate),levels=[],out=[];
  for(let i=1;i+step<pcm.length;i+=step){
    let energy=0;
    for(let j=i;j<i+step;j++)energy+=(pcm[j]-pcm[j-1])**2;
    levels.push(10*Math.log10(energy/step+1e-12));
  }
  for(let k=18;k<levels.length-5;k++){
    const gain=levels[k]-median(levels.slice(k-18,k-2));
    if(gain<10||levels[k]<-65||levels[k]<Math.max(...levels.slice(k-3,k+5)))continue;
    const t=k*step/rate;
    if(out.length&&t-out.at(-1).t<.22){
      if(out.at(-1).gain>=gain)continue;
      out.pop();
    }
    out.push({t,gain});
  }
  return out;
}
export function suggestions(activity,audio=[]){
  const moves=activity.candidates.sort((a,b)=>a.t-b.t);
  const hits=[];
  let j=0;
  for(const peak of audio){
    while(j<moves.length&&moves[j].t<peak.t-.15)j++;
    const nearby=new Map();
    for(let k=j;k<moves.length&&moves[k].t<=peak.t+.53;k++){
      const m=moves[k];
      if(m.v>(nearby.get(m.i)?.v??0))nearby.set(m.i,m);
    }
    const [a,b]=[...nearby.values()].sort((a,b)=>b.v-a.v);
    if(!a||b&&a.v<b.v*1.25)continue;
    hits.push({t:+peak.t.toFixed(3),i:a.i,high:a.high,sound:true});
  }
  if(!hits.length){
    for(const a of moves.filter(m=>m.high&&m.v>=3)){
      if(hits.length&&a.t-hits.at(-1).t<1)continue;
      hits.push({t:a.t,i:a.i,high:true,sound:false});
    }
  }
  return hits;
}

export async function audioTrack(file,seconds){
  if(typeof file==='string'||file.size>128*1024**2||seconds>480||!globalThis.OfflineAudioContext)return [];
  try{
    const context=new OfflineAudioContext(1,1,16000);
    const audio=await context.decodeAudioData(await file.arrayBuffer());
    if(Math.abs(audio.duration-seconds)>.3)return [];
    return impulses(audio.getChannelData(0),audio.sampleRate);
  }catch{return []}
}

export function combineHints(hits,ball,moves=[]){
  const all=[...hits];
  for(const item of ball){
    const same=all.find(h=>h.i===item.i&&Math.abs(h.t-item.t)<.4);
    if(same)same.ball=item.ball;
    else if(moves.some(m=>m.i===item.i&&m.v>=3&&Math.abs(m.t-item.t)<=.28))all.push(item);
  }
  return all.sort((a,b)=>a.t-b.t);
}
