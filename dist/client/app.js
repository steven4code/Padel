const players = [
  { id: 'steven', name: 'Steven', initials: 'ST', color: 'lime' },
  { id: 'lennart', name: 'Lennart', initials: 'LE', color: 'blue' },
  { id: 'elia', name: 'Elia', initials: 'EL', color: 'violet' },
  { id: 'jb', name: 'JB', initials: 'JB', color: 'peach' },
];

const routes = { spiele: 'Spiele', spieler: 'Spieler', videodemo: 'Videoanalyse', upload: 'Video hochladen', report: 'Meine Analyse' };
const state={route:'upload',profile:0};
const main = document.querySelector('#main');
const modal = document.querySelector('#modal');
const announce = document.querySelector('#announce');
let draft;
let modalReturn;

function icon(name) {
  return `<i class="icon i-${name}" aria-hidden="true"></i>`;
}

function escapeText(value) {
  return String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
}

function timestamp(seconds) {
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
}

function pageHeading(location, title, description, actions = '') {
  return `<div class="page-heading">
    <div><p class="eyebrow">${location}</p><h1>${title}</h1><p class="page-description">${description}</p></div>
    ${actions ? `<div class="page-actions">${actions}</div>` : ''}
  </div>`;
}

function cameraImage(camera) {
  return `assets/court-${camera}.webp`;
}

function playersPage() {
  return '<h1>Spielerprofile</h1><div id="quality-profile" aria-live="polite">Spielqualität wird geladen …</div>';
}

