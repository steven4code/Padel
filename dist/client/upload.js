const uploadStore = 'jarvis.video.jobs.v1';
let savedUploads = [];
try {
  const saved = JSON.parse(localStorage.getItem(uploadStore) || '[]');
  savedUploads = saved.filter(row => /^[a-f0-9]{48}$/.test(row.id) && typeof row.name === 'string');
} catch { /* The current session can still show uploads. */ }

let transfer;
let uploadTimer;
let uploadView = 0;

function rememberUploads() {
  try {
    localStorage.setItem(uploadStore, JSON.stringify(savedUploads));
  } catch {
    say('Der Verlauf ist nur in diesem Tab verfügbar.');
  }
}

function uploadLimitations(data, base) {
  return `<details class="card panel real-method">
    <summary>Wie genau sind die Messungen?</summary>
    ${data.boxes ? '<p>Gestrichelte Rahmen zeigen eine Bewegungsspur ohne bestätigte Fußposition. Prüfe bei Kreuzungen, ob die Namen stimmen.</p>' : ''}
    <p class="dialog-intro">${demoNumber(data.samples)} Messbilder über ${demoTime(data.duration_s)} Minuten. Automatische Personenzuordnung mit ${data.boxes ? 'vier' : 'acht'} Messungen pro Sekunde, 2D-Skelett mit bis zu ${data.signals?.hz || (data.boxes ? 'zwei' : 'vier')}. Verdeckungen und Seitenwechsel können die Zuordnung stören.</p>
    <p class="dialog-intro">Die Punktbilanz nutzt geprüfte Szenen. Balltempo braucht eine separate Messung.</p>
    <a class="inline-button" href="${base}/result.json" download="jarvis-analyse.json">Rohdaten speichern</a>
  </details>`;
}

async function videoRequest(path, init) {
  const response = await fetch('/api/videos' + path, { cache: 'no-store', ...init });
  if (!response.ok) {
    const error = new Error(({
      404: 'Die Analyse ist hier nicht verfügbar.',
      409: 'Der Auftrag läuft noch. Aktualisiere den Status.',
      413: 'Die Datei oder der Übertragungsblock ist zu groß.',
      507: 'Zu wenig freier Speicher. Entferne einen alten Upload oder wähle einen kürzeren Clip.',
    })[response.status] || 'Der Analysedienst ist gerade nicht erreichbar.');
    error.status = response.status;
    throw error;
  }
  return response.status === 204 ? null : response.json();
}

function uploadHeading() {
  return pageHeading('Eigene Aufnahme', 'Video hochladen', 'Ein Video von einer festen Kamera genügt für den ersten Test.');
}

