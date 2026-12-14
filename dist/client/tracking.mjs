export const HZ=4;
const clamp=(v,l,r)=>Math.max(l,Math.min(r,v));
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
function penalty(track,p,k) {
  const age=Math.abs(k-track.k)/HZ, dt=Math.min(.38,age);
  const x=track.p.x+dt*track.dx, y=track.p.y+dt*track.dy;
  // During play a track cannot jump the net in a single sample. Allow later side changes.
  if(age<=.5 && Math.abs(track.p.depth-10)>1 && Math.abs(p.depth-10)>1 &&
    (track.p.depth-10)*(p.depth-10)<0)return Infinity;
  const d=Math.hypot(x-p.x,(y-p.y)*.76);
  const scale=Math.abs(Math.log(p.height/track.p.height));
  const similarity=Math.max(dot(track.shirt,p.shirt),dot(track.anchor,p.shirt)*.96);
  const gate=Math.min(.34,.042+age*(.28+track.p.height*.9));
  if(age>1.5){
    if(similarity<.76 || p.score<.42 || scale>1.1)return Infinity;
    return .23+1.25*(1-similarity)+.15*d+.11*scale+.1*(1-p.score);
  }
  if(d>gate || scale>.96 || (age>.6 && similarity<.52))return Infinity;
  return .49*d/gate+.52*(1-similarity)+.15*scale+.16*(1-p.score);
}
// Solve one-to-one assignment for up to four people, including the option to abstain.
function assign(tracks,people,k) {
  const costs=tracks.map(t=>people.map(p=>penalty(t,p,k)));
  let best=Infinity,match=[];
  const path=[];
  function search(i,used,total){
    if(total>=best)return;
    if(i===tracks.length){best=total;match=path.slice();return}
    for(let j=0;j<people.length;j++){
      if((used&(1<<j)) || costs[i][j]>=.71)continue;
      path[i]=j;
      search(i+1,used|(1<<j),total+costs[i][j]);
    }
    path[i]=-1;search(i+1,used,total+.71);
  }
  search(0,0,0);
  return match.map((j,i)=>{
    if(j<0)return null;
    const t=tracks[i],p=people[j],dt=Math.abs(k-t.k)/HZ;
    // Abstain during near-ties at crossings instead of silently swapping identities.
    if(dt<=1.5 && costs.some((row,a)=>a!==i && row[j]<costs[i][j]+.035 &&
        Math.abs(row[j]-costs[i][j])<.035 && Math.hypot(tracks[a].p.x-t.p.x,tracks[a].p.y-t.p.y)<.055))return null;
    if(dt>1.5 && costs.some((row,a)=>a!==i && row[j]<costs[i][j]+.04))return null;
    for(const axis of ['x','y']){
      const speed=(p[axis]-t.p[axis])/dt;
      t['d'+axis]=dt>.5?0:clamp(.4*t['d'+axis]+.6*speed,-.45,.45);
    }
    if(p.score>.55 && costs[i][j]<.45){
      const blend=t.shirt.map((v,a)=>.87*v+.13*p.shirt[a]);
      const norm=Math.sqrt(dot(blend,blend));
      if(!p.motion&&norm>0)t.shirt=blend.map(v=>v/norm);
    }
    t.k=k;t.p=p;return p;
  });
}
export function identify(frames,count=4){
  let index=-1,seed=[],best=0;
  frames.forEach((people,i)=>{
    const ranked=people.filter(p=>p.score>=.46 && !p.edge && p.inside!==false).sort((a,b)=>b.score-a.score);
    const seen=count===4 && ranked[0]?.depth!==undefined ?
      [...ranked.filter(p=>p.depth<10).slice(0,2),...ranked.filter(p=>p.depth>=10).slice(0,2)] :
      ranked.slice(0,count);
    // Favour a clear early lineup but allow later frames to supply missing players.
    const rank=seen.length*5+seen.reduce((s,p)=>s+p.score,0)-.12*i/frames.length;
    if(rank>best){best=rank;index=i;seed=seen}
  });
  if(!seed.length)throw Error('Keine gut sichtbaren Spieler erkannt. Wähle eine Aufnahme mit freier Sicht auf die Spieler.');
  const rows=[];
  rows[index]=seed.sort((a,b)=>a.x-b.x);
  for(const direction of [1,-1]){
    const tracks=seed.map(p=>({p,shirt:p.shirt,anchor:p.shirt,k:index,dx:0,dy:0}));
    for(let k=index+direction;k>=0 && k<frames.length;k+=direction)rows[k]=assign(tracks,frames[k],k);
  }
  return {rows,index};
}
export function report({rows,index},duration,size) {
  const names=rows[index].map((p,i)=>'P'+(i+1));
  const grid=()=>Array.from({length:36},()=>Array(64).fill(0));
  const markers=rows[index].map(p=>[p.x,p.y]);
  const moments=[{time:index/HZ,title:'Zuordnung prüfen'}];
  const total={heat_samples:grid(),coverage:0,moments};
  const players=names.map((name,i)=>{
    let hit=0,motion=0,feet=0,gap=0,longest=0,start=0;
    const heat=grid();
    rows.forEach((row,k)=>{
      const p=row[i];
      if(!p){gap++;if(gap>longest){longest=gap;start=k-gap+1}return}
      gap=0;hit++;
      if(p.motion)motion++;
      if(p.edge||p.motion)return; // visible torso, unreliable foot position
      feet++;
      const x=clamp(Math.floor(p.x*64),0,63),y=clamp(Math.floor(p.y*36),0,35);
      total.heat_samples[y][x]++;heat[y][x]++;
    });
    const coverage=hit/rows.length;
    total.coverage+=coverage/names.length;
    const checks=[...moments];
    if(longest)checks.push({time:start/HZ,title:'Längste Sichtlücke / '+(longest/HZ).toLocaleString('de-DE')+' s'});
    return {coverage,motion_share:motion/rows.length,foot_coverage:feet/rows.length,heat_samples:heat,moments:checks};
  });
  const round=x=>Math.round(x*10000)/10000;
  return {duration_s:duration,image_size_px:size,seed_time_s:index/HZ,markers,player_names:names,calibrated:false,
    samples:rows.length,playback_hz:HZ,players,total,
    playback_positions:rows.map(row=>row.map(p=>p&&!p.edge&&!p.motion?[round(p.x),round(p.y)]:null)),
    motion:rows.map(row=>row.map(p=>Boolean(p?.motion))),
    boxes:rows.map(row=>row.map(p=>p?p.rect.map(round):null))};
}
