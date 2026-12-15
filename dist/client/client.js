document.body.classList.add('hosted');
const helpButton=document.getElementById('site-help');
helpButton.hidden=false;
helpButton.onclick=()=>{
  showModal('Hilfe','Jarvis Padel',`
  <div class="help-text">
    <h3>Dein erstes Video</h3>
    <p>Teste zuerst einen 30-Sekunden-Clip. Wähle dein Video aus, prüfe das Bild und starte die Analyse. Die Namen ordnest du danach zu.</p>
    <button class="inline-button" id="show-camera" type="button">Tipps zur Aufnahme </button>
    <h3>Privater Speicher</h3>
    <p>Im lokalen Testserver bleiben Videos und Ergebnisse bis zum Neustart im Arbeitsspeicher. Die Analyse läuft auf deinem Gerät. Unter „Spiele“ kannst du deine Videos öffnen oder löschen.</p>
    <h3>Auf dem Home-Bildschirm</h3>
    <p>Öffne die Site in Safari. Tippe auf „Teilen“ und dann auf „Zum Home-Bildschirm“. In Chrome auf Android findest du die Option im Menü.</p>

    <a class="inline-button" href="konzept.html">Messmethoden ${icon('arrow-up')}</a>
  </div>`);
  modal.querySelector('#show-camera').onclick=cameraHelp;
};

function cameraHelp(){
  showModal('So filmst du dein Spiel','Eine Kamera',`
    <div class="camera-advice">
      <svg viewBox="0 0 130 200" role="img" aria-label="Kamera mittig an der kurzen Rückwand mit Blick über das Netz">
        <rect x="20" y="6" width="90" height="180" rx="3" fill="#087454"/>
        <path d="M65 190 6 0H124L65 190" fill="#b5ec84" opacity=".22"/>
        <path d="M20 34H110M20 158H110M65 34V158" fill="none" stroke="#fff" stroke-width="1.5"/>
        <path d="M16 96H114" stroke="#d6f775" stroke-width="3"/>
        <g fill="#e1fc88"><circle cx="45" cy="69" r="5"/><circle cx="86" cy="26" r="5"/></g>
        <g fill="#fff"><circle cx="41" cy="164" r="5"/><circle cx="85" cy="128" r="5"/></g>
        <rect x="51" y="183" width="28" height="15" rx="4" fill="#132d25" stroke="white"/><circle cx="65" cy="190.5" r="4" fill="#d6f775"/>
      </svg>
      <div><p>Befestige das Handy mittig an der kurzen Glaswand. Filme im Querformat leicht nach unten.</p>
      <p>Wähle 1080p mit 30 Bildern pro Sekunde. Teste 0,5×, wenn bei 1× die nahen Ecken fehlen.</p>
      <p>Prüfe, ob beide Aufschlaglinien und alle vier Spieler bis zu den Füßen sichtbar sind. Vermeide Spiegelungen.</p></div>
    </div>
    <details class="camera-help"><summary>Mit zwei Kameras filmen</summary>
      <p class="dialog-intro">Für zwei Feldhälften kannst du die Aufnahmen lokal abgleichen. Die automatische Analyse verarbeitet jeweils ein Video.</p>
      <button type="button" class="inline-button" data-action="start-import">Zwei Videos abgleichen </button>
    </details>`);
}

let videoSetup,jobInProgress,pendingSelection,tabClipURL;
let jobError='';
function clearVideoSetup(){
  if(tabClipURL){URL.revokeObjectURL(tabClipURL);tabClipURL=null}
  if(videoSetup && pendingSelection)pendingSelection.view=videoSetup.snapshot();
  videoSetup?.dispose();
  videoSetup=null;
}
async function siteApi(path='',method='GET',body,signal,headers){
  let res;
  try { res=await fetch('/api/videos'+path,{method,body,signal,headers,cache:'no-store'}); }
  catch(e){
    if(signal?.aborted)throw e;
    throw Error('Keine Verbindung zum Videospeicher. Prüfe deine Internetverbindung.');
  }
  if(res.status===409)throw Error('Stand geändert. Öffne das Spiel erneut, bevor du speicherst.');
  if(!res.ok || !res.headers.get('Content-Type')?.includes('application/json')){
    throw Error(res.status===401?'Bitte melde dich erneut bei ChatGPT an.':'Zugriff auf den privaten Videospeicher fehlgeschlagen. Prüfe deine Verbindung und versuche es erneut.');
  }
  const result=await res.json();
  return result;
}

