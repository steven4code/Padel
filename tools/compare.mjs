import fs from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const dir=process.argv[2];
if(!dir)throw Error('node tools/compare.mjs directory-containing-both-runs');
const refs=JSON.parse(fs.readFileSync(new URL('../tests/footpoints.json',import.meta.url)));
const read=path=>fs.readFileSync(join(dir,path));
const hash=b=>createHash('sha256').update(b).digest('hex');
function identical(a,b){
  const first=read(a);assert.equal(hash(first),hash(read(b)),a+' and '+b);
  return JSON.parse(first);
}
for(const [key,ref] of Object.entries(refs)){
 const a=identical(key+'-1/result.json',key+'-2/result.json');
 const b=identical(key+'-1/poses.json',key+'-2/poses.json');
 const errors=[];
 for(const [t,human] of Object.entries(ref)){
   const k=Number(t)*a.playback_hz;
   human.forEach((v,i)=>{
     if(!v)return;
     const p=a.boxes[k][i];
     errors.push(!p||!a.playback_positions[k][i]?Infinity:Math.hypot((p[0]+p[2])*160-v[0],p[3]*180-v[1]));
   });
 }
 const feet=a.playback_positions.flat().filter(Boolean).length;
 const torso=b.frames.flat().filter(p=>p&&[11,12,23,24].every(j=>p[j]?.[2]>=76)).length;
 console.log(key,{frames:a.samples,feet,torso,simultaneous:a.playback_positions.filter(v=>v.every(Boolean)).length,
   within5:errors.filter(x=>x<=5).length,within10:errors.filter(x=>x<=10).length,n:errors.length});
}
if(fs.existsSync(join(dir,'yt1.json'))){
 const y=identical('yt1.json','yt2.json');
 for(const [key,{labels}] of Object.entries(y)){
   const values=labels.flatMap(x=>x.distances);
   console.log(key,{within10:values.filter(x=>x!==null).length,n:values.length,extra:labels.reduce((s,x)=>s+x.extra,0)});
 }
}
