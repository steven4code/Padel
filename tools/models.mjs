import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
const files=[
  ['yolox_tiny.onnx','427cc366d34e27ff7a03e2899b5e3671425c262ea2291f88bb942bc1cc70b0f7','https://github.com/Megvii-BaseDetection/YOLOX/releases/download/0.1.1rc0/yolox_tiny.onnx'],
  ['pose_mediapipe.onnx','9d89c599319a18fb7d2e28451a883476164543182bafca5f09eb2cf767ed2f3f','https://media.githubusercontent.com/media/opencv/opencv_zoo/main/models/pose_estimation_mediapipe/pose_estimation_mediapipe_2023mar.onnx'],
  ['ort-wasm-simd-threaded.wasm','207d02be4591c156b0a98f024f3d58005b5b04c92274d759fb390338c63559ea','https://cdn.jsdelivr.net/npm/onnxruntime-web@1.20.1/dist/ort-wasm-simd-threaded.wasm']
];
const sha=data=>createHash('sha256').update(data).digest('hex');
for(const [file,hash,url] of files){
 const dst=new URL('../dist/client/models/'+file,import.meta.url);
 if(!fs.existsSync(dst)||sha(fs.readFileSync(dst))!==hash){
   const data=execFileSync('curl',['--fail','--location','--silent','--show-error','--proto','=https',url],{maxBuffer:30*1024**2});
   if(sha(data)!==hash)throw Error('Unexpected checksum: '+file);
   fs.writeFileSync(dst,data);
 }
 console.log('Verified',file);
}
