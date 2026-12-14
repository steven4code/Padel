/* Local recording review. Only the small JSON file leaves the page on export. */
function newImportDraft() {
  return { step: 0, files: [null, null], players: [], offset: 0, demo: false, pairs: [], positions: [0, 0] };
}

function releaseImportVideos() {
  modal.querySelectorAll('video[data-local-camera]').forEach(video => {
    video.pause();
    const url = video.src;
    video.removeAttribute('src');
    video.load();
    URL.revokeObjectURL(url);
  });
}

function recordingTime(seconds) {
  const ms = Math.round(seconds * 1000);
  return timestamp(Math.floor(ms / 1000)) + ',' + String(ms % 1000).padStart(3, '0');
}

async function sampleRecording(file) {
  // Read only three small sections even for multi-gigabyte matches.
  const length = Math.min(file.size, 65536);
  const last = file.size - length;
  const bytes = new Blob([0, Math.floor(last / 2), last].map(start => file.slice(start, start + length)));
  const hash = await crypto.subtle.digest('SHA-256', await bytes.arrayBuffer());
  return {
    file: file.name, size_bytes: file.size,
    sample_sha256: Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join(''),
  };
}

async function prepareRecordings(form) {
  const error = form.querySelector('#form-error');
  if (draft.files.some(file => !file?.size || !/\.(mov|mp4)$/i.test(file.name))) {
    error.textContent = 'Wähle für beide Feldhälften eine MOV- oder MP4-Datei mit Videoinhalt.';
    return;
  }
  const session = draft;
  const submit = form.querySelector('[type=submit]');
  submit.disabled = true;
  error.textContent = '';
  try {
    const recordings = await Promise.all(session.files.map(sampleRecording));
    if (draft !== session || !form.isConnected || !modal.open) return;
    if (recordings[0].size_bytes === recordings[1].size_bytes &&
        recordings[0].sample_sha256 === recordings[1].sample_sha256) {
      error.textContent = 'Die Aufnahmen scheinen identisch. Wähle die Datei der zweiten Kamera.';
      return;
    }
    draft.recordings = recordings;
    draft.step = 1;
    importStep();
  } catch {
    if (form.isConnected) error.textContent = 'Dateien konnten nicht gelesen werden. Öffne die App über HTTPS oder localhost und wähle beide Dateien erneut.';
  } finally {
    submit.disabled = false;
  }
}

function previewCamera(index, controls = false) {
  const camera = index ? 'B' : 'A';
  return `<div class="recording-preview">
    <div class="recording-label"><strong>Kamera ${camera}</strong><span data-recording-info>Wird geladen …</span></div>
    <video data-local-camera="${index}" controls playsinline preload="auto" aria-label="Aufnahme von Kamera ${camera}"></video>
    ${controls ? `<div class="recording-controls">
      <button type="button" class="button button-light" data-nudge="-0.02" aria-label="Kamera ${camera} 20 Millisekunden zurück">−20 ms</button>
      <output aria-label="Zeit Kamera ${camera}">00:00,000</output>
      <button type="button" class="button button-light" data-nudge="0.02" aria-label="Kamera ${camera} 20 Millisekunden vor">+20 ms</button>
    </div>` : ''}
  </div>`;
}

function attachRecordings() {
  const session = draft;
  const videos = [...modal.querySelectorAll('video[data-local-camera]')];
  const actions = modal.querySelectorAll('#import-players [type=submit], #add-pair');
  const error = modal.querySelector('#form-error');
  function updateReadiness() {
    const broken = videos.some(video => video.error || (video.readyState >= 1 &&
      (!video.videoWidth || !Number.isFinite(video.duration) || video.duration <= 0)));
    if (broken) error.textContent = 'Eine Aufnahme lässt sich hier nicht abspielen. Prüfe das Videoformat und wähle die Datei erneut.';
    const ready = !broken && videos.every(video => video.readyState >= 2 && !video.seeking);
    actions.forEach(action => { action.disabled = !ready; });
  }
  videos.forEach((video, index) => {
    const panel = video.parentElement;
    const info = panel.querySelector('[data-recording-info]');
    const output = panel.querySelector('output');
    const restore = session.positions[index];
    video.onloadedmetadata = () => {
      if (!video.isConnected) return;
      info.textContent = `${video.videoWidth} × ${video.videoHeight} / ${timestamp(Math.floor(video.duration))}`;
      if (restore > 0) video.currentTime = restore;
      updateReadiness();
    };
    video.onerror = () => {
      info.textContent = 'Video nicht lesbar';
      updateReadiness();
    };
    function showTime() {
      if (!video.isConnected || !video.src) return;
      session.positions[index] = video.currentTime;
      if (output) output.value = recordingTime(video.currentTime);
    }
    video.ontimeupdate = showTime;
    video.onloadeddata = updateReadiness;
    video.onseeking = updateReadiness;
    video.onseeked = () => { showTime(); updateReadiness(); };
    video.onpause = showTime;
    panel.querySelectorAll('[data-nudge]').forEach(button => button.onclick = () => {
      if (!Number.isFinite(video.duration)) return;
      video.pause();
      video.currentTime = Math.max(0, Math.min(video.duration, video.currentTime + Number(button.dataset.nudge)));
    });
    video.src = URL.createObjectURL(session.files[index]);
  });
  updateReadiness();
  return videos;
}

