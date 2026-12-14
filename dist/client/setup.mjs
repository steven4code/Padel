import {geometry} from './court.mjs';

export function setup(form,file,previous){
  const root=form.querySelector('#rear-preview');
  const start=form.querySelector('#upload-start');
  const mode=form.querySelector('#player-count');
  if(previous)mode.value=previous.mode;
  root.hidden=false;
  root.innerHTML=`
    <div class="glass-preview">
      <video playsinline muted preload="auto" aria-label="Standbild deiner Aufnahme"></video>
      <canvas tabindex="0" aria-label="Position mit den Pfeiltasten ändern und mit Enter bestätigen" hidden></canvas>
    </div>
    <div class="scrub"><span id="frame-time">0:00</span>
      <input type="range" min="0" max="1" step=".1" value="0" aria-label="Standbild auswählen" disabled>
      <span id="frame-end">–:––</span></div>
    <p class="frame-note" role="status">Vorschau wird geladen …</p>
    <div class="mark-tools" hidden>
      <button type="button" class="button button-light" id="mark-court">Court für Heatmap markieren</button>
      <div id="mark-steps" hidden>
        <div class="mark-progress" aria-hidden="true"><span></span><span></span><span></span><span></span></div>
        <div class="mark-guide">
          <svg aria-hidden="true" viewBox="0 0 90 76" width="72" height="62">
            <path d="M25 5h40l21 66H4Z" fill="#087454"/>
            <path d="M22 15h46M9 55h72M45 15v40M16 32h58" stroke="white" fill="none" stroke-width="1.5"/>
            <circle cx="22" cy="15" r="5"/><circle cx="68" cy="15" r="5"/>
            <circle cx="9" cy="55" r="5"/><circle cx="81" cy="55" r="5"/>
          </svg>
          <p id="mark-instruction" aria-live="polite"></p>
        </div>
        <div class="frame-controls"><button class="inline-button" id="undo-mark" type="button">Letzten Punkt löschen</button>
        <button type="button" id="cancel-mark" class="inline-button">Überspringen</button></div>
      </div>
    </div>`;
  const el=sel=>root.querySelector(sel);
  const video=el('video'),canvas=el('canvas'),ctx=canvas.getContext('2d');
  const slider=el('input'),note=el('.frame-note'),tools=el('.mark-tools');
  const mark=el('#mark-court'),undo=el('#undo-mark'),steps=el('#mark-steps'),message=el('#mark-instruction');
  const url=URL.createObjectURL(file);
  let points=[],cursor=null,active=false,ready=false,valid=null;
  const labels=['Ferne Aufschlaglinie links','Ferne Aufschlaglinie rechts','Nahe Aufschlaglinie links','Nahe Aufschlaglinie rechts'];
  const stamp=t=>[...(t>=3600?[Math.floor(t/3600)]:[]),Math.floor(t/60)%60,Math.floor(t%60)]
    .map((v,i)=>String(v).padStart(i?2:1,'0')).join(':');
  function showTime(){
    const t=stamp(Number(slider.value));
    el('#frame-time').textContent=t;
    slider.setAttribute('aria-valuetext',t+' von '+stamp(video.duration));
  }
  function draw(){
    const w=canvas.width,h=canvas.height,scale=w/Math.max(260,canvas.clientWidth);
    ctx.clearRect(0,0,w,h);
    ctx.lineWidth=2*scale;
    const line=(a,b,color)=>{
      ctx.beginPath();ctx.moveTo(w*a[0],h*a[1]);ctx.lineTo(w*b[0],h*b[1]);ctx.strokeStyle=color;ctx.stroke();
    };
    if(valid){
      const {image}=geometry(valid);
      for(const x of [0,5,10])line(image([x,x===5?3.05:0]),image([x,x===5?16.95:20]),'#d6f775');
      for(const y of [0,3.05,10,16.95,20])line(image([0,y]),image([10,y]),y===10?'#fff':'#d6f775');
    }else if(points.length>=2)line(points[0],points[1],'#d6f775');
    function dot([x,y],size){
      ctx.beginPath();ctx.arc(w*x,h*y,size*scale,0,Math.PI*2);ctx.strokeStyle='#132d25';ctx.fillStyle='#d6f775';ctx.fill();ctx.stroke();
    }
    points.forEach(p=>dot(p,5));
    if(cursor){
      dot(cursor,4);
      const side=Math.min(88*scale,h*.52),cx=cursor[0]*w,cy=cursor[1]*h;
      const x=cursor[0]>.5?side/2+6*scale:w-side/2-6*scale,y=side/2+6*scale;
      ctx.save();ctx.translate(x,y);ctx.beginPath();ctx.arc(0,0,side/2,0,Math.PI*2);
      ctx.strokeStyle='#fff';ctx.stroke();ctx.clip();ctx.fillStyle='#132d25';ctx.fillRect(-side/2,-side/2,side,side);
      ctx.drawImage(video,-cx*3,-cy*3,w*3,h*3);
      ctx.strokeStyle='#d6f775';ctx.lineWidth=scale;ctx.beginPath();
      ctx.moveTo(-side/3,0);ctx.lineTo(side/3,0);ctx.moveTo(0,-side/3);ctx.lineTo(0,side/3);ctx.stroke();ctx.restore();
    }
  }
  function update(){
    valid=null;
    canvas.hidden=!active;mark.hidden=active;steps.hidden=!active;
    undo.disabled=points.length===0;
    slider.disabled=!ready||active;
    el('.scrub').hidden=note.hidden=active;
    if(ready&&!active)note.textContent=video.videoWidth<=video.videoHeight
      ? 'Im Hochformat können die Seiten fehlen. Prüfe, ob die Füße aller Spieler sichtbar sind.'
      : mode.value==='4'?'Markiere beide Aufschlaglinien für die Courtansicht. Ohne Markierung liegt die Heatmap im Videobild.'
        :'Prüfe, ob die Füße beider Spieler sichtbar sind.';
    [...el('.mark-progress').children].forEach((step,i)=>step.classList.toggle('filled',i<points.length));
    el('.mark-guide').querySelectorAll('circle').forEach((dot,i)=>{
      dot.classList.toggle('marked',i<points.length);
      dot.classList.toggle('next',i===points.length);
    });
    if(active){
      if(points.length===4){
        try{
          geometry(points);
          valid=points.slice();
          message.textContent='4 von 4 / Prüfe die grünen Linien. Weiß zeigt das Netz am Boden.';
        }catch(e){message.textContent=e.message}
      }else message.textContent=(points.length+1)+' von 4 / '+labels[points.length]+'. Tippe auf das Linienende. Halten öffnet die Lupe.';
      draw();
    }
    start.disabled=!ready||(active&&!valid);
  }
  const point=e=>{
    const rect=canvas.getBoundingClientRect();
    const bound=v=>Math.min(1,Math.max(0,v));
    return [bound((e.clientX-rect.left)/rect.width),bound((e.clientY-rect.top)/rect.height)];
  };
  canvas.onpointerdown=e=>{
    if(!e.isPrimary||points.length===4)return;
    canvas.setPointerCapture(e.pointerId);cursor=point(e);draw();
  };
  canvas.onpointermove=e=>{if(canvas.hasPointerCapture(e.pointerId)){cursor=point(e);draw()}};
  canvas.onpointercancel=()=>{cursor=null;draw()};
  canvas.onpointerup=e=>{
    if(!canvas.hasPointerCapture(e.pointerId)||!cursor)return;
    points.push(point(e));cursor=null;update();
  };
  canvas.onkeydown=e=>{
    if(points.length>=4||!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Enter',' '].includes(e.key))return;
    e.preventDefault();cursor||=[.5,.5];
    if(e.key==='Enter'||e.key===' '){points.push(cursor);cursor=null;update();return}
    const axis=['ArrowLeft','ArrowRight'].includes(e.key)?0:1;
    cursor[axis]=Math.min(1,Math.max(0,cursor[axis]+(['ArrowLeft','ArrowUp'].includes(e.key)?-1:1)*(e.shiftKey ? .02 : .002)));
    draw();
  };
  mark.onclick=()=>{active=true;update();canvas.focus({preventScroll:true})};
  undo.onclick=()=>{points.pop();cursor=null;update();canvas.focus({preventScroll:true})};
  const reset=()=>{active=false;points=[];cursor=null;tools.hidden=!ready||mode.value!=='4';update()};
  mode.onchange=reset;el('#cancel-mark').onclick=()=>{reset();mark.focus({preventScroll:true})};
  slider.oninput=()=>{showTime();video.currentTime=Number(slider.value)};
  let supported=false;
  video.onloadedmetadata=()=>{
    start.disabled=true;
    const w=video.videoWidth,h=video.videoHeight;
    if(!w||!h||!(video.duration>=.5&&video.duration<=10800)||w*h>4096*2304){
      note.textContent='Wähle eine Aufnahme von 0,5 Sekunden bis drei Stunden mit maximal 4K.';return;
    }
    supported=true;
    canvas.width=1280;canvas.height=Math.round(1280*h/w);
    slider.max=String(Math.max(0,video.duration-.1));
    slider.value=String(previous?.time??Math.min(video.duration*.25,3));
    if(Number(slider.value)>0)video.currentTime=Number(slider.value);
    el('#frame-end').textContent=stamp(video.duration);
    showTime();
  };
  video.onloadeddata=video.onseeked=()=>{
    if(supported&&!ready){
      ready=true;
      if(previous?.active&&mode.value==='4'){
        active=true;points=previous.points.slice();tools.hidden=false;update();
      }else reset();
    }
  };
  video.onerror=()=>{supported=ready=false;reset();note.textContent='Dieses Gerät kann die Aufnahme nicht öffnen. Probiere einen MP4-Export mit H.264.'};
  const timeout=setTimeout(()=>{
    if(ready||video.error||(!supported&&video.readyState>0))return;
    note.textContent='Kein Standbild verfügbar. Du kannst direkt starten oder die Datei als H.264-MP4 exportieren.';
    if((supported||video.readyState===0)&&!previous?.active)start.disabled=false;
    if(previous?.active)note.textContent='Kein Standbild verfügbar. Wähle die Datei neu, um den Court zu prüfen.';
  },15000);
  video.src=url;
  return {points:()=>valid,
    snapshot:()=>ready?{active,points:points.slice(),mode:mode.value,time:Number(slider.value)}:previous,
    dispose(){
      clearTimeout(timeout);
      video.onloadedmetadata=video.onloadeddata=video.onseeked=video.onerror=mode.onchange=null;
      video.removeAttribute('src');video.load();URL.revokeObjectURL(url);
      root.replaceChildren();root.hidden=true;
    }
  };
}
