const videoDemoNames = ['Weiß', 'Türkis', 'Hellblau', 'Schwarz'];
const videoDemoColors = ['#dbe6d6', '#63d2b7', '#a8dafa', '#f3bd91'];

const skeletonLinks = [
  [11,12],[11,13],[13,15],[15,17],[15,19],[15,21],[12,14],[14,16],[16,18],[16,20],[16,22],
  [11,23],[12,24],[23,24],[23,25],[25,27],[27,29],[27,31],[29,31],[24,26],[26,28],[28,30],[28,32],[30,32],
  [0,7],[0,8],
];

const angleJoints = [
  ['Ellenbogen', [11,13,15], [12,14,16]],
  ['Schulter', [23,11,13], [24,12,14]],
  ['Handgelenk', [13,15,19], [14,16,20]],
  ['Hüfte', [11,23,25], [12,24,26]],
  ['Knie', [23,25,27], [24,26,28]],
  ['Sprunggelenk', [25,27,31], [26,28,32]],
];

function projectedAngle(landmarks, indices, [width, height] = [1920, 1080]) {
  const joints = indices.map(index => landmarks?.[index]);
  if (joints.some(joint => !joint || joint[2] < 76)) return null;
  const [a, b, c] = joints.map(([x, y]) => [x * width / 1000, y * height / 1000]);
  const u = [a[0] - b[0], a[1] - b[1]];
  const v = [c[0] - b[0], c[1] - b[1]];
  if (Math.hypot(...u) < 14 || Math.hypot(...v) < 14) return null;
  const dot = u[0] * v[0] + u[1] * v[1];
  const cross = u[0] * v[1] - u[1] * v[0];
  return Math.round(Math.atan2(Math.abs(cross), dot) * 180 / Math.PI);
}

let demoDataRequest;
let poseDataRequest;
let techniqueDataRequest;
let proHeatmapDataRequest;