function mountUpload() {
  main.innerHTML = uploadHeading() + `
    <section class="card panel upload-panel">
      <form id="send-video">
        <label class="upload-pick" for="upload-video">${icon('film')}
          <strong id="pick-label">Video auswählen</strong><span id="pick-info">MOV oder MP4 bis 4 GB</span>
          <input type="file" id="upload-video" accept="video/mp4,video/quicktime,.mov,.mp4" required>
        </label>
        <p class="dialog-intro">Die private Cloud verarbeitet die gesamte Aufnahme. Das Original und die Analyse bleiben dort, bis du sie löschst oder die Umgebung endet.</p>
        <button class="button button-dark" id="upload-start" type="submit" disabled>Hochladen &amp; analysieren ${icon('arrow')}</button>
      </form>
      <p class="form-error" id="upload-error" role="alert"></p>
      <button type="button" class="inline-button" data-action="start-import">${icon('camera')} Zwei iPhones lokal abgleichen</button>
    </section>
    <section class="upload-list" aria-label="Meine Videos"></section>
    <a class="inline-button" href="#videodemo">${icon('play')} Videobeispiel ansehen</a>`;
  const form = main.querySelector('#send-video');
  const input = form.querySelector('input');
  const start = form.querySelector('button');
  const error = main.querySelector('#upload-error');
  const list = main.querySelector('.upload-list');
  input.onchange = () => {
    const file = input.files[0];
    const valid = file && /\.(mov|mp4)$/i.test(file.name) && file.size > 0 && file.size <= 4 * 1024 ** 3;
    error.textContent = file && !valid ? 'Bitte wähle eine MOV- oder MP4-Datei bis 4 GB.' : '';
    form.querySelector('#pick-label').textContent = file?.name || 'Video auswählen';
    form.querySelector('#pick-info').textContent = file ? `${demoNumber(file.size / 1048576, 1)} MB / Datei wechseln` : 'MOV oder MP4 bis 4 GB';
    start.disabled = !valid;
  };
  form.hidden = Boolean(transfer);
  if (savedUploads.length) main.querySelector('.upload-panel').before(list);
  form.onsubmit = async event => {
    event.preventDefault();
    if (transfer || !input.files.length) return;
    start.disabled = true;
    input.disabled = true;
    error.textContent = '';
    const file = input.files[0];
    const token = {};
    transfer = token;
    start.textContent = 'Upload vorbereiten …';
    try {
      const job = await videoRequest('', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ size: file.size }),
      });
      const entry = { id: job.id, name: file.name };
      savedUploads.unshift(entry);
      rememberUploads();
      token.id = entry.id;
      if (state.route === 'upload') render();
      const chunkSize = 4 * 1024 ** 2;
      for (let offset = 0; offset < file.size; offset += chunkSize) {
        const part = file.slice(offset, offset + chunkSize);
        for (let attempt = 0; ; attempt++) {
          try {
            await videoRequest(`/${entry.id}/chunks/${offset}`, { method: 'PUT', body: part });
            break;
          } catch (issue) {
            if (attempt === 2 || issue.status && issue.status < 500) throw issue;
            await new Promise(resolve => setTimeout(resolve, 750 * (attempt + 1)));
          }
        }
      }
    } catch (issue) {
      token.message = issue.message;
    } finally {
      transfer = null;
      if (state.route === 'upload') {
        render();
        if (token.message) main.querySelector('#upload-error').textContent = token.message;
      }
    }
  };

  function card(entry) {
    const article = document.createElement('article');
    article.className = 'card panel upload-job';
    article.innerHTML = `<h2>${escapeText(entry.name)}</h2><p class="real-note" role="status">Status wird geladen …</p>
      <progress aria-label="Fortschritt" max="100"></progress><div class="job-actions">
      <a class="button button-dark" href="#video-${entry.id}" hidden>Analyse öffnen</a>
      <button type="button" class="inline-button" hidden>Löschen</button></div>`;
    list.append(article);
    const remove = article.querySelector('button');
    const status = article.querySelector('p');
    const progress = article.querySelector('progress');
    const open = article.querySelector('a');
    remove.onclick = () => {
      showModal('Video löschen?', 'Meine Videos', `<p class="dialog-intro">„${escapeText(entry.name)}“ samt Original und Analyse aus der privaten Cloud entfernen?</p>
        <div class="dialog-actions"><button class="button button-light" type="button" data-action="close">Abbrechen</button><button type="button" class="button button-dark" id="confirm-delete">Löschen</button></div>`);
      modal.querySelector('#confirm-delete').onclick = async () => {
        modal.close();
        try {
          await videoRequest('/' + entry.id, { method: 'DELETE' });
        } catch (issue) {
          if (issue.status !== 404) { status.textContent = issue.message; return; }
        }
        savedUploads = savedUploads.filter(row => row.id !== entry.id);
        rememberUploads();
        article.remove();
      };
    };
    return async () => {
      if (!article.isConnected) return false;
      try {
        const job = await videoRequest('/' + entry.id);
        const sending = job.status === 'uploading';
        const interrupted = sending && transfer?.id !== entry.id;
        const active = !interrupted && ['uploading', 'queued', 'processing'].includes(job.status);
        const value = sending ? Math.floor(job.bytes / job.size * 100) : job.progress;
        status.textContent = interrupted ? 'Upload unterbrochen. Bitte wähle die Datei erneut.' :
          job.stage + (active ? ` / ${value} %` : '') + (sending && active ? ' / Tab geöffnet lassen' : '');
        progress.hidden = !active;
        progress.value = value;
        remove.hidden = active;
        open.hidden = job.status !== 'complete';
        return active;
      } catch (issue) {
        status.textContent = issue.message;
        progress.hidden = true;
        remove.hidden = issue.status !== 404;
        return issue.status !== 404;
      }
    };
  }
  const refreshers = savedUploads.map(card);
  async function refresh() {
    const active = await Promise.all(refreshers.map(update => update()));
    if (list.isConnected && active.some(Boolean)) uploadTimer = setTimeout(refresh, 2000);
  }
  refresh();
}

async function mountReport(id) {
  const key = uploadView;
  main.innerHTML = '<p class="card panel" role="status">Analyse wird geladen …</p>';
  try {
    const [report,library] = await Promise.all([
      videoRequest('/' + id + '/result.json'),
      typeof siteApi === 'function' ? siteApi() : null
    ]);
    if (key !== uploadView) return;
    if (library) savedUploads = library;
    const base = '/api/videos/' + id;
    report.video = { locations: [base + '/video.mp4'] };
    renderVideoDemo(report, base);
  } catch {
    if (key !== uploadView) return;
    main.innerHTML = `<section class="card panel"><h1>Analyse nicht verfügbar</h1>
      <button type="button" class="inline-button" id="retry-report">Erneut versuchen</button>
      <p><a href="${typeof siteApi === 'function' ? '#spiele' : '#upload'}" class="inline-button">Meine Videos</a></p></section>`;
    main.querySelector('#retry-report').onclick = () => mountReport(id);
  }
}

function assignedNames(data) {
  const saved = savedUploads.find(entry => entry.id === state.report)?.roster;
  return data.player_names.map((name, i) => players.find(player => player.id === saved?.[i])?.name || escapeText(name));
}

