// Service line endpoints in camera order: far left, far right, near left, near right.
const landmarks=[[0,3.05],[10,3.05],[0,16.95],[10,16.95]];
const invalid=()=>{throw Error('Prüfe die vier Punkte. Markiere je Linie zuerst links, dann rechts. Beginne mit der entfernten Linie.')};

function transform(from,to){
  const matrix=from.flatMap(([x,y],i)=>{
    const [u,v]=to[i];
    return [[x,y,1,0,0,0,-u*x,-u*y,u],[0,0,0,x,y,1,-v*x,-v*y,v]];
  });
  for(let col=0;col<8;col++){
    let pivot=col;
    for(let i=col+1;i<8;i++)if(Math.abs(matrix[i][col])>Math.abs(matrix[pivot][col]))pivot=i;
    [matrix[col],matrix[pivot]]=[matrix[pivot],matrix[col]];
    const s=matrix[col][col];
    if(Math.abs(s)<1e-10)invalid();
    for(let j=col;j<=8;j++)matrix[col][j]/=s;
    for(let i=0;i<8;i++){
      if(i===col)continue;
      const v=matrix[i][col];
      for(let j=col;j<=8;j++)matrix[i][j]-=v*matrix[col][j];
    }
  }
  const [a,b,c,d,e,f,g,h]=matrix.map(row=>row[8]);
  return ([x,y])=>{
    const z=g*x+h*y+1;
    return [(a*x+b*y+c)/z,(d*x+e*y+f)/z];
  };
}
export function geometry(points){
  if(!Array.isArray(points)||points.length!==4||!points.every(p=>Array.isArray(p)&&p.length===2&&p.every(v=>Number.isFinite(v)&&v>=0&&v<=1)))invalid();
  const [a,b,c,d]=points, far=b[0]-a[0],near=d[0]-c[0];
  if(far<.08||near<.2||near<far*.96||Math.min(c[1],d[1])-Math.max(a[1],b[1])<.09||
     Math.abs(a[1]-b[1])>.18||Math.abs(c[1]-d[1])>.22)invalid();
  const floor=transform(points,landmarks),image=transform(landmarks,points);
  const corners=[[0,0],[10,0],[0,20],[10,20]].map(image);
  if(!corners.flat().every(Number.isFinite)||corners[2][1]<=c[1]||corners[3][1]<=d[1]||
     corners[0][1]>=a[1]||corners[1][1]>=b[1])invalid();
  return {floor,image,points};
}
const inside=([x,y],e=0)=>x>=-e&&x<=10+e&&y>=-e&&y<=20+e;
export function onCourt(people,court){
  if(!court)return people;
  return people.flatMap(p=>{
    const pos=court.floor([p.x,p.y]);
    if(!inside(pos,1.15))return [];
    return [{...p,depth:pos[1],inside:inside(pos,.2)}];
  });
}
export function zoomNeeded(people,court){
  if(!court)return people.filter(p=>p.score>.5).length<4||people.some(p=>p.height<.105);
  const far=onCourt(people,court).filter(p=>p.inside&&p.depth<10&&p.score>.55&&!p.edge);
  return far.length<2||far.some(p=>p.height<.105);
}
// Keep the usual centre crop for high cameras. Shift with the actual court on lower/off-centre mounts.
export function zoomArea(court){
  if(!court)return [.2,0,.6,.5];
  const [left,right]=[court.image([0,10]),court.image([10,10])];
  const w=Math.min(1,Math.max(.60,(right[0]-left[0])*1.14));
  const x=Math.max(0,Math.min(1-w,(left[0]+right[0]-w)/2));
  const y=Math.max(0,Math.min(...[court.image([0,0])[1],court.image([10,0])[1]])-.18);
  const bottom=Math.min(1,Math.max(.5,Math.max(left[1],right[1])+.06));
  return [w===.6 && Math.abs(x-.2)<.02 ? .2 : x,y,w,bottom-y];
}
export function projected(result,court){
  const stat=()=>({heat_seconds:Array.from({length:40},()=>Array(20).fill(0)),n:0,zone_shares:{net:0,transition:0,defense:0}});
  const players=result.players.map(stat),total=stat();
  const positions=result.playback_positions.map(row=>row.map((pixel,i)=>{
    if(!pixel)return null;
    const pos=court.floor(pixel);
    if(!inside(pos))return null;
    const [x,y]=pos;
    const distance=Math.abs(y-10),zone=distance<3?'net':distance<6.05?'transition':'defense';
    for(const s of [players[i],total]){
      s.heat_seconds[Math.min(39,Math.floor(y*2))][Math.min(19,Math.floor(x*2))]+=1/result.playback_hz;
      s.zone_shares[zone]++;s.n++;
    }
    return pos.map(x=>Math.round(x*100)/100);
  }));
  function attach(profile,s,denom){
    for(const key in s.zone_shares)s.zone_shares[key]=s.n?s.zone_shares[key]/s.n:null;
    return {...profile,...s,foot_coverage:s.n/denom};
  }
  return {...result,calibrated:true,service_points:court.points,playback_positions:positions,
    players:players.map((s,i)=>attach(result.players[i],s,result.samples)),
    total:attach(result.total,total,result.samples*players.length)};
}
