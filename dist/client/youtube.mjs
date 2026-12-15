// A share URL identifies a player, not a video byte stream.
// Build every destination from the ID. Never proxy an arbitrary visitor URL.
export function parseYouTube(input){
  if(typeof input!=='string')return null;
  const text=input.trim();
  if(!text||text.length>2048||/[\s\\]/.test(text))return null;
  let u;
  try{u=new URL(/^https?:\/\//i.test(text)?text:'https://'+text)}catch{return null}
  if(u.username||u.password||u.port)return null;
  const host=u.hostname.replace(/^www\./,'');
  let id;
  if(host==='youtu.be')id=u.pathname.slice(1);
  else if(['youtube.com','m.youtube.com','music.youtube.com','youtube-nocookie.com'].includes(host)){
    id=u.pathname==='/watch'?u.searchParams.get('v'):u.pathname.match(/^\/(?:shorts|embed|live)\/([\w-]{11})\/?$/)?.[1];
  }
  if(!id||!/^[-\w]{11}$/.test(id))return null;
  const t=u.searchParams.get('t')||u.searchParams.get('start')||u.hash.slice(1).replace(/^t=/,'');
  const parts=/^(?:(\d{1,3})h)?(?:(\d{1,3})m)?(?:(\d{1,6})s?)?$/.exec(t);
  const start=parts?(+parts[1]||0)*3600+(+parts[2]||0)*60+(+parts[3]||0):0;
  return {id,watch:'https://www.youtube.com/watch?v='+id+(start?'&t='+start+'s':''),
    embed:'https://www.youtube-nocookie.com/embed/'+id+'?playsinline=1&start='+start};
}

export const guests=['A1','A2','B1','B2'];
export function guestSummary(events){
  const players=guests.map(()=>({winner:0,created:0,forced:0,unforced:0,double:0}));
  const team=[0,0];
  for(const {actor,kind,by} of events){
    if(!Number.isInteger(actor)||!players[actor]||!['winner','unforced','forced','double'].includes(kind))throw Error('Aktion prüfen.');
    const side=actor<2?0:1;
    if(kind==='forced'){
      if(!Number.isInteger(by)||!players[by]||(actor<2)===(by<2))throw Error('Wähle den Gegner, der den Fehler erzwungen hat.');
      players[by].created++;
    }
    players[actor][kind]++;
    team[kind==='winner'?side:1-side]++;
  }
  return {team,players};
}

export function linkReview({modal,showModal,prepare,choose,initial}){
  showModal('YouTube analysieren','',`
    <form class="yt-entry">
      <label for="yt-link">Videolink</label>
      <div><input id="yt-link" placeholder="https://youtu.be/…" required inputmode="url" autocomplete="off" maxlength="2048">
      <button type="submit" class="button button-dark">Öffnen</button></div>
      <small>Beim Öffnen wird der Player von YouTube geladen.</small>
    </form>
    <p class="yt-error" role="alert"></p>
    <div class="yt-review" hidden>
      <iframe allow="fullscreen; encrypted-media; picture-in-picture" title="Padel auf YouTube" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>
      <div class="yt-actions">
        <a target="_blank" rel="noopener noreferrer">Auf YouTube öffnen</a>
        <button type="button" class="inline-button" id="yt-reset">Link ändern</button>
      </div>
      <h3>Automatische Bildanalyse</h3>
      <p class="yt-info"></p>
      <video playsinline muted hidden aria-label="Vorschau des freigegebenen Tabs"></video>
      <div class="yt-actions">
        <button type="button" class="button button-dark" id="yt-share">YouTube-Tab wählen</button>
        <button type="button" class="inline-button" id="yt-cancel" hidden>Verwerfen</button>
        <button type="button" class="inline-button" id="yt-file">Datei auswählen</button>
      </div>
      <p role="status" id="yt-status"></p>
      <details class="yt-manual">
        <summary>Punkte direkt am Player auswerten</summary>
        <p>Markiere nur entschiedene Punkte. Ein erster Fehlaufschlag zählt nicht. Die Gastwertung bleibt getrennt von euren Profilen.</p>
        <form class="yt-point">
          <label>Letzter Spieler<select name="actor"></select></label>
          <label>Aktion<select name="kind"><option value="winner">Winner</option><option value="unforced">Unerzwungener Fehler</option><option value="forced">Erzwungener Fehler</option><option value="double">Doppelfehler</option></select></label>
          <label hidden>Druck von<select name="by"></select></label>
          <button type="submit" class="button button-dark">Punkt zählen</button>
        </form>
        <output></output>
        <div class="yt-actions"><button type="button" class="inline-button" id="yt-undo">Zurücknehmen</button>
        <button type="button" class="inline-button" id="yt-export">Daten speichern</button></div>
        <small>Speichere die Auswertung vor dem Schließen als JSON.</small>
      </details>
    </div>`);
  const el=q=>modal.querySelector(q);
  const form=el('.yt-entry'),link=el('#yt-link'),review=el('.yt-review'),error=el('.yt-error');
  const share=el('#yt-share'),cancel=el('#yt-cancel'),reset=el('#yt-reset'),status=el('#yt-status');
  const video=el('video'),frame=el('iframe'),file=el('#yt-file'),manual=el('.yt-manual');
  const tracker=el('.yt-point'),{actor,kind,by}=tracker.elements;
  const output=el('output'),undo=el('#yt-undo'),save=el('#yt-export');
  let source,stream,recorder,alive=true,clock,events=[];
  const supported=navigator.mediaDevices?.getDisplayMedia&&globalThis.MediaRecorder?.isTypeSupported?.('video/mp4');
  share.hidden=!supported;
  el('.yt-info').textContent=supported?
    'Öffne das Video im eigenen YouTube-Tab und pausiere es im Vollbild. Wähle hier nur diesen Tab aus. Starte die Aufnahme und spiele das Match in normalem Tempo ab. Jarvis prüft anschließend die aufgezeichneten Bilder. Nutze nur freigegebene Inhalte.':
    'Für Körperpunkte und Heatmaps wähle die Videodatei oder nutze die Tabfreigabe in Chrome am Computer. Du kannst Punkte hier direkt auswerten.';
  function stop(){
    clearInterval(clock);
    stream?.getTracks().forEach(t=>t.stop());
    stream=null;
    video.srcObject=null;manual.hidden=frame.hidden=false;
    if(alive&&modal.open&&source&&!frame.hasAttribute('src'))frame.src=source.embed;
    video.hidden=cancel.hidden=true;
    reset.disabled=file.disabled=share.disabled=false;
    share.textContent='YouTube-Tab wählen';
  }
  function discard(){
    const old=recorder;recorder=null;
    if(old?.state==='recording')old.stop();
    stop();
  }
  function dispose(){alive=false;discard();frame.removeAttribute('src')}
  modal.addEventListener('close',dispose,{once:true});
  window.addEventListener('pagehide',dispose,{once:true});
  modal.addEventListener('close',()=>window.removeEventListener('pagehide',dispose),{once:true});
  form.onsubmit=e=>{
    e.preventDefault();
    source=parseYouTube(link.value);
    error.textContent=source?'':'Bitte füge einen YouTube-Link zu einem einzelnen Video ein.';
    if(!source)return;
    frame.src=source.embed;
    el('a').href=source.watch;
    form.hidden=true;review.hidden=false;
    paint();
  };
  reset.onclick=()=>{
    if(events.length&&!confirm('Bisherige Gastwertung verwerfen?'))return;
    events=[];manual.open=false;frame.removeAttribute('src');
    error.textContent=status.textContent='';review.hidden=true;form.hidden=false;link.focus();
  };
  file.onclick=()=>{if(events.length&&!confirm('Gastwertung verwerfen und Datei wählen?'))return;modal.close();choose()};
  cancel.onclick=()=>{discard();status.textContent='Freigabe beendet. Keine Aufnahme übernommen.'};
  share.onclick=async()=>{
    error.textContent=status.textContent='';
    if(recorder){share.disabled=true;if(recorder.state==='recording')recorder.stop();return}
    if(!stream){
      if(events.length&&!confirm('Hast du die Gastwertung gespeichert? Die Bildanalyse öffnet eine neue Ansicht.'))return;
      share.disabled=reset.disabled=file.disabled=true;
      try{
        const picked=await navigator.mediaDevices.getDisplayMedia({
          video:{displaySurface:'browser',frameRate:{ideal:30,max:30},width:{max:1920},height:{max:1080}},
          audio:false,selfBrowserSurface:'exclude',surfaceSwitching:'exclude',monitorTypeSurfaces:'exclude'
        });
        if(!alive||!modal.open||!review.isConnected||review.hidden){picked.getTracks().forEach(t=>t.stop());return}
        stream=picked;
        const track=picked.getVideoTracks()[0];
        if(track.getSettings().displaySurface!=='browser'){
          stop();status.textContent='Bitte nur den YouTube-Tab freigeben. Die Freigabe wurde beendet.';return;
        }
        track.onended=()=>{
          if(recorder?.state==='recording')recorder.stop();
          else if(!recorder){stop();status.textContent='Freigabe beendet.'}
        };
        frame.removeAttribute('src');
        video.srcObject=stream;video.hidden=cancel.hidden=false;manual.hidden=true;frame.hidden=true;
        reset.disabled=file.disabled=true;
        await video.play();
        if(!alive||stream!==picked)return;
        share.disabled=false;share.textContent='Aufnahme starten';
        status.textContent='Prüfe, ob nur der richtige Court zu sehen ist. Aufgenommen wird das gesamte Tab-Bild ohne Ton. Erst „Analyse starten“ speichert das Video auf deiner privaten Site.';
      }catch{stop();status.textContent='Keine Tabfreigabe. Versuche es in Chrome am Computer oder wähle die Originaldatei.'}
      return;
    }
    const parts=[];
    let size=0;
    try{
      const current=recorder=new MediaRecorder(stream,{mimeType:'video/mp4',videoBitsPerSecond:3500000});
      current.ondataavailable=e=>{
        if(current!==recorder||!e.data.size)return;
        parts.push(e.data);size+=e.data.size;
        if(size>1.8e9&&current.state==='recording')current.stop();
      };
      current.onerror=()=>{discard();status.textContent='Aufnahme fehlgeschlagen. Nutze die Originaldatei.'};
      current.onstop=()=>{
        if(recorder!==current||!alive)return;
        recorder=null;stop();
        if(!size||!modal.open||!review.isConnected){status.textContent='Keine Bilder aufgezeichnet.';return}
        const clip=new File(parts,['YouTube-'+source.id+'.mp4'],{type:'video/mp4'});
        modal.close();prepare(clip,{tabCapture:true});
      };
      current.start(2000);
      share.textContent='Stoppen und prüfen';
      const began=performance.now();
      status.textContent='Aufnahme ohne Ton. Spiele das Video im gewählten Tab ab. Bei 1,8 GB oder knapp drei Stunden stoppt die Aufnahme.';
      clock=setInterval(()=>{
        const elapsed=Math.floor((performance.now()-began)/1000);
        status.textContent='Aufnahme läuft seit '+Math.floor(elapsed/60)+':'+String(elapsed%60).padStart(2,'0')+' min. Zum Beenden hier stoppen oder die Freigabe beenden.';
        if(elapsed>=10790&&current.state==='recording')current.stop();
      },1000);
    }catch{discard();status.textContent='Dieser Browser kann keine MP4 aufnehmen. Nutze eine Datei.'}
  };
  guests.forEach((v,i)=>actor.add(new Option(v,i)));
  function options(){
    by.parentElement.hidden=kind.value!=='forced';
    by.replaceChildren();
    guests.forEach((v,i)=>{if((i<2)!==(+actor.value<2))by.add(new Option(v,i))});
  }
  actor.onchange=kind.onchange=options;options();
  function paint(){
    const {team,players}=guestSummary(events);
    output.innerHTML=`<strong>Team A ${team[0]} : ${team[1]} Team B</strong>
    <table><thead><tr><th>Spieler</th><th>Winner</th><th>Druck</th><th>FE</th><th>UE</th><th>DF</th></tr></thead>
    <tbody>${players.map((p,i)=>`<tr><th>${guests[i]}</th><td>${p.winner}</td><td>${p.created}</td><td>${p.forced}</td><td>${p.unforced}</td><td>${p.double}</td></tr>`).join('')}</tbody></table>
    <small>FE und UE sind erzwungene und unerzwungene Fehler. DF zählt Doppelfehler.</small>`;
    undo.disabled=save.disabled=!events.length;
  }
  tracker.onsubmit=e=>{
    e.preventDefault();
    events.push({actor:+actor.value,kind:kind.value,by:kind.value==='forced'?+by.value:null});paint();
  };
  undo.onclick=()=>{events.pop();paint()};
  save.onclick=()=>{
    const a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob([JSON.stringify({video:source.watch,guests,events,...guestSummary(events)},null,2)],{type:'application/json'}));
    a.download='Gastwertung-'+source.id+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
  };
  if(initial)link.value='https://www.youtube.com/watch?v='+initial;
  link.focus();
}