async function runSiteJob(file,entry,count,points=null){
  if(jobInProgress)return;
  jobError='';
  if(file)pendingSelection=null;
  document.body.classList.add('analyzing');
  const active=jobInProgress={name:file?.name||entry.name,stage:'Vorbereiten',percent:0,abort:new AbortController()};
  const signal=active.abort.signal;
  function progress(stage,percent){
    signal.throwIfAborted();
    active.stage=stage;
    active.percent=Math.max(active.percent,Math.min(100,Math.floor(percent)));
    updateProgress();
  }
  if(state.route==='upload')render();
  else location.hash='upload';
  window.scrollTo(0,0);
  let lock,done=false;
  try{
    lock=await navigator.wakeLock?.request('screen').catch(()=>null);
    signal.throwIfAborted();
    if(file){
      progress('Video hochladen',0);
      entry=await siteApi('','POST',JSON.stringify({name:file.name,size:file.size,count,points}),signal);
      const stride=8*1024*1024;
      for(let offset=0;offset<file.size;offset+=stride){
        signal.throwIfAborted();
        for(let attempt=0;;attempt++){
          try{await siteApi('/'+entry.id+'/part?offset='+offset,'PUT',file.slice(offset,offset+stride,file.type||'video/mp4'),signal);break}
          catch(e){
            signal.throwIfAborted();
            if(attempt>=2)throw e;
            await new Promise(r=>setTimeout(r,1200*(attempt+1)));
            signal.throwIfAborted();
          }
        }
        progress('Video hochladen',20*Math.min(1,(offset+stride)/file.size));
      }
      entry=await siteApi('/'+entry.id+'/finish','POST');
    }
    const base='/'+entry.id,offset=file?20:0;
    signal.throwIfAborted();
    const {analyze}=await import('./analyze.mjs');
    const data=await analyze(file||'/api/videos'+base+'/video.mp4',entry.count||count,
      (stage,percent)=>progress(stage,offset+(98-offset)*percent/100),signal,entry.points||points);
    if(file)data.result.videoKey=await (await import('./protocol.mjs')).videoKey(file);
    progress('Analyse speichern',98);
    await siteApi(base+'/reference.jpg','PUT',data.still,signal);
    await siteApi(base+'/poses.json','PUT',new Blob([JSON.stringify(data.poses)],{type:'application/json'}),signal);
    progress('Analyse speichern',99);
    await siteApi(base+'/result.json','PUT',new Blob([JSON.stringify(data.result)],{type:'application/json'}),undefined,{'X-Video-Duration':String(data.result.duration_s)});
    done=true;
  }catch(e){
    jobError=signal.aborted?'Vorgang angehalten. Vollständig hochgeladene Videos kannst du erneut analysieren.':e.message;
  }finally{
    await lock?.release().catch(()=>{});
    jobInProgress=null;
    document.body.classList.remove('analyzing');
    if(modal.open&&modal.querySelector('#stop-job'))modal.close();
    if(state.route==='upload' && done)location.hash='video-'+entry.id;
    else if(['upload','spiele'].includes(state.route))render();
    else say(done?'Deine Analyse ist unter Spiele verfügbar.':jobError);
  }
}
function updateProgress(){
  const view=main.querySelector('#active-job');
  if(!view||!jobInProgress)return;
  const {percent,stage,abort}=jobInProgress;
  if(view.querySelector('progress').value===percent && view.querySelector('h1').textContent===stage && !abort.signal.aborted)return;
  view.querySelector('progress').value=percent;
  view.querySelector('output').textContent=percent+' %';
  const label=view.querySelector('h1');
  const current=abort.signal.aborted?'Wird angehalten …':stage;
  if(label.textContent!==current)label.textContent=current;
  view.querySelector('button').disabled=abort.signal.aborted||percent>=98;
}
function mountProgress(job){
  main.innerHTML=`<section class="task-screen" id="active-job">
    <img alt="" src="assets/court-glass.svg" width="600" height="354">
    <h1 role="status"></h1><p class="file-title-text">${escapeText(job.name)}</p>
    <div class="progress-row"><progress max="100" aria-label="Gesamtfortschritt"></progress><output aria-live="off"></output></div>
    <p>Lass die App geöffnet und den Bildschirm an. Die Analyse läuft auf deinem Gerät.</p>
    <button type="button" class="inline-button">Anhalten</button>
  </section>`;
  updateProgress();
  main.querySelector('#active-job button').onclick=()=>{
    showModal('Analyse anhalten?', 'Videoanalyse', `<p class="dialog-intro">Bei einem unvollständigen Upload musst du die Datei erneut auswählen. Ein bereits gespeichertes Video kannst du später neu analysieren.</p>
      <div class="dialog-actions"><button class="button button-light" type="button" data-action="close">Weiterlaufen lassen</button><button type="button" class="button danger" id="stop-job">Anhalten</button></div>`);
    modal.querySelector('#stop-job').onclick=()=>{
      modal.close();
      if(jobInProgress===job&&job.percent<98){job.abort.abort();updateProgress()}
    };
  };
}



