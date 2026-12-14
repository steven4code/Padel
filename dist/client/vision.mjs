// Browser & benchmark share the same detector, NMS, shirt descriptor and pose projection.
export async function createVision(ort, tiny, pose) {
  ort.env.wasm.numThreads = 1;
  const session = model => ort.InferenceSession.create(model, {executionProviders:['wasm']});
  const detector = await session(tiny);
  const skeleton = pose && await session(pose);
  const grids = [];
  for (const stride of [8,16,32]) for(let y=0;y<416/stride;y++) for(let x=0;x<416/stride;x++) grids.push([x,y,stride]);
  const run = (net,data,shape) => net.run({[net.inputNames[0]]:new ort.Tensor('float32',data,shape)});
  async function detect(pixels,w,h) {
    const n=416*416, input=new Float32Array(n*3);
    for(let i=0;i<n;i++) {
      input[i]=pixels[4*i+2]; input[i+n]=pixels[4*i+1]; input[i+n*2]=pixels[4*i];
    }
    const raw=(await run(detector,input,[1,3,416,416]))[detector.outputNames[0]].data;
    const boxes=[];
    for(let k=0;k<grids.length;k++){
      const i=k*85, score=raw[i+4]*raw[i+5];
      if(!Number.isFinite(score)||score<.18) continue;
      const [x,y,s]=grids[k],cx=(raw[i]+x)*s,cy=(raw[i+1]+y)*s;
      const dx=Math.exp(raw[i+2])*s/2,dy=Math.exp(raw[i+3])*s/2;
      const l=Math.max(0,cx-dx),r=Math.min(w,cx+dx),t=Math.max(0,cy-dy),b=Math.min(h,cy+dy);
      if(r-l<3 || b-t<12 || r-l>(b-t)*1.6) continue;
      boxes.push({l,r,t,b,score});
    }
    const out=[];
    for(const a of boxes.sort((a,b)=>b.score-a.score)){
      if(out.some(b=>iou(a,b)>.48))continue;
      const {l,r,t,b}=a;
      out.push({...a,shirt:descriptor(pixels,416,l,t,r,b),x:(l+r)/(2*w),y:b/h,
        height:(b-t)/h,rect:[l/w,t/h,r/w,b/h],edge:b>=h-1});
      if(out.length>=12)break;
    }
    return out;
  }
  async function joints(pixels,box,width,height) {
    const input=new Float32Array(256*256*3);
    for(let i=0;i<256*256;i++)for(let j=0;j<3;j++) input[3*i+j]=pixels[4*i+j]/255;
    const output=await run(skeleton,input,[1,256,256,3]);
    if(output[skeleton.outputNames[1]].data[0]<.65)return null;
    const raw=output[skeleton.outputNames[0]].data;
    return Array.from({length:33},(_,i)=>{
      const x=(raw[5*i]/256*box.size+box.x)/width, y=(raw[5*i+1]/256*box.size+box.y)/height;
      return Math.min(raw[5*i+3],raw[5*i+4])>=.49 && x>=0 && x<=1 && y>=0 && y<=1
        ?[Math.round(x*1000),Math.round(y*1000),Math.round(100/(1+Math.exp(-Math.min(raw[5*i+3],raw[5*i+4]))))]:null;
    });
  }
  return {detect,joints,close:async()=>{await detector.release();if(skeleton)await skeleton.release()}};
}
function iou(a,b) {
  const overlap=Math.max(0,Math.min(a.r,b.r)-Math.max(a.l,b.l))*Math.max(0,Math.min(a.b,b.b)-Math.max(a.t,b.t));
  return overlap/((a.r-a.l)*(a.b-a.t)+(b.r-b.l)*(b.b-b.t)-overlap);
}

export function descriptor(pixels,stride,l,t,r,b){
      const shirt=new Array(48).fill(0);
      let count=0;
      for(let y=Math.floor(t+.19*(b-t));y<t+.54*(b-t);y++)for(let x=Math.floor(l+.24*(r-l));x<l+.76*(r-l);x++){
        const j=4*(stride*y+x),red=pixels[j],green=pixels[j+1],blue=pixels[j+2];
        const high=Math.max(red,green,blue),low=Math.min(red,green,blue),diff=high-low;
        const sat=Math.min(3,Math.floor(4*diff/(high||1)));
        const hue=diff===0?0:high===red?(green-blue)/diff:high===green?2+(blue-red)/diff:4+(red-green)/diff;
        shirt[(Math.floor(hue)+6)%6*4+sat]++;
        shirt[24+6*sat+Math.floor(high*6/256)]++;
        count+=2;
      }
  return shirt.map(v=>Math.sqrt(v/(count||1)));
}
