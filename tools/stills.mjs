// Sample stills are NOT a continuous video. Do not assign identities, estimate speed or score points here.
// Input: 27 source frames as 320x180 RGB(A) raw RGBA in chronological order for each of the 3 clips.
import fs from 'node:fs';
import {join} from 'node:path';
import * as ort from '../dist/client/models/ort.wasm.min.mjs';
import {createVision} from '../dist/client/vision.mjs';
import {combine,restoreFar} from '../dist/client/motion.mjs';
import {zoomNeeded} from '../dist/client/court.mjs';
const refs=JSON.parse(fs.readFileSync(new URL('../tests/youtube.json',import.meta.url)));
const [dir,out]=process.argv.slice(2);
const vision=await createVision(ort,fs.readFileSync(new URL('../dist/client/models/yolox_tiny.onnx',import.meta.url)));
const result={};
function detect(p,x,y,w,h){
  const px=Buffer.alloc(416*416*4,114),height=Math.round(416*h/w);
  for(let j=0;j<height;j++)for(let i=0;i<416;i++){
    const u=x+Math.floor((i+.5)*w/416),v=y+Math.floor((j+.5)*h/height);
    px.writeUInt32LE(p.readUInt32LE(4*(u+320*v)),4*(i+416*j));
  }
  return vision.detect(px,416,height);
}
for(const [key,ref] of Object.entries(refs)){
 const raw=fs.readFileSync(join(dir,key+'.rgba')),frames=[],labels=[];
 const stride=320*180*4;
 if(raw.length!==27*stride)throw Error('Expect 27 frames');
 for(let k=0;k<27;k++){
   const p=raw.subarray(k*stride,(k+1)*stride),full=await detect(p,0,0,320,180);
   const far=zoomNeeded(full,null)?restoreFar(await detect(p,64,0,192,90)):[];
   const boxes=combine(full,far,[],null).filter(b=>!b.edge).map(b=>[+(320*b.x).toFixed(2),+(180*b.y).toFixed(2)]);
   frames.push(boxes);
   if(!ref.labels[k])continue;
   const targets=ref.labels[k],used=new Set();
   const distances=targets.map(([x,y])=>{
     const list=boxes.map(([u,v],id)=>({d:Math.hypot(u-x,v-y),id})).filter(a=>!used.has(a.id)&&a.d<=10).sort((a,b)=>a.d-b.d);
     if(!list.length)return null;
     used.add(list[0].id);return +list[0].d.toFixed(2);
   });
   labels.push({time:ref.start+10*k,distances,extra:boxes.length-used.size});
 }
 result[key]={frames,labels};
 console.log(key,JSON.stringify(labels),'exactly 4',frames.filter(x=>x.length===4).length);
}
await vision.close();
fs.writeFileSync(out,JSON.stringify(result));