function render(focusId) {
  main.querySelector('#choose-screen')?.dispose?.();
  if (typeof clearVideoSetup === 'function') clearVideoSetup();
  clearTimeout(uploadTimer);
  uploadView++;
  main.querySelectorAll('video').forEach(video => video.pause());
  document.title = `Jarvis PADEL / ${routes[state.route]}`;
  const hosted = typeof mountSite === 'function';
  document.body.dataset.route = state.route;
  const activeTab = hosted
    ? ({ report: 'spiele', analyse: 'spiele', videodemo: 'spiele' }[state.route] || state.route)
    : ({ report: 'analyse', videodemo: 'analyse', upload: 'analyse' }[state.route] || state.route);
  for (const link of document.querySelectorAll('[data-route]')) {
    if (link.dataset.route === activeTab) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  if (state.route === 'upload') return typeof mountSite === 'function' ? mountSite() : mountUpload();
  if (hosted && state.route === 'spiele') return mountLibrary();
  if (state.route === 'report') return mountReport(state.report);
  if (state.route === 'videodemo') {
    location.hash='upload';
    return;
  }
  main.innerHTML=playersPage();
  if(state.route==='spieler'){
    const box=document.getElementById('quality-profile');
    import('./quality.mjs').then(m=>m.profileView(box,players,state.profile,siteApi,focusId)).catch(()=>box.textContent='Profile konnten nicht geladen werden. Öffne die Seite erneut.');
  }
}

function updateRoute(event) {
  const hash = location.hash.slice(1);
  if (hash === 'main') return;
  if (typeof mountSite==='function'&&hash==='analyse'){location.replace('#upload');return}
  const report = /^video-([a-f0-9]{48})$/.exec(hash);
  state.report = report?.[1];
  state.route = report ? 'report' : Object.hasOwn(routes, hash) && hash !== 'report' ? hash : typeof mountSite === 'function' ? 'upload' : 'analyse';
  if (modal.open) modal.close();
  render();
  if (event) {
    main.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }
}

function say(message) {
  announce.textContent = message;
}

function showModal(title, details, body) {
  if (!modal.open) modalReturn = document.activeElement;
  modal.innerHTML = `<div class="dialog-header"><div><p class="eyebrow">${details}</p><h2 id="modal-title">${title}</h2></div><button type="button" class="button button-light button-icon" data-action="close" aria-label="Dialog schließen">${icon('close')}</button></div>${body}`;
  if (!modal.open) modal.showModal();
  modal.querySelector('#modal-title').setAttribute('tabindex', '-1');
  modal.querySelector('#modal-title').focus();
}

function importStep() {
  releaseImportVideos();
  const step = draft.step;
  const labels = ['Aufnahmen', 'Spieler', draft.demo ? 'Demo-Sync' : 'Zeitmarken'];
  const context = `<ol class="import-steps" aria-label="Importschritte">${labels.map((label, index) => `<li ${index === step ? 'aria-current="step"' : ''}><span>${index + 1}</span> ${label}</li>`).join('')}</ol>`;
  if (step === 0) {
    const inputs = ['a', 'b'].map((side, index) => `<div class="file-card"><div class="file-title">${icon('camera')}<label for="file-${side}">iPhone ${side.toUpperCase()} / Feldhälfte ${side.toUpperCase()}</label></div><input id="file-${side}" data-file="${index}" type="file" accept="video/*,.mov,.mp4"><small id="file-name-${index}">${escapeText(draft.files[index]?.name || 'MOV oder MP4')}</small></div>`).join('');
    showModal('Neues Spiel', 'Lokaler Import', context + `<p class="dialog-intro">Wähle für jede Feldhälfte die Originalaufnahme. Beide Videos bleiben auf diesem Gerät.</p>
      <form class="dialog-form" id="import-files">${inputs}<p class="form-error" id="form-error" role="alert"></p><div class="dialog-actions"><button type="submit" class="button button-dark">Weiter ${icon('arrow')}</button></div></form>`);
    return;
  }
  if (step === 1) {
    const slots = ['Spieler links', 'Spieler rechts'];
    const cards = ['a', 'b'].map((side, sideIndex) => `<div class="assignment-card">${draft.demo ? `<div class="assignment-image"><img src="${cameraImage(side)}" alt="Illustriertes Standbild der Kamera ${side.toUpperCase()}" width="1100" height="619"><span class="video-label">Feldhälfte ${side.toUpperCase()} / Initiale Aufstellung</span></div>` : previewCamera(sideIndex)}
      ${slots.map((label, index) => {
        const slot = sideIndex * 2 + index;
        return `<div class="assignment-field"><label for="slot-${slot}">${label}</label><select required id="slot-${slot}"><option value="">Name wählen</option>${players.map((player, p) => `<option value="${p}" ${draft.players[slot] === String(p) ? 'selected' : ''}>${player.name}</option>`).join('')}</select></div>`;
      }).join('')}</div>`).join('');
    showModal('Spieler zuordnen', draft.demo ? 'Import / Design-Demo' : 'Lokale Aufnahmen', context + `<p class="dialog-intro">${draft.demo ? 'Ordne die Namen im Standbild zu.' : 'Pausiere beide Aufnahmen bei der Startaufstellung.'} Links und rechts gelten aus Sicht des jeweiligen Kamerabilds.</p><form class="dialog-form" id="import-players"><div class="assignment-grid">${cards}</div><p class="form-error" id="form-error" role="alert"></p><div class="dialog-actions"><button type="button" class="button button-light" data-action="import-back">${icon('back')} Zurück</button><button type="submit" class="button button-dark">Weiter ${icon('arrow')}</button></div></form>`);
    if (!draft.demo) attachRecordings();
    return;
  }
  if (!draft.demo) {
    reviewRecordingTimes(context);
    return;
  }
  showModal('Sync und Court prüfen', 'Import / Design-Demo', context + `<p class="dialog-intro">Prüfe in der späteren Anwendung den gemeinsamen Startimpuls und die Feldlinien beider Kameras.</p>
    <dl class="import-summary"><div><dt>Feldhälfte A</dt><dd>${draft.players.slice(0, 2).map(index => players[index].name).join(' &amp; ')}</dd></div><div><dt>Feldhälfte B</dt><dd>${draft.players.slice(2).map(index => players[index].name).join(' &amp; ')}</dd></div></dl>
    <form class="dialog-form" id="import-sync"><div class="sync-field"><label for="sync-offset">Abgleich Kamera B in Demo-Sekunden</label><input id="sync-offset" type="number" step="0.1" value="${draft.offset}"></div><label class="checkbox"><input type="checkbox" required> Beide Feldhälften und die Zuordnung geprüft</label>
    <div class="dialog-actions"><button type="button" class="button button-light" data-action="import-back">${icon('back')} Zurück</button><button type="submit" class="button button-dark">Demo-Analyse starten ${icon('arrow')}</button></div></form>`);
}

function handleAction(button) {
  switch (button.dataset.action) {
    case 'start-import':
      if (typeof mountSite === 'function' && state.route !== 'upload') {
        location.hash = 'upload';
        break;
      }
      draft = newImportDraft();
      importStep();
      break;
    case 'demo-files':
      draft = newImportDraft();
      draft.demo = true;
      draft.step = 1;
      importStep();
      break;
    case 'import-back':
      if (draft.step === 2 && !draft.demo) {
        draft.reviewTimes = [...draft.positions];
        draft.positions = [...draft.assignmentTimes];
      }
      draft.step -= 1;
      if (draft.demo && draft.step === 0) draft = newImportDraft();
      importStep();
      break;
    case 'close':
      modal.close();
      break;
  }
}


document.addEventListener('click', event => {
  const button=event.target.closest('button');
  if(!button)return;
  if(button.dataset.action)handleAction(button);
  if(button.dataset.profile!==undefined&&state.route==='spieler'){
    state.profile=Number(button.dataset.profile);
    render(button.id);
  }
});
document.addEventListener('input', event => {

  if (event.target.id === 'sync-offset') draft.offset = event.target.value;
});

document.addEventListener('change', event => {
  const input = event.target;

  if (Object.hasOwn(input.dataset, 'file')) {
    const file = input.files[0];
    const files = [...draft.files];
    files[Number(input.dataset.file)] = file || null;
    draft = { ...newImportDraft(), files };
    modal.querySelector('#form-error').textContent = '';
    document.querySelector(`#file-name-${input.dataset.file}`).textContent = file?.name || 'MOV oder MP4';
  }
  if (input.id.startsWith('slot-')) draft.players[Number(input.id.slice(5))] = input.value;
});

modal.addEventListener('submit', event => {
  event.preventDefault();
  const form = event.target;
  if (form.id === 'import-files') {
    prepareRecordings(form);
  } else if (form.id === 'import-players') {
    if (new Set(draft.players).size !== players.length) {
      document.querySelector('#form-error').textContent = 'Jeder der vier Namen muss genau einmal vorkommen.';
      return;
    }
    if (!draft.demo) {
      draft.assignmentTimes = [...modal.querySelectorAll('video[data-local-camera]')].map(video => {
        video.pause();
        return video.currentTime;
      });
      draft.positions = [...(draft.reviewTimes || draft.assignmentTimes)];
    }
    draft.step = 2;
    importStep();
  } else if (form.id === 'import-sync') {
    showModal('Demo-Import abgeschlossen', 'Import / Design-Demo', `<p class="dialog-intro">Die Zuordnung und der Abgleich sind bestätigt. In der späteren Anwendung startet hier die Videoverarbeitung.</p><div class="dialog-actions"><button type="button" class="button button-dark" data-action="close">Schließen</button></div>`);
  }
});

modal.addEventListener('close', () => {
  if (modal.open) return;
  releaseImportVideos();
  draft = null;
  modal.replaceChildren();
  if (modalReturn?.isConnected) modalReturn.focus({ preventScroll: true });
  else (document.getElementById(modalReturn?.id) || main).focus({ preventScroll: true });
});

window.addEventListener('hashchange', updateRoute);
updateRoute();