function exportRecordingMarks() {
  const cameras = draft.recordings.map((source, i) => ({
    ...source, assignment_time_s: draft.assignmentTimes[i],
    screen_left: players[draft.players[i * 2]].name, screen_right: players[draft.players[i * 2 + 1]].name,
  }));
  const payload = { browser_marks: { cameras, pairs_s: draft.pairs } };
  const url = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'jarvis-zeitmarken.json';
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

function reviewRecordingTimes(context) {
  showModal('Zeitmarken setzen', 'Lokale Aufnahmen', context + `
    <p class="dialog-intro">Pausiere beide Videos beim selben sichtbaren Ereignis. Markiere je zwei verschiedene Ereignisse am Anfang, in der Mitte und am Ende.</p>
    <div class="assignment-grid">${previewCamera(0, true)}${previewCamera(1, true)}</div>
    <p class="form-error" id="form-error" role="alert"></p>
    <div class="pair-tools"><button class="button button-dark" id="add-pair" type="button">Zeitpaar merken</button>
      <strong id="pair-count" role="status"></strong></div>
    <div id="pair-offset" class="pair-offset" hidden></div>
    <div id="recording-pairs"></div>
    <p class="real-note">Die JSON-Datei enthält Aufstellung und Zeitmarken. Die genaue Bildzuordnung wird anschließend mit beiden Originalen geprüft.</p>
    <div class="dialog-actions"><button type="button" class="button button-light" data-action="import-back">${icon('back')} Zurück</button>
    <button class="button button-dark" id="save-marks" type="button">JSON speichern</button></div>`);
  const videos = attachRecordings();
  const error = modal.querySelector('#form-error');
  const list = modal.querySelector('#recording-pairs');
  const save = modal.querySelector('#save-marks');
  const offset = modal.querySelector('#pair-offset');
  function displayPairs() {
    const count = draft.pairs.length;
    modal.querySelector('#pair-count').textContent = count < 6 ? `${count} von 6 Zeitpaaren` : `${count} Zeitpaare`;
    offset.hidden = count === 0;
    if (count) {
      const shifts = draft.pairs.map(([a, b]) => b - a).sort((a, b) => a - b);
      const middle = Math.floor(count / 2);
      const median = count % 2 ? shifts[middle] : (shifts[middle - 1] + shifts[middle]) / 2;
      const format = new Intl.NumberFormat('de-DE', { signDisplay: 'exceptZero', maximumFractionDigits: 3 });
      const range = count > 1 ? ` / Spannweite ${Math.round((shifts.at(-1) - shifts[0]) * 1000)} ms` : '';
      offset.textContent = `Zeitversatz B − A / Median ${format.format(median)} s${range}`;
    }
    list.innerHTML = draft.pairs.map(([a, b], i) => `<div class="recording-pair">
      <button type="button" data-jump="${i}" aria-label="Zeitpaar ${i + 1} anzeigen, Kamera A ${recordingTime(a)}, Kamera B ${recordingTime(b)}">
        <span>A ${recordingTime(a)}</span><span>B ${recordingTime(b)}</span></button>
      <button type="button" data-remove="${i}" aria-label="Zeitpaar ${i + 1} löschen">${icon('close')}</button></div>`).join('');
    save.textContent = count < 6 ? 'Entwurf speichern' : 'JSON speichern';
  }
  list.onclick = event => {
    const button = event.target.closest('button');
    if (!button) return;
    if (button.dataset.jump !== undefined) {
      const pair = draft.pairs[Number(button.dataset.jump)];
      videos.forEach((video, index) => { video.pause(); video.currentTime = pair[index]; });
      videos[0].scrollIntoView({ block: 'center' });
    } else {
      draft.pairs.splice(Number(button.dataset.remove), 1);
      displayPairs();
    }
    error.textContent = '';
  };
  modal.querySelector('#add-pair').onclick = () => {
    if (videos.some(video => !video.paused)) {
      videos.forEach(video => video.pause());
      error.textContent = 'Beide Aufnahmen pausieren jetzt. Prüfe die Bilder und merke das Zeitpaar.';
      return;
    }
    const pair = videos.map(video => Number(video.currentTime.toFixed(6)));
    const sorted = [...draft.pairs, pair].sort((a, b) => a[0] - b[0]);
    if (sorted.some(([a, b], i) => i > 0 && (a - sorted[i - 1][0] < .05 || b - sorted[i - 1][1] < .05))) {
      error.textContent = 'Wähle eine andere Szene. Die Reihenfolge muss in beiden Aufnahmen übereinstimmen.';
      return;
    }
    draft.pairs = sorted;
    error.textContent = '';
    displayPairs();
  };
  save.onclick = exportRecordingMarks;
  displayPairs();
}
