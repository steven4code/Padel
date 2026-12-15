import {contactCues} from '../dist/client/cues.mjs';
import {observations} from '../dist/client/live.mjs';
// Usage: node tools/scan.mjs video.mp4 output-directory [court.json] [seconds]
import {spawn,execFileSync} from 'node:child_process';
import fs from 'node:fs';
import {videoKey} from '../dist/client/protocol.mjs';
import {join} from 'node:path';
import * as ort from '../dist/client/models/ort.wasm.min.mjs';
import {createVision} from '../dist/client/vision.mjs';
import {geometry,projected,zoomArea,zoomNeeded} from '../dist/client/court.mjs';
import {restoreFar,combine,median,foreground} from '../dist/client/motion.mjs';
import {identify,report,HZ} from '../dist/client/tracking.mjs';
import {activity,impulses} from '../dist/client/signals.mjs';
import {locate,contacts} from '../dist/client/ball.mjs';
const [, ,video,dir,config,limit]=process.argv;
if(!video||!dir)throw Error('node tools/scan.mjs video.mp4 out [court.json|-] [seconds]');
const court=config&&config!=='-'?geometry(JSON.parse(fs.readFileSync(config))):null;
const meta=JSON.parse(execFileSync('ffprobe',['-v','error','-select_streams','v:0','-show_streams','-show_format','-of','json',video]));
const {width,height}=meta.streams[0],length=Math.min(Number(meta.format.duration),Number(limit||10800));
if(!(length>=.5&&width&&height)||meta.streams[0].side_data_list?.some(s=>s.rotation))throw Error('Use an upright, unrotated video with known duration.');
const w=Math.round(width*416/Math.max(width,height)),h=Math.round(height*416/Math.max(width,height));
const model=n=>fs.readFileSync(new URL('../dist/client/models/'+n+'.onnx',import.meta.url));
const vision=await createVision(ort,model('yolox_tiny'),model('pose_mediapipe'));
async function* frames(rate,W,H){
  const proc=spawn('ffmpeg',['-v','error','-i',video,'-t',String(length),'-vf','fps='+rate+':start_time=0:round=up,scale='+W+':'+H,'-pix_fmt','rgba','-f','rawvideo','-'],{stdio:['ignore','pipe','inherit']});
  const exit=new Promise(resolve=>proc.once('close',resolve));
  let frame=Buffer.alloc(W*H*4),n=0;
  for await(const buf of proc.stdout){
    for(let i=0;i<buf.length;){
      const size=Math.min(frame.length-n,buf.length-i);
      buf.copy(frame,n,i,i+size);n+=size;i+=size;
      if(n===frame.length){yield frame;n=0;frame=Buffer.alloc(W*H*4)}
    }
  }
  if(await exit||n)throw Error('Incomplete video decode');
}
function crop(p,W,H,x,y,dx,dy,size,cw=size,ch=size){
  const out=Buffer.alloc(size*size*4,114);
  for(let b=0;b<ch;b++)for(let a=0;a<cw;a++){
    const u=Math.floor(x+(a+.5)*dx/cw),v=Math.floor(y+(b+.5)*dy/ch);
    if(u>=0&&u<W&&v>=0&&v<H)out.writeUInt32LE(p.readUInt32LE(4*(u+v*W)),4*(a+b*size));
  }
  return out;
}
const W=Math.min(width,1280),H=Math.round(W*height/width);
const tiles=zoomArea(court);
const inputs=[],detections=[],ball=[];
let bg,prev;
if(length>=8){
  for await(const p of frames(11/length,w,h))inputs.push(crop(p,w,h,0,0,w,h,416,w,h));
  if(inputs.length)bg=median(inputs);
}
for await(const p of frames(HZ,W,H)){
  const px=crop(p,W,H,0,0,W,H,416,w,h);
  const people=await vision.detect(px,w,h);
  let far=[];
  if(W>H&&zoomNeeded(people,court)){
    const [x,y,dx,dy]=tiles,scale=416/Math.max(W*dx,H*dy);
    const cw=Math.round(W*dx*scale),ch=Math.round(H*dy*scale);
    far=restoreFar(await vision.detect(crop(p,W,H,x*W,y*H,dx*W,dy*H,416,cw,ch),cw,ch),tiles);
  }
  detections.push(combine(people,far,bg?foreground(px,bg,w,h):[],court));
  ball.push(locate(p,W,H,W,prev));prev=p;
}
const identity=identify(detections),raw=report(identity,length,[width,height]);
const result=court?projected(raw,court):raw;
const pose={frames:[],hz:HZ,dimensions:[width,height]};
for await(const p of frames(HZ,W,H)){
  const row=[];
  for(const a of identity.rows[pose.frames.length]){
    if(!a||a.motion||a.height*height<46){row.push(null);continue}
    const [l,t,r,b]=a.rect,size=1.45*Math.max(W*(r-l),H*(b-t));
    const box={size,x:W*(l+r)/2-size/2,y:H*((t+b)/2+.02*a.height)-size/2};
    row.push(await vision.joints(crop(p,W,H,box.x,box.y,size,size,256),box,W,H));
  }
  pose.frames.push(row);
}
await vision.close();
let audio=[];
if(length<=480&&JSON.parse(execFileSync('ffprobe',['-v','error','-select_streams','a','-show_streams','-of','json',video])).streams.length){
  try{
    const pcm=execFileSync('ffmpeg',['-v','error','-i',video,'-t',String(length),'-ac','1','-ar','16000','-f','f32le','-'],{maxBuffer:34000000});
    audio=impulses(new Float32Array(pcm.buffer,pcm.byteOffset,Math.floor(pcm.length/4)),16000);
  }catch{}
}
const a=activity(result,pose);
result.expected_count=4;
if(length===Number(meta.format.duration))result.videoKey=await videoKey(await fs.openAsBlob(video));
observations(result);
result.signals={teams:a.teams,hz:pose.hz,detector:'pt100-v1',hints:contactCues(a,contacts(ball,pose),audio)};
fs.mkdirSync(dir,{recursive:true});
for(const [name,v] of Object.entries({result,poses:pose}))fs.writeFileSync(join(dir,name+'.json'),JSON.stringify(v));
console.log(JSON.stringify(result.signals).slice(0,1250));