// Link the visible track to a profile by touch, mouse or keyboard. No biometric ID.
function assignPeople(data,base,log){
  const id=state.report,entry=savedUploads.find(x=>x.id===id);
  if(!entry||!data.markers?.length)return;
  const video=main.querySelector('#real-video');
  video.pause();
  const t=video.currentTime;
  const values=data.markers.map((_,i)=>entry.roster?.[i]||'');
  const label=i=>players.find(x=>x.id===values[i])?.name||'P'+(i+1);
  const teams=log?.teams||entry.teams||data.signals?.teams;
  const partner=teams?.findIndex((v,i)=>i>0&&v===teams[0]);
  const seed=Math.round(data.seed_time_s*data.playback_hz);
  let current=Math.max(0,values.findIndex(v=>!v));
  showModal('Wer steht wo?', 'Spielerzuordnung', `
    <form id="assign-form">
    <p>Tippe auf eine Person und dann auf ihren Namen. Das Bild zeigt Sekunde ${demoNumber(data.seed_time_s,2)}.</p>
    <div class="qphoto"><img alt="Standbild mit erkannten Spielern" src="${base}/reference.jpg">
    ${data.markers.map(([x,y],i)=>{
      const box=data.boxes?.[seed]?.[i]||[x-.04,y-.13,x+.04,y];
      const [l,u,r,b]=box;
      return `<button type="button" data-track="${i}" data-top="${u<.15}" style="left:${100*l}%;top:${100*u}%;width:${100*(r-l)}%;height:${100*(b-u)}%"><span>${i+1}</span></button>`;
    }).join('')}</div>
    <div class="qtabs" aria-label="Markierung wählen">${values.map((_,i)=>`<button type="button" data-slot="${i}"></button>`).join('')}</div>
    <p id="pick-who" role="status"></p>
    <div class="qtabs" aria-label="Name wählen">${players.map(p=>`<button type="button" data-name="${p.id}">${p.name}</button>`).join('')}</div>
    ${values.length===4?`<div class="qfields"><label><span id="pair-label"></span><select id="qpair" required ${log?.points?.length?'disabled':''}></select></label></div><p id="pair-preview"></p>`:''}
    <p class="form-error" role="alert"></p>
    <div class="dialog-actions"><button type="button" class="button button-light" data-action="close">Später</button>
    <button class="button button-dark" type="submit">Zuordnung speichern</button></div></form>`);
  const form=modal.querySelector('#assign-form'),pair=form.querySelector('#qpair');
  const error=form.querySelector('[role=alert]');
  function paint(){
    const picked=pair?.value??'';
    form.querySelectorAll('[data-track],[data-slot]').forEach(b=>{
      const i=+(b.dataset.slot??b.dataset.track);
      b.setAttribute('aria-pressed',String(i===current));
      b.setAttribute('aria-label','Position '+(i+1)+' / '+(values[i]?label(i):'Offen'));
      if(b.hasAttribute('data-slot'))b.textContent=(i+1)+' '+(values[i]?label(i):'–');
    });
    form.querySelectorAll('[data-name]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.name===values[current])));
    form.querySelector('#pick-who').textContent=values.every(Boolean)?'Position '+(current+1)+' ändern oder Teams bestätigen':'Wer ist auf Position '+(current+1)+'?';
    if(pair){
      form.querySelector('#pair-label').textContent='Partner von '+label(0);
      pair.replaceChildren(new Option('Partner auswählen',''),...[1,2,3].map(i=>new Option(label(i),String(i))));
      pair.value=picked;
      form.querySelector('#pair-preview').textContent=picked?'Gegner sind '+[1,2,3].filter(i=>i!==+picked).map(label).join(' und '):'';
    }
    error.textContent='';
  }
  form.onclick=e=>{
    const button=e.target.closest('button');
    if(!button)return;
    const {track,slot,name}=button.dataset;
    if(track!=null||slot!=null)current=+(track??slot);
    else if(name){
      const other=values.indexOf(name);
      if(other!==-1)values[other]=values[current];
      values[current]=name;
      const next=values.findIndex(v=>!v);
      if(next!==-1)current=next;
    }else return;
    paint();
  };
  paint();
  if(pair){if(partner>0)pair.value=String(partner);pair.onchange=paint;paint()}
  form.onsubmit=async e=>{
    e.preventDefault();
    if(!values.every(Boolean)||new Set(values).size!==values.length){
      error.textContent='Ordne jeder Markierung genau einen Namen zu.';return;
    }
    const selected=pair?values.map((_,i)=>i===0||i===+pair.value?'A':'B'):null;
    const roster=values.slice();
    form.querySelectorAll('button,select').forEach(b=>b.disabled=true);
    try{
      await siteApi('/'+id+'/roster','PUT',JSON.stringify({roster,teams:selected}));
      entry.roster=roster;entry.teams=selected;
      if(state.report!==id||!form.isConnected)return;
      modal.close();
      renderVideoDemo(data,base);
      main.querySelector('#real-video').currentTime=t;
      say('Spielerzuordnung gespeichert.');
    }catch(err){
      form.querySelectorAll('button,select').forEach(b=>b.disabled=false);
      if(pair&&log?.points?.length)pair.disabled=true;
      error.textContent=err.message;
    }
  };
}
