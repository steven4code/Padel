const courtStudio=(()=>{
// 31.75 – 37.75 s, 4 Hz in metres. Source: https://github.com/sabin74/Padel-Game-Analytics/blob/main/input_sample_video.mp4
const tracks=[[[3.9, 3.19], [7.01, 2.67], [7.24, 13.47], [3.81, 14.84]], [[3.66, 3.31], [6.79, 3.11], [7.14, 13.48], [3.69, 14.83]], [[3.53, 3.44], [6.62, 3.25], [6.84, 13.58], [3.86, 14.75]], [[3.29, 3.56], [6.48, 3.34], [6.69, 13.61], [4.17, 14.77]], [[3.11, 3.58], [6.38, 3.53], [6.36, 13.8], [4.31, 14.77]], [[2.92, 3.54], [6.29, 3.64], [6.15, 13.85], [4.54, 14.61]], [[2.78, 3.92], [6.1, 4.01], [5.95, 13.85], [4.82, 14.54]], [[2.74, 4.18], [5.96, 4.22], [6.02, 13.91], [4.88, 14.46]], [[2.75, 4.34], [5.76, 4.38], [6.12, 13.98], [5.03, 14.46]], [[2.77, 4.72], [5.63, 4.45], [6.31, 14.05], [5.2, 14.51]], [[2.69, 4.91], [5.42, 4.74], [6.52, 14.07], [5.09, 14.02]], [[2.63, 5.04], [5.3, 4.91], [6.48, 14.05], [4.99, 14.03]], [[2.58, 5.54], [5.21, 5.11], [6.5, 14.03], [4.95, 13.57]], [[2.55, 5.79], [5.07, 5.46], [6.69, 13.69], [4.82, 13.38]], [[2.54, 6.11], [5.02, 5.49], [6.77, 13.51], [4.69, 13.08]], [[2.5, 6.31], [5.09, 5.76], [6.81, 13.26], [4.49, 12.89]], [[2.47, 6.44], [5.2, 5.83], [6.83, 12.93], [4.4, 12.8]], [[2.48, 6.86], [5.27, 6.12], [6.8, 12.85], [4.25, 12.48]], [[2.59, 7.05], [5.59, 6.25], [6.71, 12.54], [4.09, 12.3]], [[2.68, 7.3], [5.77, 6.21], [6.61, 12.33], [3.94, 12.06]], [[2.79, 7.67], [5.95, 6.49], [6.56, 12.27], [3.78, 12.01]], [[2.9, 7.72], [6.13, 6.75], [6.56, 11.82], [3.74, 11.9]], [[3.09, 7.68], [6.36, 6.77], [6.45, 11.68], [3.71, 11.37]], [[3.22, 7.22], [6.53, 6.9], [6.35, 11.57], [3.64, 10.97]], [[3.34, 7.5], [6.72, 7.21], [6.28, 11.15], [3.73, 10.84]]];


// A metric, orthographically projected court. All lines, glass, posts, trail
// coordinates and shadows use the same camera. Screen space is CSS pixels.
const {sin,cos,PI}=Math, rad=PI/180;
const range=x=>Math.max(0,Math.min(1,x));
const smooth=x=>range(x)**2*(3-2*range(x));
const box=(x,z,X,Z,h=0)=>[[x,z,h],[X,z,h],[X,Z,h],[x,Z,h]];
const edges=box(-5,-10,5,10);
const white='#fbfff8';
function turf(c){
  const tile=document.createElement('canvas');tile.width=tile.height=160;
  const g=tile.getContext('2d'),img=g.createImageData(160,160);
  let seed=68;
  for(let i=0;i<img.data.length;i+=4){
    seed=Math.imul(seed,1664525)+1013904223|0;
    img.data.set([seed<0?0:248,seed<0?25:255,seed<0?36:246,Math.abs(seed>>26)],i);
  }
  g.putImageData(img,0,0);
  return c.createPattern(tile,'repeat');
}
function camera(w,h,scroll,turn=0){
  const angle=(51+scroll*71+turn)*rad,tilt=(32+scroll*42)*rad;
  const dx=cos(angle),dz=sin(angle),rise=sin(tilt),up=cos(tilt);
  const wide=10*Math.abs(dx)+20*Math.abs(dz);
  const tall=(20*Math.abs(dx)+10*Math.abs(dz))*rise+4*up;
  const scale=Math.min(w*(.884+.031*scroll)/wide,h*(.82+.1*scroll)/tall,w/18);
  const depth=([x,z])=>z*dx-x*dz;
  const project=([x,z,y=0])=>[w*.507+(x*dx+z*dz)*scale,h*.491+(depth([x,z])*rise-(y-1.71)*up)*scale];
  return {project,depth,scale,rise};
}
function renderer(c){
 const texture=turf(c);
 return (w,h,p,turn)=>{
  c.clearRect(0,0,w,h);
  const {project:P,depth,scale:s,rise}=camera(w,h,p,turn);
  const path=(points,close=false)=>{
    c.beginPath();points.forEach((v,i)=>c[i?'lineTo':'moveTo'](...P(v)));if(close)c.closePath();
  };
  const plane=(v,color)=>{path(v,true);c.fillStyle=color;c.fill()};
  const line=(v,color,width=1)=>{path(v);c.lineWidth=width;c.strokeStyle=color;c.stroke()};
  const grad=(from,to,stops)=>{
    const g=c.createLinearGradient(...P(from),...P(to));
    stops.forEach(([k,col])=>g.addColorStop(k,col));return g;
  };
  const disc=(pt,r,col,stroke=false)=>{
    c.beginPath();c.ellipse(...P(pt),r,r*rise,0,0,PI*2);
    if(stroke){c.lineWidth=Math.max(.9,s*.042);c.strokeStyle=col;c.stroke()}
    else {c.fillStyle=col;c.fill()}
  };
  const down=([x,z])=>[x,z,-.38];
  const walls=edges.map((a,i)=>{
    const b=edges[(i+1)%4],len=i%2?20:10;
    const at=(d,y=0)=>[a[0]+(b[0]-a[0])*d/len,a[1]+(b[1]-a[1])*d/len,y];
    return {at,len,near:depth(at(len/2))>=0};
  });
  // Contact shadows and bevel of the concrete foundation
  for(let k=1;k<=15;k++){
    const d=k*.042;
    plane(box(-5-d+.25,-10-d+.32,5+d+.25,10+d+.32,-.44-d*.24),'#092e3510');
  }
  for(const {at,len,near} of walls)if(near){
    const a=at(0),b=at(len);
    plane([a,b,down(b),down(a)],grad(a,down(a),[[0,'#42665f'],[.27,'#102d30'],[1,len===10?'#17383c':'#081e21']]));
    line([at(0,-.12),at(len,-.12)],'#7e9c9b',.65);
  }
  plane(edges,grad([-5,-8],[4,9],[[0,'#148b81'],[.55,'#006d63'],[1,'#00594f']]));
  plane(edges,texture);
  for(let i=0;i<10;i+=2)plane(box(-5,i*2-10,5,i*2-8),'#93ffe607');
  // Cast shadows on the court surface, then the official 5 cm markings.
  c.save();path(edges,true);c.clip();
  const cast=([x,z,y])=>[x+y*.52,z+y*.31];
  for(const {at,len} of walls){
    plane([at(0),at(len),cast(at(len,3)),cast(at(0,3))],'#0033421e');
    for(let i=0;i<=len;i+=2)line([at(i),cast(at(i,3))],'#00212345',s*.076);
    line([cast(at(0,3)),cast(at(len,3))],'#00253338',s*.066);
    for(let i=0;i<5;i++){
      const n=(5-i)*.18;
      plane([at(0),at(len),[at(len)[0]*(1-n*.07),at(len)[1]*(1-n*.07)],[at(0)[0]*(1-n*.07),at(0)[1]*(1-n*.07)]],'#001a2420');
    }
  }
  plane([[-5,0],[5,0],[5.49,.29],[-4.52,.29]],'#002a2ba3');
  for(const z of [-6.95,6.95])plane(box(-5,z-.032,5,z+.032),white);
  plane(box(-.032,-7.15,.032,7.15),white);
  line([...edges,edges[0]],'#dceee9',Math.max(1,s*.12));
  c.restore();

  function wall({at,len,near}){
    const steel=near?'#102f33':'#224449';
    const bar=(a,b,t=.076)=>{
      line([a,b],steel,Math.max(1,s*t));
      line([a,b],'#aec5c669',Math.max(.35,s*t*.22));
    };
    for(let i=0;i<len;i+=2){
      const back=len===10,corner=back||i<4||i>=16;
      const gate=!back&&(i===8||i===10);
      const H=back?4:3;
      const top=corner?(back||i===0||i===18?3:2):0;
      const quad=(low,hi)=>[at(i,low),at(i+2,low),at(i+2,hi),at(i,hi)];
      if(top){
        const pane=quad(0,top);
        plane(pane,grad(at(i,0),at(i+2,top),[
          [0,'#17465546'],[.39,'#9bdfda31'],[.41,'#ffffff4d'],[.56,'#ecffff54'],[.58,'#b2d8d834'],[1,'#58889f41']
        ]));
        line([at(i,top),at(i+2,top)],'#547e7d',.94);
        line([at(i+.02,.08),at(i+.02,top-.03)],'#dcffffd6',1.18);
        for(const d of [i+.1,i+1.9])for(const y of [.23,top-.26]){
          line([at(d,y),at(d,y+.06)],'#193c42',Math.max(.9,s*.044));
        }
      }
      const low=gate?2.18:top;
      // Wire mesh in world coordinates, batched into one path per panel.
      plane(quad(low,H),near?'#23445112':'#17393e20');
      c.beginPath();
      const mesh=(a,b)=>{c.moveTo(...P(a));c.lineTo(...P(b))};
      const spacing=s>25?.104:.16;
      for(let d=i;d<i+2;d+=spacing)mesh(at(d,low),at(d,H));
      for(let y=low;y<H;y+=spacing)mesh(at(i,y),at(i+2,y));
      c.strokeStyle=near?'#19393975':'#1c3e428c';c.lineWidth=.48;c.stroke();
      if(low>0)bar(at(i,low),at(i+2,low),.052);
      bar(at(i,0),at(i,H),i===0?.12:.079);
      bar(at(i+2,0),at(i+2,H),.055);
      bar(at(i,H),at(i+2,H),.091);
      if(!gate)bar(at(i,0),at(i+2,0),.084);
    }
  }
  for(const w of walls)if(!w.near)wall(w);
  // Real six-second example, sub-sample interpolation for smooth camera scrubbing.
  const f=range((p-.49)/.51)*24,k=Math.min(23,Math.floor(f));
  const dots=tracks[k].map(([x,z],i)=>{
    const next=tracks[k+1][i],a=x-5+(next[0]-x)*(f-k),b=z-10+(next[1]-z)*(f-k);
    const pt=[a,b,0],lime=i<2;
    const color=lime?'#deff45':'#fff';
    const streak=tracks.slice(0,k+1).map(row=>[row[i][0]-5,row[i][1]-10]);
    c.lineJoin='round';line([...streak,pt],color,s*.069);c.lineJoin='miter';
    disc([a+.15,b+.14],s*.415,'#001c30a8');
    disc(pt,s*.59,lime?'#dfff4433':'#ffffff29');
    disc(pt,s*.59,color,true);
    return {pt,lime,color,i};
  });
  function token({pt:[x,z],lime}){
    const [a,b]=P([x,z,.37]),r=s*.36;
    const g=c.createRadialGradient(a-r*.36,b-r*.55,0,a,b,r);
    (lime?['#faffad','#dcfa37','#a5d600','#5c8721']:['white','#f6fcff','#c3dcdf','#6c939b']).forEach((col,i)=>g.addColorStop([0,.52,.79,1][i],col));
    c.beginPath();c.arc(a,b,r,0,PI*2);c.fillStyle=g;c.fill();
  }
  for(const d of dots)if(depth(d.pt)<0)token(d);
  const net=x=>[x,0,.88+.04*(x/5)**2];
  plane([[-5,0],[5,0],net(5),net(-5)],'#00151e89');
  for(let x=-5;x<=5;x+=.103)line([[x,0],net(x)],'#002124ba',.67);
  for(let j=.1;j<.88;j+=.1)line([[-5,0,j],[5,0,j]],'#072525ba',.64);
  for(let x of [-5,5])line([[x,0],[x,0,1.08]],'#102c32',Math.max(2,s*.128));
  line(Array.from({length:21},(_,i)=>net(-5+i*.5)),white,Math.max(1.7,s*.085));
  for(const d of dots)if(depth(d.pt)>=0)token(d);
  for(const w of walls)if(w.near)wall(w);
  // Separate an illustrative shot arc from the measured position paths.
  const arc=t=>[-1.1+t*3.34,-6.81+t*10.28,.65+13*t*(1-t)];
  if(p<.4){
    c.globalAlpha=1-smooth(p/.4);
    const end=.64+p*.83;
    c.setLineDash([s*.14,s*.14]);
    line(Array.from({length:56},(_,i)=>arc(end*i/55)),'#efff85',Math.max(1,s*.057));
    c.setLineDash([]);
    const [x,y]=P(arc(end)),r=Math.max(4,s*.21);
    c.beginPath();c.arc(x,y,r,0,PI*2);c.fillStyle='#edff45';c.fill();
    c.strokeStyle='#ffffbe';c.lineWidth=1;c.stroke();c.globalAlpha=1;
  }
  const opacity=smooth((p-.23)/.17)*(1-smooth((p-.65)/.14));
  if(opacity){
    c.globalAlpha=opacity;c.font='bold 14px "DM Sans", sans-serif';c.textAlign='center';
    for(const {pt,i} of dots){
      const [x,y]=P(pt),top=y-s*.7-32;
      c.beginPath();c.roundRect(x-21,top,42,24,7);c.fillStyle='#0a2728';c.fill();
      c.fillStyle=white;c.fillText('P'+(i+1),x,top+17);
    }
    c.globalAlpha=1;
  }
 };
}

function mount(root){
 const canvas=root.querySelector('canvas'),ctx=canvas.getContext('2d');
 if(!ctx){root.classList.add('still');return}
 const draw=renderer(ctx),controller=new AbortController(),{signal}=controller;
 const buttons=[...root.querySelectorAll('.scene-tabs button')],caption=root.querySelector('.scene-caption');
 const reduced=matchMedia('(prefers-reduced-motion: reduce)'),short=matchMedia('(max-height:650px)');
 const manual=()=>reduced.matches||short.matches;
 let frame=0,turn=0,progress=0,drag=null,spinTo=0;
 function paint(){
   frame=0;
   if(root.hidden||!root.isConnected)return;
   const w=canvas.clientWidth,h=canvas.clientHeight;
   if(!w||!h)return;
   const dpr=Math.min(devicePixelRatio||1,2);
   if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){
     canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
   }
   const distance=root.offsetHeight-root.firstElementChild.offsetHeight;
   if(!manual()&&distance>0)progress=range((document.querySelector('.site-header').offsetHeight-root.getBoundingClientRect().top)/distance);
   const active=Math.round(2*progress);
   buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===active)));
   const text=[manual()?'Ansicht auswählen':'Zum Drehen scrollen','Vier Spuren im Beispiel','Beispiel von 0:32 bis 0:38'][active];
   if(caption.textContent!==text)caption.textContent=text;
   if(turn!==spinTo){
     turn=reduced.matches||Math.abs(turn-spinTo)<.15?spinTo:turn+(spinTo-turn)*.19;
     schedule();
   }
   ctx.setTransform(dpr,0,0,dpr,0,0);draw(w,h,progress,turn);
   canvas.dataset.ready='true';root.querySelector('img').hidden=true;
 }
 function schedule(){if(!frame)frame=requestAnimationFrame(paint)}
 const observer=new ResizeObserver(schedule);observer.observe(canvas);
 window.addEventListener('scroll',schedule,{passive:true,signal});
 window.addEventListener('resize',schedule,{passive:true,signal});
 reduced.addEventListener('change',schedule,{signal});
 buttons.forEach((b,i)=>b.onclick=()=>{
   turn=spinTo=0;
   if(manual()){progress=i/2;schedule();return}
   const top=scrollY+root.getBoundingClientRect().top-document.querySelector('.site-header').offsetHeight;
   window.scrollTo({top:Math.max(0,top+i/2*(root.offsetHeight-root.firstElementChild.offsetHeight)),behavior:'smooth'});
   schedule();
 });
 root.querySelector('.spin').onclick=()=>{spinTo+=30;schedule()};
 canvas.onpointerdown=e=>{if(e.isPrimary){drag=[e.clientX,turn];canvas.setPointerCapture(e.pointerId)}};
 canvas.onpointermove=e=>{if(drag&&e.isPrimary){turn=spinTo=drag[1]+(e.clientX-drag[0])*.4;schedule()}};
 canvas.onlostpointercapture=()=>drag=null;
 root.dispose=()=>{controller.abort();observer.disconnect();cancelAnimationFrame(frame)};
 paint();
}

return {mount,camera};
})();