function libraryRow(entry,compact){
  const {id,status,name,created}=entry;
  const ready=status==='complete',resume=status==='ready';
  const date=new Date(created).toLocaleDateString('de-DE',{day:'numeric',month:'short',year:'numeric'});
  const info=ready?date+' / Analyse verfügbar':resume?'Gespeichert / Analyse starten':'Upload unterbrochen / Neu wählen';
  const preview=ready?`<img loading="lazy" src="/api/videos/${id}/reference.jpg" alt="">`:icon(resume?'film':'file');
  const tag=resume?'button':'a';
  return `<article class="library-entry">
    <${tag} class="menu-row" ${resume?'type="button"':`href="${ready?'#video-'+id:'#upload'}"`}>
      <span class="menu-symbol thumb">${preview}</span>
      <span><strong>${escapeText(name)}</strong><small>${info}</small></span>
      ${compact?icon('chevron'):''}
    </${tag}>
    ${compact?'':`<button class="round-control delete" type="button" aria-label="${escapeText(name)} löschen">${icon('trash')}</button>`}
  </article>`;
}

function deleteVideo(entry,list){
  showModal('Video löschen?', 'Meine Spiele', `<p class="dialog-intro">„${escapeText(entry.name)}“ und die zugehörige Analyse werden dauerhaft aus deiner privaten Site entfernt.</p>
    <p class="form-error" role="alert"></p>
    <div class="dialog-actions"><button type="button" class="button button-light" data-action="close">Abbrechen</button><button type="button" class="button danger" id="confirm-delete">Löschen</button></div>`);
  const confirm=modal.querySelector('#confirm-delete'),error=modal.querySelector('.form-error');
  confirm.onclick=async()=>{
    confirm.disabled=true;
    try{
      await siteApi('/'+entry.id,'DELETE');
      if(confirm.isConnected)modal.close();
      if(list.isConnected)await loadLibrary(list,false);
      say('Video gelöscht.');
    }catch(e){error.textContent=e.message;confirm.disabled=false}
  };
}

async function loadLibrary(list,compact){
  if(jobInProgress){
    list.innerHTML=`<a class="menu-row inset" href="#upload"><span class="menu-symbol">${icon('analysis')}</span><span><strong>Analyse läuft</strong><small>Fortschritt ansehen</small></span></a>`;
    return;
  }
  try{
    const jobs=await siteApi();
    if(!list.isConnected)return;
    const entries=compact?jobs.slice(0,1):jobs;
    if(!entries.length){
      list.innerHTML=compact?'':`<section class="library-empty inset">
        <h2>Noch keine Videos</h2><p>Hier findest du deine Spiele und Analysen.</p>
        <a class="inline-button" href="#upload">Erstes Video auswählen </a>
      </section>`;
      return;
    }
    const header=compact?`<div class="section-title"><h2>Zuletzt</h2><a href="#spiele" class="inline-button">Alle Spiele </a></div>`:'';
    list.innerHTML=header+`<div class="inset">${entries.map(entry=>libraryRow(entry,compact)).join('')}</div>`;
    list.querySelectorAll('.library-entry').forEach((row,i)=>{
      const entry=entries[i];
      if(entry.status==='ready')row.querySelector('.menu-row').onclick=()=>runSiteJob(null,entry,entry.count||4);
      if(!['complete','ready'].includes(entry.status) && compact)row.querySelector('.menu-row').onclick=e=>{
        e.preventDefault();
        main.querySelector('#upload-video').click();
      };
      if(!compact)row.querySelector('.delete').onclick=()=>deleteVideo(entry,list);
    });
  }catch(e){
    list.innerHTML=`<div class="library-empty inset"><p role="alert">${escapeText(e.message)}</p>
      <button type="button" class="inline-button">Erneut versuchen</button></div>`;
    list.querySelector('button').onclick=()=>loadLibrary(list,compact);
  }
}
function mountLibrary(){
  main.innerHTML=`<h1>Meine Spiele</h1>
    ${jobError?`<p class="form-error" role="alert">${escapeText(jobError)}</p>`:''}
    <div class="video-library"><p role="status">Videos werden geladen …</p></div>
`;
  jobError='';
  return loadLibrary(main.querySelector('.video-library'),false);
}

