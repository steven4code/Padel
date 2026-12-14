import * as ort from './models/ort.wasm.min.mjs';
import {createVision} from './vision.mjs';
const model=name=>new URL('./models/'+name+'.onnx',import.meta.url).href;
let vision;
self.onmessage=async({data})=>{
  try{
    let response;
    if(data.op==='init'){
      ort.env.wasm.wasmPaths=new URL('./models/',import.meta.url).href;
      vision=await createVision(ort,model('yolox_tiny'),model('pose_mediapipe'));
      response=true;
    }else if(data.op==='detect')response=await vision.detect(data.pixels,data.w,data.h);
    else response=await vision.joints(data.pixels,data.box,data.width,data.height);
    self.postMessage({response});
  }catch(error){self.postMessage({error:String(error)})}
};
