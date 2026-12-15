import {contactCues} from '../dist/client/cues.mjs';
// PadelTracker100 v2, Bada-Nerín et al., CC BY 4.0, doi:10.5281/zenodo.17020011
// A temporal check with annotated inputs, NOT raw-pixel detection accuracy.
import fs from 'node:fs';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {activity,suggestions,combineHints} from '../dist/client/signals.mjs';
import {contacts} from '../dist/client/ball.mjs';

export function windows(csv){
  const events=[],frames=new Set();
  for(const line of csv.trim().split(/\r?\n/).slice(1)){
    const [file,flag,kind]=line.split(';');
    const match=/^frame_(\d+)\.PNG$/.exec(file);
    if(!match||!['0','1'].includes(flag))throw Error('Unknown shot row');
    const index=Number(match[1]);
    if(frames.has(index))throw Error('Repeated frame');
    frames.add(index);
    if(flag==='0')continue;
    const prev=events.at(-1);
    if(prev?.end===index-1&&prev.kind===kind)prev.end=index;
    else events.push({start:index,end:index,kind});
  }
  return {events,frames};
}
export function evaluate(hits,{events,frames}){
  let tp=0,fp=0,j=0;
  for(const hit of [...hits].sort((a,b)=>a.t-b.t)){
    const k=Math.round(hit.t*30);
    if(!frames.has(k))continue;
    while(j<events.length&&events[j].end<k)j++;
    if(j<events.length&&events[j].start<=k){tp++;j++}
    else fp++;
  }
  const fn=events.length-tp;
  const pct=(n,d)=>+(100*n/(d||1)).toFixed(2);
  return {tp,fp,fn,precision:pct(tp,tp+fp),recall:pct(tp,events.length),f1:pct(2*tp,2*tp+fp+fn)};
}
// COCO annotation order changes between frames. Link adjacent torsos by distance;
// reset a slot on a discontinuity. No identity accuracy claim.
function associate(prev,curr){
  const slots=[null,null,null,null],used=new Set();
  const pairs=[];
  prev.forEach((p,i)=>{if(p)curr.forEach(q=>{
    const d=Math.hypot(q[23][0]-p[23][0],q[23][1]-p[23][1]);
    if(d<95)pairs.push({d,i,q});
  })});
  for(const {i,q} of pairs.sort((a,b)=>a.d-b.d)){
    if(!slots[i]&&!used.has(q)){slots[i]=q;used.add(q)}
  }
  for(const q of curr)if(!used.has(q)){
    const free=slots.findIndex((v,i)=>!v&&!prev[i]);
    if(free>=0)slots[free]=q;
  }
  return slots;
}
export function loadLabels(dir,sex,hz=4){
  const file=ext=>fs.readFileSync(join(dir,'2022_BCN_Final'+sex+'_1_'+ext),'utf8');
  const truth=windows(file('shots.csv'));
  const last=Math.max(...truth.frames);
  const indices=Array.from({length:Math.floor(last*hz/30)+1},(_,i)=>Math.round(i*30/hz));
  const rows=indices.map(()=>[]),balls=indices.map(()=>[]);
  const picks=new Map(indices.map((f,k)=>['frame_'+String(f).padStart(6,'0')+'.PNG',k]));
  for(const type of ['ball','pose']){
    const {images,annotations,categories}=JSON.parse(file(type+'.json'));
    const ids=new Map(images.filter(f=>picks.has(f.file_name)).map(f=>[f.id,picks.get(f.file_name)]));
    if(ids.size!==indices.filter(f=>truth.frames.has(f)).length)throw Error('Frame alignment failed');
    const mapping=categories[0].keypoints?.map(name=>['left_shoulder','right_shoulder','left_elbow','right_elbow','left_wrist','right_wrist','left_hip','right_hip','left_knee','right_knee','left_ankle','right_ankle'].indexOf(name));
    for(const a of annotations){
      const k=ids.get(a.image_id);
      if(k==null||a.category_id!==1||a.attributes?.occluded)continue;
      if(type==='ball'){
        const [x,y,w,h]=a.bbox;balls[k].push([(x+w/2)/1920,(y+h/2)/1080]);continue;
      }
      const joints=[];
      mapping.forEach((m,j)=>{
        if(m<0)return;
        const [x,y,v]=a.keypoints.slice(j*3,j*3+3);
        joints[m<6?11+m:17+m]=[x/1.92,y/1.08,v===2?100:0];
      });
      if(joints[23]?.[2])rows[k].push(joints);
    }
  }
  let prev=[];
  const pose={hz,dimensions:[1920,1080],frames:rows.map(row=>prev=associate(prev,row))};
  const a=activity({players:[0,1,2,3],calibrated:false,playback_positions:[],playback_hz:hz},pose);
  return {a,truth,near:contacts(balls,pose)};
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const {a,truth,near}=loadLabels(process.argv[2],process.argv[3]||'M');
  const silent=suggestions(a);
  console.log({frames:truth.frames.size,events:truth.events.length,legacy:evaluate(combineHints(silent,near,a.candidates),truth)});
  console.log({pt100:evaluate(contactCues(a,near),truth)});
}