function invalidFile(file){
  if(!file||!file.size)return 'Diese Datei ist leer. Wähle ein anderes Video.';
  if(!/\.(mov|mp4)$/i.test(file.name))return 'Wähle ein Video im Format MOV oder MP4.';
  if(file.size>12*1024**3)return 'Diese Datei ist größer als 12 GB. Wähle einen kürzeren Ausschnitt.';
  if(file.name.length>150)return 'Kürze den Dateinamen auf höchstens 150 Zeichen.';
  return '';
}

function mountSite(){
  if(jobInProgress)return mountProgress(jobInProgress);
  main.innerHTML=`<form id="send-video">
      <section id="choose-screen">
        <div class="studio">
          <div class="studio-view">
            <div class="studio-copy">
              <h1>Dein Match<br><span>im Detail.</span></h1>
              <p>Sieh, wer die Punkte macht, wo Fehler entstehen und wie sich dein Spiel entwickelt.</p>
              <div class="studio-actions">
                <label class="choose-button primary" for="upload-video">
                  ${icon('file')} Video auswählen
                  <input type="file" id="upload-video" accept="video/mp4,video/quicktime,.mov,.mp4" aria-describedby="pick-info">
                </label>
                <button type="button" class="studio-demo" id="use-youtube">${icon('play')} YouTube-Link</button>
              </div>
              <small id="pick-info">MOV oder MP4 bis 12 GB</small>
              <p id="file-warning" role="alert"></p>
            </div>
            <div class="scene">
              <img src="assets/court-glass.svg" alt="" width="600" height="354">
              <canvas aria-label="Drehbares 3D-Modell eines Padel-Courts mit vier Spielerpositionen" role="img"></canvas>
              <button type="button" class="spin" aria-label="Court um 30 Grad drehen" title="Court drehen">
              <svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 10c-5 3-3 8 7 8s12-5 7-8m-3 6-3 2 3 2M8 5h8l2 8H6zM7 9h10"/></svg>
              </button>
            </div>
          </div>
          <div class="studio-bar">
            <div class="scene-tabs" role="group" aria-label="Court-Ansicht">
              <button type="button" aria-pressed="true">Court</button><button type="button" aria-pressed="false">Spieler</button><button type="button" aria-pressed="false">Laufwege</button>
            </div>
            <span class="scene-caption">Zum Drehen scrollen</span>
          </div>
        </div>
      </section>
      <section id="check-screen" hidden>
        <div class="section-title">
          <h1 tabindex="-1">Video prüfen</h1>
          <button type="button" class="round-control" id="reset-video" aria-label="Videoauswahl aufheben">${icon('close')}</button>
        </div>
        <p id="file-summary" class="file-title-text"></p>
        <a hidden class="inline-button" id="save-tab-clip">Tab-Aufnahme ohne Ton als MP4 speichern</a>
        <section class="check-panel inset" aria-label="Aufnahme und Perspektive">
          <label class="mode-row" for="player-count">${icon('camera')}
            <select id="player-count" aria-label="Perspektive"><option value="4">Rückwand / 4 Spieler</option><option value="2">Feldhälfte / 2 Spieler</option></select>
          </label>
          <div id="rear-preview" hidden></div>
        </section>
        <button class="primary" id="upload-start" type="submit" disabled>Analyse starten</button>
        <p class="private-note">${icon('lock')} Lokaler Testserver mit temporärem Speicher.</p>
      </section>
      <p class="form-error" id="upload-error" role="alert"></p>
    </form>
    <div id="start-links">
      <section class="video-library" aria-label="Letztes Video"></section>
      <div class="yt-secondary"><a class="studio-demo" href="konzept.html">${icon('info')} Messmethoden</a></div>
      <section class="open-section">
        <h2>Vor der Aufnahme</h2>
        <div class="inset">
          <button type="button" id="camera-guide" class="menu-row">
            <span class="menu-symbol">${icon('camera')}</span>
            <span><strong>Aufnahmetipps</strong><small>Ein Handy an der Rückwand</small></span>
          </button>
        </div>
      </section>
    </div>`;
  const form=main.querySelector('form'),input=form.querySelector('input'),start=form.querySelector('#upload-start');
  const error=form.querySelector('#upload-error'),links=main.querySelector('#start-links');
  const choose=form.querySelector('#choose-screen'),check=form.querySelector('#check-screen');
  const mode=form.querySelector('#player-count');
  const warningBox=choose.querySelector('#file-warning');
  warningBox.textContent=jobError;jobError='';
  try{courtStudio.mount(choose)}catch{choose.classList.add('still')}
  main.querySelector('#camera-guide').onclick=cameraHelp;
  const reset=()=>{
    pendingSelection=null;
    clearVideoSetup();
    input.value='';mode.value='4';
    check.hidden=true;choose.hidden=links.hidden=false;
    start.disabled=true;error.textContent=warningBox.textContent='';
    input.focus({preventScroll:true});
    window.scrollTo(0,0);
  };
  form.querySelector('#reset-video').onclick=reset;
  const prepare=async(file,view)=>{
    if(!file)return reset();
    const warning=invalidFile(file);
    if(warning){reset();warningBox.textContent=warning;return}
    error.textContent='';
    start.disabled=true;
    clearVideoSetup();
    const captured=!!(view?.tabCapture||pendingSelection?.file===file&&pendingSelection?.captured);
    if(view?.tabCapture)view=undefined;
    pendingSelection={file,view,captured};
    const saveTab=form.querySelector('#save-tab-clip');
    saveTab.hidden=!captured;
    if(captured){
      tabClipURL=URL.createObjectURL(file);
      saveTab.href=tabClipURL;
      saveTab.download=file.name;
    }else saveTab.removeAttribute('href');
    choose.hidden=links.hidden=true;check.hidden=false;
    form.querySelector('#file-summary').textContent=file.name+' / '+demoNumber(file.size/1048576,1)+' MB';
    check.querySelector('h1').focus({preventScroll:true});
    window.scrollTo(0,0);
    try{
      const {setup}=await import('./setup.mjs');
      if(form.isConnected && file===pendingSelection?.file)videoSetup=setup(form,file,view);
    }catch{if(form.isConnected&&file===pendingSelection?.file){reset();warningBox.textContent='Vorschau konnte nicht geladen werden. Wähle das Video erneut.'}}
  };
  input.onchange=()=>prepare(input.files[0]);
  const youtube=choose.querySelector('#use-youtube');
  const openLink=async initial=>{
    youtube.disabled=true;
    try{
      const {linkReview}=await import('./youtube.mjs');
      if(form.isConnected)linkReview({modal,showModal,prepare,initial,choose:()=>input.click()});
    }catch{warningBox.textContent='Der Linkimport konnte nicht geladen werden. Bitte aktualisiere die Seite.'}
    finally{youtube.disabled=false}
  };
  youtube.onclick=()=>openLink();
  const linked=/^#youtube=([a-zA-Z0-9_-]{11})$/.exec(location.hash);
  if(pendingSelection)prepare(pendingSelection.file,pendingSelection.view);
  else if(linked)openLink(linked[1]);
  form.onsubmit=e=>{
    e.preventDefault();
    if(!start.disabled&&pendingSelection)runSiteJob(pendingSelection.file,null,Number(mode.value),videoSetup?.points());
  };
  return loadLibrary(main.querySelector('.video-library'),true);
}