function demoTime(seconds) {
  return `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
}

function demoNumber(number, decimals = 0) {
  return new Intl.NumberFormat('de-DE', { maximumFractionDigits: decimals }).format(number);
}

function mountVideoDemo() {
  main.innerHTML = '<div class="card panel" role="status">Die Videoanalyse wird geladen …</div>';
  demoDataRequest ||= fetch('assets/video-analysis.json').then(response => {
    if (!response.ok) throw new Error('Messdatei fehlt.');
    return response.json();
  }).catch(error => {
    demoDataRequest = undefined;
    throw error;
  });
  demoDataRequest.then(data => {
    if (state.route !== 'videodemo') return;
    renderVideoDemo(data);
  }).catch(() => {
    if (state.route !== 'videodemo') return;
    main.innerHTML = pageHeading('Echtes Videobeispiel', 'Videoanalyse', 'Die Messdaten konnten gerade nicht geladen werden.')
      + '<div class="card panel"><button class="button button-dark" id="retry-demo" type="button">Erneut laden</button></div>';
    document.querySelector('#retry-demo').addEventListener('click', mountVideoDemo);
  });
}

function renderTechniqueDemo(data) {
  const phaseNames = { preparation: 'Vorbereitung', recovery: 'Rückkehr' };
  const labels = [['racket_arm_deg', 'Schlagarm'], ['right_knee_deg', 'Rechtes Knie']];
  return data.shots.map(shot => {
    const { marks, measurement } = shot;
    const player = videoDemoNames.indexOf(shot.player);
    const phases = Object.entries(phaseNames).map(([phase, label]) => {
      const t = phase === 'preparation' ? marks.preparation_start_s : marks.contact_window_s[1] + 1 / data.fps;
      const metrics = labels.map(([key, name]) => {
        const metric = measurement.phase_metrics[phase][key];
        const value = metric.value === null ? 'Offen' : `ca. ${demoNumber(metric.value)}°`;
        const coverage = `${demoNumber(metric.coverage * 100)} % sichtbare Bilder`;
        return `<div><dt>${name}</dt><dd><strong>${value}</strong><span>${coverage}</span></dd></div>`;
      }).join('');
      return `<div class="technique-phase">
        <button type="button" class="chapter" data-technique-time="${t}" data-technique-player="${player}" aria-label="${escapeText(shot.title)}, ${label} im Video zeigen">
          <span class="chapter-time">${demoNumber(t, 2)} s</span><span>${label}</span>${icon('chevron')}
        </button><dl>${metrics}</dl>
      </div>`;
    });
    const [start, end] = marks.contact_window_s.map(value => demoNumber(value, 2));
    return `<article class="technique-shot">
      <h3>${escapeText(shot.title)} / ${escapeText(shot.player)}</h3>
      <p class="real-note">${escapeText(shot.note)}</p>
      ${phases[0]}
      <p class="technique-contact"><strong>Kontaktszene ca. ${start}–${end} s</strong><span>Kontaktwinkel offen</span></p>
      ${phases[1]}
    </article>`;
  }).join('');
}

const proFinalNames = {
  '2022_BCN_FinalF_1': 'Frauenfinale',
  '2022_BCN_FinalM_1': 'Männerfinale',
};

const proContextFilters = {
  finale: ['Gewähltes Finale', proFinalNames],
  shot: ['Schlag im Bild', { Forehand: 'Vorhand', Backhand: 'Rückhand', Smash: 'Smash', Serve: 'Aufschlag' }],
  role: ['Position im Duo', { left: 'Links', right: 'Rechts' }],
  partner: ['Mitspielerposition', { net: 'Netzzone', middle: 'Mittelfeld', rear: 'Hinterfeld' }],
};

function renderProHeatmapCard() {
  const filters = Object.entries(proContextFilters).map(([key, [label, choices]]) => `<label>${label}
    <select name="${key}">${Object.entries(choices).map(([value, name]) => `<option value="${value}"${key === 'role' && value === 'right' ? ' selected' : ''}>${name}</option>`).join('')}</select>
  </label>`).join('');
  return `<details class="card panel real-method" id="pro-context-card">
    <summary>Profi-Positionsvergleich</summary>
    <p>Barcelona 2022 / Zwei Profi-Finals. Verglichen wird, wie oft eine Zone bei derselben Schlagkategorie, Position im Duo und Mitspielerposition besetzt war.</p>
    <div class="context-filters" role="group" aria-label="Filter für den Profi-Positionsvergleich">${filters}</div>
    <p id="pro-context-status" role="status">Die Vergleichsdaten werden geladen.</p>
    <div class="context-result" id="pro-context-result" hidden>
      <figure class="context-court">
        <div class="court-label">Netz</div>
        <canvas width="360" height="360" role="img" aria-label="Unterschiede in der Aufenthaltsdichte auf einer Padel-Hälfte"></canvas>
        <div class="court-label">Rückwand</div>
        <div class="context-legend">
          <span><i class="context-blue"></i>Häufiger im gewählten Finale</span>
          <span><i class="context-amber"></i>Häufiger im anderen Finale</span>
        </div>
      </figure>
      <div class="context-zones" aria-label="Positionsanteile nach Zone"></div>
    </div>
    <p>Die Position im Duo gilt relativ zum Mitspieler mit Blick zum Netz. Die Schlagkategorie beschreibt die Szene. Farbsättigung erreicht bei 10 Prozentpunkten pro Rasterfeld ihr Maximum. Der Vergleich ist ein Beispiel zwischen zwei Matches ohne Sollwerte für eure Saison.</p>
    <a class="inline-button real-source" href="https://doi.org/10.5281/zenodo.17020011">PadelTracker100 / Bada-Nerín et al. / CC BY 4.0 ${icon('arrow-up')}</a>
  </details>`;
}

function paintProHeatmap(canvas, grid) {
  const draw = canvas.getContext('2d');
  const cell = canvas.width / grid.length;
  const base = [238, 243, 238];
  grid.forEach((row, y) => row.forEach((value, x) => {
    const color = value >= 0 ? [26, 110, 150] : [174, 85, 24];
    const alpha = Math.min(1, Math.abs(value) / .1);
    const rgb = base.map((channel, index) => Math.round(channel + alpha * (color[index] - channel)));
    draw.fillStyle = `rgb(${rgb.join(',')})`;
    draw.fillRect(x * cell, y * cell, cell, cell);
  }));
  const serviceLine = canvas.height * .695;
  draw.strokeStyle = '#38584e';
  draw.lineWidth = 2;
  draw.strokeRect(1, 1, canvas.width - 2, canvas.height - 2);
  draw.beginPath();
  draw.moveTo(0, serviceLine);
  draw.lineTo(canvas.width, serviceLine);
  draw.moveTo(canvas.width / 2, 0);
  draw.lineTo(canvas.width / 2, serviceLine);
  draw.stroke();
  draw.fillStyle = '#38584e';
  draw.fillRect(0, 0, canvas.width, 4);
}

function mountProHeatmap() {
  const panel = document.querySelector('#pro-context-card');
  const status = panel.querySelector('#pro-context-status');
  const result = panel.querySelector('#pro-context-result');
  const canvas = result.querySelector('canvas');
  const zones = result.querySelector('.context-zones');
  const inputs = Object.fromEntries([...panel.querySelectorAll('select')].map(select => [select.name, select]));
  let data;

  function showComparison() {
    const final = inputs.finale.value;
    const comparison = data.comparisons.find(row => row.candidate_match === final && row.shot === inputs.shot.value &&
      row.role === inputs.role.value && row.partner_zone === inputs.partner.value);
    const valid = comparison?.status === 'descriptive_comparison';
    result.hidden = !valid;
    if (!valid) {
      status.textContent = `Zu wenige passende Schlagfenster (${comparison?.candidate_events ?? 0} und ${comparison?.reference_available_events ?? 0}). Für die Karte braucht es mindestens 10 je Finale.`;
      return;
    }
    const reference = proFinalNames[comparison.reference_matches[0]];
    status.textContent = `${proFinalNames[final]} (${comparison.candidate_events} Schlagfenster) und ${reference} (${comparison.reference_events} Schlagfenster)`;
    paintProHeatmap(canvas, comparison.delta_grid);
    const difference = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 1, signDisplay: 'exceptZero' });
    const share = (entry, index) => `${demoNumber(entry[index] * 100, 1)} %`;
    zones.innerHTML = ['Netzzone', 'Mittelfeld', 'Hinterfeld'].map((label, index) => `<div>
      <h3>${label}</h3>
      <strong>${difference.format(comparison.zone_delta_pp[index])} <abbr title="Prozentpunkte">Pp.</abbr></strong>
      <dl><div><dt>${proFinalNames[final]}</dt><dd>${share(comparison.candidate_zones, index)}</dd></div>
        <div><dt>${reference}</dt><dd>${share(comparison.reference_zones, index)}</dd></div></dl>
    </div>`).join('');
  }

  panel.addEventListener('change', () => { if (data) showComparison(); });
  panel.addEventListener('toggle', () => {
    if (!panel.open || data) return;
    status.textContent = 'Die Vergleichsdaten werden geladen.';
    proHeatmapDataRequest ||= fetch('assets/pro-context-heatmaps.json').then(response => {
      if (!response.ok) throw new Error('Profidaten fehlen.');
      return response.json();
    }).catch(error => {
      proHeatmapDataRequest = undefined;
      throw error;
    });
    proHeatmapDataRequest.then(report => {
      if (!panel.isConnected) return;
      data = report;
      showComparison();
    }).catch(() => {
      status.textContent = 'Vergleichsdaten derzeit nicht erreichbar. Zum erneuten Laden die Karte schließen und wieder öffnen.';
    });
  });
}

function renderVideoDemo(data, upload = null) {
  const playerNames = upload ? assignedNames(data) : videoDemoNames;
  const imagePlane = upload && !data.calibrated;
  const [widthPx, heightPx] = data.image_size_px || [1920, 1080];
  const hosted = typeof siteApi === 'function';

  const returnTo = hosted ? 'spiele' : upload ? 'upload' : 'analyse';
  const returnLabel = hosted ? 'Spiele' : upload ? 'Uploads' : 'Spielanalyse';
  const named = upload && savedUploads.find(entry => entry.id === state.report)?.roster?.some(Boolean);
  const sources = data.video.locations.filter(url => !hosted || url !== 'assets/demo-court.mp4').map((location, index) => `<source src="${escapeText(location)}"${index ? ' type="video/mp4"' : ''}>`).join('');
  main.innerHTML = `<header class="recording-heading">
      <div><h1>${upload?'Matchanalyse':'Vereinsclip'}</h1>${upload?'':'<p>Messbeispiel über den gesamten Clip einschließlich Pausen</p>'}</div>
      <a class="button button-light" href="#${returnTo}">${icon('back')} ${returnLabel}</a>
    </header>
    ${upload ? '<section id="quality" aria-label="Spielqualität" aria-live="polite">Messungen werden geladen …</section>' : ''}
    <div class="real-grid">
      <section class="real-video-panel" aria-label="Originalvideo">
        <div class="pose-video" style="--ratio:${widthPx} / ${heightPx}"><video id="real-video" controls playsinline preload="metadata" aria-label="Padelvideo zur Analyse">${sources}</video>
          <canvas id="skeleton-layer" width="960" height="${Math.round(960 * heightPx / widthPx)}" aria-hidden="true"></canvas></div>
        <div class="pose-controls">
          ${data.boxes ? '<button id="toggle-boxes" class="button button-light" type="button" aria-pressed="false" aria-label="Spielermarkierungen">Rahmen</button>' : ''}
          <button type="button" class="button button-light" id="toggle-pose" aria-pressed="false" disabled>Skelett</button>
          <details class="joint-details" id="joint-details"><summary aria-label="Gelenkwinkel">Winkel</summary>
            <div class="joint-content"><label for="pose-player">Spieler</label><select id="pose-player">${playerNames.map((name, i) => `<option value="${i}">${name}</option>`).join('')}</select>
            <div class="angles-grid" id="pose-angles"></div><p class="real-note">2D-Winkel im aktuellen Bild. Ein Strich kennzeichnet verdeckte oder unsichere Gelenke.</p></div></details>
        </div>
        <p id="pose-summary"  class="visually-hidden" role="status">Die Gelenkdaten werden geladen.</p>
        <p class="real-note" id="real-video-status" role="status"></p>
      </section>
      <section class="card panel real-heat-panel" aria-label="Bewegung auf dem Court">
        ${upload && data.markers && playerNames.length!==4 ? `<div class="section-title"><h2>Spieler</h2><button id="assign-people" class="inline-button" type="button">${icon('people')} ${named ? 'Namen ändern' : 'Namen zuordnen'}</button></div>` : ''}
        <div class="motion-heading">
          <div class="segmented" role="group" aria-label="Courtansicht">
            <button type="button" data-map-mode="density" aria-pressed="true">Heatmap</button>
            <button type="button" data-map-mode="trail" aria-pressed="false">Laufweg</button>
          </div>
          <span id="map-clock">${icon('clock')} <span>0:00</span> / ${demoTime(data.duration_s)}</span>
        </div>
        <div class="player-filters" id="real-filters" style="--players:${playerNames.length}" role="group" aria-label="Spieler der Videoanalyse">
          <button type="button" data-real-player="all" aria-pressed="true">Alle</button>
          ${playerNames.map((name, index) => `<button type="button" data-real-player="${index}" aria-pressed="false"><span class="real-dot" style="--player-color:${videoDemoColors[index]}"></span>${name}</button>`).join('')}
        </div>
        ${data.boxes && data.expected_count>playerNames.length ? `<p class="form-error">Nur ${playerNames.length} von ${data.expected_count} Spielern wurden gleichzeitig sicher erkannt. Die Abdeckung bezieht sich auf diese Personen.</p>` : ''}
        <div class="heat-figure real-court"><canvas height="${imagePlane ? Math.round(640 * heightPx / widthPx) : 340}" width="640" id="real-map" role="img" aria-label="Aufenthaltsdichte auf dem Padelcourt"></canvas>
          ${imagePlane ? '' : '<div class="court-sides"><span>Entfernte Hälfte</span><span>Nahe Hälfte</span></div>'}</div>
        <div class="heat-legend" id="density-key"><span>Wenig Zeit</span><span class="legend-bar" aria-hidden="true"></span><span>Viel Zeit</span></div>
        <p class="real-note" id="trail-key" hidden>Die Linien zeigen die letzten sechs Sekunden. Bei Sichtlücken endet die Spur.</p>
        <p class="real-note" id="real-map-note" aria-live="polite"></p>
        ${imagePlane ? '<p class="real-note">Kamerabild / Für Courtzonen beim Upload die Aufschlaglinien markieren.</p>' : ''}
        ${data.service_points ? '<p class="real-note">Zonenanteile während bestätigter Ballwechsel.</p>' : ''}
        <div class="real-zones" id="real-zones" aria-label="Zeitanteile je Courtzone"></div>
      </section>
      <section class="card panel real-moments" aria-labelledby="moments-title">

        <div class="panel-heading"><h2 id="moments-title">Positionen im Video</h2></div>
        <div class="chapter-list" id="real-chapters"></div>
      </section>
    </div>
    ${upload ? '' : `    <section class="card panel" aria-labelledby="real-technique-title">
      <div class="panel-heading"><div><h2 id="real-technique-title">Schlagtechnik im Video</h2><p>Manuell markierte Schlagphasen mit projizierten 2D-Winkeln</p></div></div>
      <p class="real-note">Für diese Szenen fehlen geprüfte Profi-Vergleiche. Die Karte zeigt die sichtbaren Messungen ohne Techniknote.</p>
      <div class="technique-shots" id="real-technique-shots">
        <p class="real-note" role="status">Die Schlagmessungen werden geladen.</p>
      </div>
    </section>

    <section class="card panel" aria-labelledby="real-distances-title">
      <div class="panel-heading"><div><h2 id="real-distances-title">${imagePlane || data.service_points ? "Erfassung je Person" : "Bewegung je Spieler"}</h2><p>${imagePlane || data.service_points ? "Anteil der zugeordneten Messbilder" : "Geschätzte Strecke in erfassten Abschnitten und Anteil am Clip"}</p></div></div>
      <div class="real-stat-grid">
        ${data.players.map((profile, index) => `<article class="real-stat"><h3><span class="real-dot" style="--player-color:${videoDemoColors[index]}"></span>${playerNames[index]}</h3>
          ${imagePlane || data.service_points ? `<strong>${demoNumber(profile.coverage * 100,1)} %</strong>${data.motion ? `<span>${demoNumber(profile.foot_coverage*100,1)} % mit Fußposition</span><span>${demoNumber(profile.motion_share*100,1)} % über Bewegung</span>` : ""}` : `<strong>${demoNumber(profile.distance_m)} m</strong><span>${demoNumber(profile.coverage * 100)} % Zeit erfasst</span>
          <span>${demoNumber(profile.visited_area_m2)} m² genutzte Fläche</span>`}
          <progress min="0" max="1" value="${profile.coverage}" aria-label="Erfasster Zeitanteil"></progress>
          <button type="button" class="inline-button" data-real-player="${index}">Heatmap zeigen</button>
        </article>`).join('')}
      </div>
    </section>
    `}
    ${upload ? uploadLimitations(data, upload) : `
    ${renderProHeatmapCard()}
    <details class="card panel real-method">
      <summary>Wie wurden die Werte berechnet?</summary>
      <p>Vorläufige Auswertung eines ${demoTime(data.duration_s)} Minuten langen Clips mit einer festen Kamera und vier Spielern. Die Zeitanteile beziehen sich auf erfasste Positionen im gesamten Video.</p>
      <a class="inline-button real-source" href="${escapeText(data.video.citation)}">Videoquelle ${icon('arrow-up')}</a>
      <p>Das Modell erkennt Personen im Bild. Nach manueller Startzuordnung wandern die geschätzten Fußpositionen auf einen kalibrierten Court. Die Demo summiert geglättete Wege in zusammenhängenden Abschnitten. Sichtlücken bleiben in der Abdeckung sichtbar. Die Strecke umfasst auch Wege zwischen den Punkten. Als genutzte Fläche zählen 50-cm-Rasterzellen mit mindestens einer Viertelsekunde erfasster Aufenthaltszeit.</p>
      <p>Die Genauigkeit der Court-Kalibrierung wurde an ${data.calibration.check_n} separat gesetzten Punkten geprüft. Die typische Abweichung (Median) betrug ${demoNumber(data.calibration.median_m, 2)} m. Das prüft die Geometrie im Bild. Die Zuordnung und die Laufdistanz brauchen zusätzlich unabhängige Referenzen.</p>
      <p>Zur Freigabe offen bleiben Punktgewinner, erzwungene und unerzwungene Fehler, Schlagqualität und Balltempo. Diese Auswertungen brauchen belastbare Beobachtungen des Balls und der Spielsituation.</p>
    </details>`}`;

  if (!upload) mountProHeatmap();
  const assign = main.querySelector('#assign-people');
  if (assign) assign.onclick = () => assignPeople(data, upload);
  const video = document.querySelector('#real-video');
  const poster = new Image();
  poster.onload = () => {
    if (!video.isConnected) return;
    if (!upload && video.currentTime === 0) video.poster = poster.src;
    if (imagePlane) paint();
  };
  if (upload) poster.src = upload + '/reference.jpg';
  else if (!hosted) poster.src = 'assets/video-poster.webp';
  const clock = document.querySelector('#map-clock span');
  const modeButtons = main.querySelectorAll('[data-map-mode]');
  const densityKey = document.querySelector('#density-key');
  const trailKey = document.querySelector('#trail-key');
  let showTrail = false;
  const canvas = document.querySelector('#real-map');
  const status = document.querySelector('#real-video-status');
  const filters = document.querySelector('#real-filters');
  const chapters = document.querySelector('#real-chapters');
  const draw = canvas.getContext('2d');
  let view=data;
  let positions = upload?data.playback_positions.map(()=>[]):data.playback_positions;
  let admitted=!upload;
  let activePlayer = 'all';
  let activeGrid;
  let currentFrame = 0;
  const layer = document.querySelector('#skeleton-layer');
  const skeleton = layer.getContext('2d');
  const poseButton = document.querySelector('#toggle-pose');
  const poseStatus = document.querySelector('#pose-summary');
  const posePlayer = document.querySelector('#pose-player');
  const poseAngles = document.querySelector('#pose-angles');
  const details = document.querySelector('#joint-details');
  let poseData;
  let poseVisible = false;
  let lastPoseSlot = -1;
  let lastBoxSlot = -1;
  const toggleBoxes = main.querySelector('#toggle-boxes');
  if (toggleBoxes) toggleBoxes.onclick = () => {
    const on = toggleBoxes.getAttribute('aria-pressed') !== 'true';
    toggleBoxes.setAttribute('aria-pressed', String(on));
    paintPose(true);
  };

  function paintPose(force = false, time = video.currentTime) {
    if (!poseData && !data.boxes) return;
    const slot = Math.min((poseData?.frames.length || 1) - 1, Math.round(time * (poseData?.hz || 1)));
    const boxSlot = Math.min(positions.length - 1, Math.round(time * data.playback_hz));
    if (!force && slot === lastPoseSlot && boxSlot === lastBoxSlot) return;
    lastBoxSlot = boxSlot;
    lastPoseSlot = slot;
    const bodies = poseData?.frames[slot] || [];
    skeleton.clearRect(0, 0, layer.width, layer.height);
    if (toggleBoxes?.getAttribute('aria-pressed') === 'true') {
      data.boxes[boxSlot]?.forEach((box,i) => {
        if (!box || activePlayer !== 'all' && Number(activePlayer) !== i) return;
        const [left,top,right,bottom] = box;
        const x=left*layer.width, y=top*layer.height, w=(right-left)*layer.width, h=(bottom-top)*layer.height;
        skeleton.save();
        if (data.motion?.[boxSlot]?.[i]) skeleton.setLineDash([12, 8]);
        skeleton.strokeStyle = '#132d25';
        skeleton.lineWidth = 6;
        skeleton.strokeRect(x,y,w,h);
        skeleton.fillStyle = skeleton.strokeStyle = videoDemoColors[i];
        skeleton.lineWidth = 3;
        skeleton.strokeRect(x,y,w,h);
        skeleton.font = 'bold 24px sans-serif';
        const textWidth = skeleton.measureText(playerNames[i]).width+14;
        const tx = Math.min(layer.width-textWidth,x), ty = Math.max(0,y-33);
        skeleton.fillRect(tx,ty,textWidth,33);
        skeleton.fillStyle = '#132d25';
        skeleton.fillText(playerNames[i],tx+7,ty+25);
        skeleton.restore();
      });
    }
    if (!poseData) return;
    if (poseVisible) {
      bodies.forEach((joints, player) => {
        if (!joints || activePlayer !== 'all' && Number(activePlayer) !== player) return;
        const point = ([x, y]) => [layer.width * x / 1000, layer.height * y / 1000];
        skeleton.lineCap = 'round';
        skeleton.lineJoin = 'round';
        for (const [first, second] of skeletonLinks) {
          if (!joints[first] || !joints[second]) continue;
          skeleton.beginPath();
          skeleton.moveTo(...point(joints[first]));
          skeleton.lineTo(...point(joints[second]));
          skeleton.strokeStyle = '#122a24';
          skeleton.lineWidth = 5;
          skeleton.stroke();
          skeleton.strokeStyle = videoDemoColors[player];
          skeleton.lineWidth = 2.5;
          skeleton.stroke();
        }
        for (const index of [11,12,13,14,15,16,23,24,25,26,27,28]) {
          if (!joints[index]) continue;
          skeleton.beginPath();
          skeleton.arc(...point(joints[index]), 3, 0, 2 * Math.PI);
          skeleton.fillStyle = videoDemoColors[player];
          skeleton.fill();
          skeleton.strokeStyle = '#132d25';
          skeleton.lineWidth = 1;
          skeleton.stroke();
        }
      });
    }
    if (details.open && poseData) {
      const joints = bodies[Number(posePlayer.value)];
      const formatted = value => value === null ? '—' : `${value}°`;
      poseAngles.innerHTML = angleJoints.map(([name, left, right]) =>
        `<div><strong>${name}</strong><span>Links ${formatted(projectedAngle(joints, left, poseData.dimensions))}</span><span>Rechts ${formatted(projectedAngle(joints, right, poseData.dimensions))}</span></div>`).join('');
    }
  }

  const request = upload ? fetch(upload + '/poses.json').then(response => {
    if (!response.ok) throw new Error('Gelenkdaten fehlen.');
    return response.json();
  }) : (poseDataRequest ||= fetch('assets/video-pose.json').then(response => {
    if (!response.ok) throw new Error('Gelenkdaten fehlen.');
    return response.json();
  }).catch(error => {
    poseDataRequest = undefined;
    throw error;
  }));
  if(upload){
    const mount=main.querySelector('#quality');
    mount.addEventListener('livechange',event=>{
      view=event.detail; admitted=true; positions=view.playback_positions;
      maxIntensity=Math.max(.01,...view.players.flatMap(p=>p[heatKey].flat()));
      displaySelection();
    });
    const entry=savedUploads.find(x=>x.id===state.report);
    import('./quality.mjs').then(m=>m.matchView(mount,{data,entry,video,names:playerNames,api:siteApi,jump:jumpToScene,
      assign:log=>assignPeople(data,upload,log),select:i=>{activePlayer=String(i);displaySelection()},poses:request.catch(()=>null)}))
      .catch(e=>{mount.textContent='Spielqualität nicht verfügbar. '+e.message});
  }
  request.then(result => {
    if (!video.isConnected) return;
    poseData = result;
    poseButton.disabled = Boolean(status.textContent);
    poseStatus.textContent = 'Skelett mit bis zu 33 Körperpunkten pro Spieler.';
    paintPose(true);
  }).catch(() => {
    if (!video.isConnected) return;
    poseStatus.className = 'real-note';
    poseStatus.textContent = 'Gelenkdaten konnten nicht geladen werden. Öffne das Video erneut, um es noch einmal zu versuchen.';
    details.hidden = true;
  });
  poseButton.addEventListener('click', () => {
    poseVisible = !poseVisible;
    poseButton.setAttribute('aria-pressed', String(poseVisible));
    paintPose(true);
  });
  posePlayer.addEventListener('change', () => {
    activePlayer = posePlayer.value;
    if(upload)main.querySelector('#quality').dispatchEvent(new CustomEvent('selectplayer',{detail:+activePlayer}));
    displaySelection();
  });
  details.addEventListener('toggle', () => paintPose(true));


  const heatKey = imagePlane ? 'heat_samples' : 'heat_seconds';
  let maxIntensity = Math.max(0.01, ...data.players.flatMap(player => player[heatKey].flat()));
  const field = document.createElement('canvas');
  field.height = 140;
  field.width = 280;

  function setGrid() {
    activeGrid = activePlayer === 'all' ? view.total[heatKey] : view.players[Number(activePlayer)][heatKey];
    if(!admitted)activeGrid=activeGrid.map(row=>row.map(()=>0));
    const context = field.getContext('2d');
    if (imagePlane) {
      context.clearRect(0, 0, field.width, field.height);
      activeGrid.forEach((row, y) => row.forEach((count, x) => {
        if (!count) return;
        const u = (x + .5) * field.width / row.length;
        const v = (y + .5) * field.height / activeGrid.length;
        const gradient = context.createRadialGradient(u, v, 0, u, v, 9);
        gradient.addColorStop(0, '#e1ff52');
        gradient.addColorStop(.55, '#26ebae88');
        gradient.addColorStop(1, '#26ebae00');
        context.globalAlpha = Math.min(1, Math.sqrt(count / maxIntensity));
        context.fillStyle = gradient;
        context.fillRect(u - 9, v - 9, 18, 18);
      }));
      context.globalAlpha = 1;
      return;
    }
    const bitmap = context.createImageData(field.width, field.height);
    for (let y = 0; y < field.height; y++) {
      for (let x = 0; x < field.width; x++) {
        const col = x / (field.width - 1) * (activeGrid.length - 1);
        const row = y / (field.height - 1) * (activeGrid[0].length - 1);
        const a = Math.floor(col), b = Math.floor(row);
        const nextA = Math.min(a + 1, activeGrid.length - 1);
        const nextB = Math.min(b + 1, activeGrid[0].length - 1);
        const aWeight = col - a, bWeight = row - b;
        const low = (1 - aWeight) * activeGrid[a][b] + aWeight * activeGrid[nextA][b];
        const high = (1 - aWeight) * activeGrid[a][nextB] + aWeight * activeGrid[nextA][nextB];
        const seconds = (low * (1 - bWeight) + high * bWeight);
        const value = Math.min(1, Math.sqrt(seconds / maxIntensity));
        const colors = [[18, 46, 40], [16, 120, 97], [40, 170, 104], [224, 248, 115]];
        const lower = Math.min(2, Math.floor(value * 3));
        const mix = value * 3 - lower;
        const offset = (y * field.width + x) * 4;
        for (let channel = 0; channel < 3; channel++) {
          bitmap.data[offset + channel] = colors[lower][channel] * (1 - mix) + colors[lower + 1][channel] * mix;
        }
        bitmap.data[offset + 3] = 255;
      }
    }
    context.putImageData(bitmap, 0, 0);
  }

  function pixel([x, y]) {
    return imagePlane ? [x * canvas.width, y * canvas.height] : [25 + y / 20 * 590, 24 + x / 10 * 292];
  }

  function paintCourt() {
    const west = 25, north = 24, width = 590, height = 292;
    if (imagePlane) {
      draw.fillStyle = '#122a24';
      draw.fillRect(0, 0, canvas.width, canvas.height);
      if (poster.naturalWidth) {
        draw.globalAlpha = .56;
        draw.drawImage(poster, 0, 0, canvas.width, canvas.height);
        draw.globalAlpha = 1;
      }
      if (!showTrail) draw.drawImage(field, 0, 0, canvas.width, canvas.height);
      return;
    }
    draw.fillStyle = '#122a24';
    draw.fillRect(0, 0, canvas.width, canvas.height);
    if (!showTrail) draw.drawImage(field, west, north, width, height);
    draw.strokeStyle = '#bad7bc';
    draw.lineWidth = 1.8;
    draw.strokeRect(west, north, width, height);
    draw.beginPath();
    for (const fraction of [.1525, .8475]) {
      const x = west + width * fraction;
      draw.moveTo(x, north);
      draw.lineTo(x, north + height);
    }
    draw.moveTo(west + width * .1525, north + height / 2);
    draw.lineTo(west + width * .8475, north + height / 2);
    draw.stroke();
    draw.setLineDash([6, 6]);
    draw.beginPath();
    draw.moveTo(west + width / 2, north - 12);
    draw.lineTo(west + width / 2, north + height + 12);
    draw.stroke();
    draw.setLineDash([]);
  }

  function paint() {
    paintCourt();
    if (showTrail) {
      draw.save();
      draw.lineCap = 'round';
      const first = Math.max(1, currentFrame - 6 * data.playback_hz + 1);
      for (let frame = first; frame <= currentFrame; frame++) {
        if(view.ids&&view.ids[frame]!==view.ids[frame-1])continue;
        const previous = positions[frame - 1];
        positions[frame]?.forEach((point, player) => {
          if (!point || !previous?.[player] || (activePlayer !== 'all' && player !== Number(activePlayer))) return;
          draw.globalAlpha = 1 - .78 * (currentFrame - frame) / (6 * data.playback_hz);
          draw.strokeStyle = videoDemoColors[player];
          draw.lineWidth = 5;
          draw.beginPath();
          draw.moveTo(...pixel(previous[player]));
          draw.lineTo(...pixel(point));
          draw.stroke();
        });
      }
      draw.restore();
    }
    const row = positions[currentFrame] || [];
    for (let i = 0; i < row.length; i++) {
      if ((activePlayer !== 'all' && i !== Number(activePlayer)) || row[i] === null) continue;
      draw.fillStyle = videoDemoColors[i];
      draw.strokeStyle = '#132d25';
      draw.lineWidth = 3;
      draw.beginPath();
      draw.arc(...pixel(row[i]), 7, 0, Math.PI * 2);
      draw.fill();
      draw.stroke();
    }
  }

  function displaySelection() {
    const profile = activePlayer === 'all' ? view.total : view.players[Number(activePlayer)];
    for (const button of filters.querySelectorAll('button')) {
      button.setAttribute('aria-pressed', String(button.dataset.realPlayer === activePlayer));
    }
    setGrid();
    paint();
    if (activePlayer !== 'all') posePlayer.value = activePlayer;
    paintPose(true);
    const label = activePlayer === 'all' ? 'alle Spieler' : `Spieler ${playerNames[Number(activePlayer)]}`;
    const note = upload ? (view.liveSeconds?demoNumber(profile.foot_coverage*100,1)+' % der aktiven Zeit mit Fußposition.':'Noch keine bestätigte Spielzeit.') : imagePlane || data.service_points ? `${demoNumber(profile.coverage * 100)} % der Messbilder zugeordnet` : activePlayer === 'all' ? `${demoNumber(profile.coverage * 100)} % der Spielerzeit erfasst` :
      `${demoNumber(profile.distance_m)} m beobachtet / ${demoNumber(profile.coverage * 100)} % des Clips erfasst`;
    const footShare = !data.motion ? null : activePlayer === 'all' ?
      view.players.reduce((sum,p)=>sum+p.foot_coverage,0)/data.players.length : profile.foot_coverage;
    document.querySelector('#real-map-note').textContent = footShare === null || showTrail ? note :
      demoNumber(100 * footShare,1) + ' % der Messbilder fließen in die Heatmap ein.';
    const mapLabel = showTrail ? 'Erfasste Laufwege der letzten sechs Sekunden' : upload?'Aufenthaltsdichte im Spiel':'Aufenthaltsdichte im gesamten Video';
    canvas.setAttribute('aria-label', `${mapLabel} für ${label}. ${note}.`);
    const labels = [['net', 'Netzzone'], ['transition', 'Übergang'], ['defense', 'Verteidigung']];
    if(upload)document.querySelector('#real-map-note').textContent=view.liveSeconds?demoNumber(profile.foot_coverage*100,1)+' % der aktiven Zeit mit Fußposition.':'Noch keine bestätigte Spielzeit.';
    if (!imagePlane) document.querySelector('#real-zones').innerHTML = labels.map(([key, text]) =>
      `<div><span>${text}</span><strong>${!admitted || profile.zone_shares[key] === null ? '—' : demoNumber(profile.zone_shares[key] * 100) + ' %'}</strong></div>`).join('');
    chapters.closest('.real-moments').hidden = upload||!profile.moments.length;
    chapters.innerHTML = profile.moments.map(moment =>
      `<button class="chapter" type="button" data-real-seek="${moment.time}"><span class="chapter-time">${demoTime(moment.time)}</span><span>${escapeText(moment.title)}</span>${icon('chevron')}</button>`).join('');
  }

  modeButtons.forEach(button => button.addEventListener('click', () => {
    showTrail = button.dataset.mapMode === 'trail';
    modeButtons.forEach(item => item.setAttribute('aria-pressed', String(item === button)));
    densityKey.hidden = showTrail;
    trailKey.hidden = !showTrail;
    displaySelection();
  }));

  function jumpToScene(time) {
    video.pause();
    video.currentTime = time;
    video.scrollIntoView({ block: 'center' });
    video.focus({ preventScroll: true });
    say(`Szene bei ${demoNumber(time, 2)} Sekunden ausgewählt.`);
  }

  main.querySelector('.real-grid').addEventListener('click', event => {
    const selected = event.target.closest('[data-real-player]');
    if (selected) {
      activePlayer = selected.dataset.realPlayer;
      if(upload&&activePlayer!=='all')main.querySelector('#quality').dispatchEvent(new CustomEvent('selectplayer',{detail:+activePlayer}));
      displaySelection();
    }
    const seek = event.target.closest('[data-real-seek]');
    if (seek) jumpToScene(Number(seek.dataset.realSeek));
  });
  main.querySelector('.real-stat-grid')?.addEventListener('click', event => {
    const button = event.target.closest('[data-real-player]');
    if (!button) return;
    activePlayer = button.dataset.realPlayer;
    displaySelection();
    filters.querySelector(`[data-real-player="${activePlayer}"]`).focus({ preventScroll: true });
    canvas.scrollIntoView({ block: 'center' });
  });
  const techniqueCards = document.querySelector('#real-technique-shots');
  if (techniqueCards) {
    techniqueDataRequest ||= fetch('assets/video-technique.json').then(response => {
      if (!response.ok) throw new Error('Schlagmessungen fehlen.');
      return response.json();
    }).catch(error => {
      techniqueDataRequest = undefined;
      throw error;
    });
    techniqueDataRequest.then(result => {
      if (techniqueCards.isConnected) techniqueCards.innerHTML = renderTechniqueDemo(result);
    }).catch(() => {
      if (techniqueCards.isConnected) {
        techniqueCards.innerHTML = '<p class="real-note" role="status">Die Schlagmessungen konnten gerade nicht geladen werden. Die Videoanalyse bleibt verfügbar.</p>';
      }
    });
    techniqueCards.addEventListener('click', event => {
      const button = event.target.closest('[data-technique-time]');
      if (!button) return;
      if (Number(button.dataset.techniquePlayer) >= 0) {
        activePlayer = button.dataset.techniquePlayer;
        displaySelection();
      }
      if (!poseButton.disabled && !poseVisible) poseButton.click();
      jumpToScene(Number(button.dataset.techniqueTime));
    });
  }

  function updatePlayback(time) {
    if (clock.textContent !== demoTime(time)) clock.textContent = demoTime(time);
    const next = Math.min(positions.length - 1, Math.round(time * data.playback_hz));
    if (currentFrame !== next) {
      currentFrame = next;
      paint();
    }
    paintPose(false, time);
  }
  video.addEventListener('seeked', () => updatePlayback(video.currentTime));
  video.addEventListener('timeupdate', () => {
    if (video.paused || !video.requestVideoFrameCallback) updatePlayback(video.currentTime);
  });
  if (video.requestVideoFrameCallback) {
    function onFrame(now, metadata) {
      if (!video.isConnected) return;
      updatePlayback(metadata.mediaTime);
      video.requestVideoFrameCallback(onFrame);
    }
    video.requestVideoFrameCallback(onFrame);
  }
  function videoUnavailable() {
    if (!video.isConnected) return;
    status.textContent = 'Das Video konnte nicht geladen werden. Die Messdaten bleiben verfügbar.';
    poseButton.disabled = true;
    details.hidden = true;
    modeButtons[1].disabled = true;
    main.querySelectorAll('[data-technique-time], [data-real-seek]').forEach(button => { button.disabled = true; });
  }
  video.addEventListener('error', videoUnavailable);
  video.querySelector('source:last-child').addEventListener('error', videoUnavailable);
  displaySelection();
}
