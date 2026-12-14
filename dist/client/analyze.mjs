import {observations} from './live.mjs';
import {geometry,projected,zoomArea,zoomNeeded} from './court.mjs';
import {combine,foreground,median,restoreFar} from './motion.mjs';
import {locate,contacts} from './ball.mjs';
import {activity,suggestions,combineHints,audioTrack} from './signals.mjs';
import {HZ,identify,report} from './tracking.mjs';

function wait(video,event,action,signal){
  signal.throwIfAborted();
  return new Promise((resolve,reject)=>{
    const done=()=>{clear();resolve()};
    const fail=()=>{clear();reject(Error('Video nicht lesbar. Bitte als MP4 mit H.264 exportieren und erneut versuchen.'))};
    const cancel=()=>{clear();reject(signal.reason)};
    const clear=()=>{clearTimeout(timer);signal.removeEventListener('abort',cancel);video.removeEventListener('error',fail);video.removeEventListener(event,done)};
    const timer=setTimeout(fail,45000);
    signal.addEventListener('abort',cancel,{once:true});
    video.addEventListener(event,done);video.addEventListener('error',fail);action();
  });
}

export async function analyze(source,count,progress,signal,points=null){
  const court=points && count===4?geometry(points):null;
  const area=zoomArea(court);
  const video=document.createElement('video');
  video.muted=true;video.playsInline=true;video.preload='auto';
  let worker;
  function call(data){
    signal.throwIfAborted();
    return new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>fail('Zeitüberschreitung'),120000);
      const clear=()=>{clearTimeout(timer);signal.removeEventListener('abort',cancel)};
      const cancel=()=>{clear();reject(signal.reason)};
      signal.addEventListener('abort',cancel,{once:true});
      const fail=reason=>{clear();console.error(reason);reject(Error('Das Analysemodell konnte nicht ausgeführt werden. Prüfe die Verbindung und starte die Analyse erneut.'))};
      worker.onmessage=({data})=>{clear();data.error?fail(data.error):resolve(data.response)};
      worker.onerror=e=>fail(e.message);
      worker.postMessage(data,data.pixels?[data.pixels.buffer]:[]);
    });
  }
  const url=typeof source==='string'?source:URL.createObjectURL(source);
  const canvas=document.createElement('canvas');
  const ctx=canvas.getContext('2d',{willReadFrequently:true,alpha:false});
  const seek=async time=>{
    signal.throwIfAborted();
    if(Math.abs(video.currentTime-time)>.0001)await wait(video,'seeked',()=>video.currentTime=time,signal);
  };
  try{
    progress('Video prüfen',0);
    await wait(video,'loadedmetadata',()=>{video.src=url;video.load()},signal);
    const {videoWidth:width,videoHeight:height,duration}=video;
    if(!width||!height||!(duration>=.5&&duration<=10800)||width*height>4096*2304)throw Error('Nutze ein Video von 0,5 Sekunden bis drei Stunden mit maximal 4K.');
    progress('Analysemodelle laden',1);
    worker=new Worker(new URL('./inference.mjs',import.meta.url),{type:'module'});
    await call({op:'init'});
    if(video.readyState<2)await seek(.001);
    const scale=416/Math.max(width,height), w=Math.round(width*scale),h=Math.round(height*scale);
    canvas.width=canvas.height=416;
    ctx.fillStyle='#727272';ctx.fillRect(0,0,416,416);
    const frames=[],poses=[],balls=[];
    const pitch=document.createElement('canvas');
    pitch.width=Math.min(width,1280);pitch.height=Math.round(height*pitch.width/width);
    const ballCtx=pitch.getContext('2d',{willReadFrequently:true});
    let previous;
    let still;
    const steps=Math.ceil(duration*HZ);
    const samples=[];
    if(steps>=32)for(let k=0;k<11;k++){
      const index=Math.floor((k+.5)*steps/11);
      await seek(index/HZ);
      ctx.drawImage(video,0,0,w,h);
      samples.push(ctx.getImageData(0,0,416,h).data);
    }
    const bg=samples.length?median(samples):null;
    samples.length=0;
    for(let i=0;i<steps;i++){
      await seek(i/HZ);
      ctx.fillStyle='#727272';ctx.fillRect(0,0,416,416);
      ctx.drawImage(video,0,0,w,h);
      const pixels=ctx.getImageData(0,0,416,416).data;
      if(duration<=480){
        ballCtx.drawImage(video,0,0,pitch.width,pitch.height);
        const rgb=ballCtx.getImageData(0,0,pitch.width,pitch.height).data;
        balls.push(locate(rgb,pitch.width,pitch.height,pitch.width,previous));previous=rgb;
      }
      const motion=bg?foreground(pixels,bg,w,h):[];
      const people=await call({op:'detect',pixels,w,h});
      let far=[];
      if(count===4 && width>height && zoomNeeded(people,court)){
        const [x,y,dx,dy]=area;
        const ratio=416/Math.max(width*dx,height*dy);
        const tileW=Math.round(width*dx*ratio),tileH=Math.round(height*dy*ratio);
        ctx.fillRect(0,0,416,416);
        ctx.drawImage(video,x*width,y*height,dx*width,dy*height,0,0,tileW,tileH);
        far=restoreFar(await call({op:'detect',pixels:ctx.getImageData(0,0,416,416).data,w:tileW,h:tileH}),area);
      }
      frames.push(combine(people,far,motion,court));
      progress('Spieler erkennen',2+65*(i+1)/steps);
    }
    const identity=identify(frames,count);
    frames.length=0; previous=null;
    const raw=report(identity,duration,[width,height]);
    const result=court?projected(raw,court):raw;
    if(court && !result.total.n)throw Error('Keine verlässlichen Fußpunkte innerhalb der Markierungen. Bitte prüfe die Aufschlaglinien.');
    result.expected_count=count;
    await seek(result.seed_time_s);
    canvas.width=Math.min(width,1280);canvas.height=Math.round(canvas.width*height/width);
    ctx.drawImage(video,0,0,canvas.width,canvas.height);
    still=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.91));
    if(!still)throw Error('Das Standbild konnte nicht erstellt werden.');
    canvas.width=canvas.height=256;
    const stride=duration<=480?1:2;
    for(let k=0;k<identity.rows.length;k+=stride){
      await seek(k/HZ);
      const row=[];
      for(const p of identity.rows[k]){
        if(!p||p.motion||p.height*height<46){row.push(null);continue}
        const [left,top,right,bottom]=p.rect;
        const size=1.45*Math.max(width*(right-left),height*(bottom-top));
        const box={x:(left+right)*width/2-size/2,y:(top+bottom)*height/2+.02*p.height*height-size/2,size};
        ctx.clearRect(0,0,256,256);
        ctx.drawImage(video,box.x,box.y,size,size,0,0,256,256);
        row.push(await call({op:'pose',pixels:ctx.getImageData(0,0,256,256).data,box,width,height}));
      }
      poses.push(row);
      progress('Körperpunkte messen',67+32*(k+1)/steps);
    }
    const body={hz:HZ/stride,dimensions:[width,height],frames:poses};
    const a=activity(result,body);
    const audio=await audioTrack(source,duration);
    signal.throwIfAborted();
    observations(result);
  result.signals={teams:a.teams,hints:combineHints(suggestions(a,audio),contacts(balls,body),a.candidates),hz:body.hz};
    return {result,still,poses:body};
  }finally{
    video.removeAttribute('src');video.load();
    if(typeof source!=='string')URL.revokeObjectURL(url);
    worker?.terminate();
  }
}
