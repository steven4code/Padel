// A sample is admissible only inside [valid serve contact, confirmed dead ball).
// Keep point IDs even for adjacent intervals. Smoothing may never bridge two points.
export function liveView(raw,pose,points){
  const hz=raw.playback_hz,metric=raw.calibrated,n=raw.players.length;
  const intervals=points.filter(p=>p.confirmed===true&&['winner','forced','unforced','unknown'].includes(p.kind)&&(p.phase==null||p.phase==='live')&&[1,2].includes(p.serve));
  const mask=(rate,count)=>{
    const ids=new Uint32Array(count);
    let last=-1;
    intervals.forEach(({start,t},i)=>{
      if(!(Number.isFinite(start)&&Number.isFinite(t)&&start>=0&&start>last&&t>start&&t<=raw.duration_s))throw Error('Ungültiger Ballwechsel.');
      ids.fill(i+1,Math.ceil(start*rate),Math.ceil(t*rate));last=t;
    });
    return ids;
  };
  const ids=mask(hz,raw.playback_positions.length);
  const duration=intervals.reduce((sum,p)=>sum+p.t-p.start,0);
  const stat=()=>({n:0,heat_seconds:Array.from({length:40},()=>Array(20).fill(0)),heat_samples:Array.from({length:36},()=>Array(64).fill(0)),zone_shares:{net:0,defense:0,transition:0},visible:0});
  const all=stat(),players=raw.players.map(stat);
  const blank=Array(n).fill(null);
  const positions=raw.playback_positions.map((row,k)=>{
    if(!ids[k])return blank;
    const dt=Math.min(1/hz,intervals[ids[k]-1].t-k/hz);
    return row.map((p,i)=>{
      if(!p||raw.motion?.[k]?.[i])return null;
      const [x,y]=p;
      if(!(x>=0&&x<=(metric?10:1)&&y>=0&&y<=(metric?20:1)))return null;
      for(const s of [all,players[i]]){
        s.visible+=dt;s.n++;
        if(metric){
          s.heat_seconds[Math.min(39,Math.floor(y*2))][Math.min(19,Math.floor(x*2))]+=dt;
          s.zone_shares[Math.abs(y-10)<3?'net':Math.abs(y-10)<6.05?'transition':'defense']+=dt;
        }else s.heat_samples[Math.min(35,Math.floor(y*36))][Math.min(63,Math.floor(x*64))]+=dt;
      }
      return p;
    });
  });
  const merge=(s,p,d)=>{
    for(const z in s.zone_shares)s.zone_shares[z]=s.visible?s.zone_shares[z]/s.visible:null;
    return {...p,...s,moments:[],foot_coverage:d?Math.min(1,s.visible/d):0};
  };
  const pm=pose?mask(pose.hz,pose.frames.length):[];
  return {data:{...raw,playback_positions:positions,ids,liveSeconds:duration,
    players:players.map((s,i)=>merge(s,raw.players[i],duration)),total:merge(all,raw.total,n*duration)},
    pose:pose?{...pose,frames:pose.frames.map((f,i)=>pm[i]?f:blank),ids:pm}:null};
}

// Retain per-frame observations so that corrections can be replayed. Never store
// a full-video spatial aggregate as the player's match performance.
export function observations(raw){
  const blank=liveView(raw,null,[]).data;
  for(const key of ['players','total'])raw[key]=blank[key];
  return raw;
}
