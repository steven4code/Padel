const numeric=new Intl.NumberFormat('de-DE',{maximumFractionDigits:1});
const show=v=>Number.isFinite(v)?numeric.format(v):'–';
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
function sample(key,c){
  if(key==='spread')return c.value==null?'':c.scores.map(show).join(' / ');
  return c.total?c.count+'/'+c.total:'';
}
function help(profile){
  return `<details class="cmp-method"><summary>Wie lese ich die fünf Werte?</summary>
  <p><b>Winner und Druckpunkte</b> zeigen direkte Punktgewinne und erzwungene Fehler des Gegners. Für jeden Punkt gibt es höchstens eine Gutschrift. ${profile?'Beide Werte gelten je 100 geklärte Punkte aller Teams, damit unterschiedlich lange Spiele vergleichbar sind.':'Beide Werte sind Anzahlen in diesem Match.'}</p>
  <p><b>UE-Quote</b> ist der Anteil unerzwungener Fehler an den eigenen Kontakten in vollständig protokollierten, geklärten Ballwechseln. Doppelfehler bleiben außen vor. Ohne erfasste Kontakte zeigen wir nur die Anzahl der UE.</p>
  <p><b>Aufschlag</b> zeigt den Anteil gewonnener Teampunkte bei eigenem Aufschlag. Doppelfehler zählen als Niederlage. Der Erfolg hängt auch vom Partner ab.</p>
  <p><b>Konstanz</b> misst die Streuung der Scores in Punkten. ${profile?'Basis sind die letzten drei bis fünf gewerteten Spiele.':'Wir teilen die geklärten Punkte in drei möglichst gleich große Abschnitte und berechnen je einen Score. Pro Abschnitt braucht der Spieler mindestens drei gewertete Aktionen.'} Die Standardabweichung ist bei gleichmäßiger Leistung klein, auch bei niedrigem Score.</p>
  <p>Wir markieren den besten Wert nur bei vier vergleichbaren Spielern und ausreichenden Daten. Für einen Bestwert braucht jeder mindestens 20 Kontakte bei der UE-Quote oder acht Aufschlagpunkte bei der Aufschlagquote. Bei unvollständiger Erfassung entfällt die Markierung der jeweiligen Quote. Bei Gleichstand teilen sich die Besten die Markierung. Sind alle gleich, bleibt die Zeile neutral.</p></details>`;
}
export function comparisonView(model,names,active,{profilePage=false,basis=false}={}){
  const profile=model.scope==='profile';
  const columns=[...model.columns].sort((a,b)=>(a.rank??99)-(b.rank??99)||a.index-b.index);
  const known=columns.some(c=>c.cells.winner.total);
  const marked=model.rows.some(r=>r.leaders.length);
  const partial=columns.some(c=>[c.cells.ue,c.cells.serve].some(x=>x.partial&&x.value!=null));
  const top=columns.map(c=>{
    const i=c.index;
    const label=esc(names[i]);
    return `<th scope="col"><button type="button" ${profilePage?'data-cprofile':'data-qplayer'}="${i}" aria-pressed="${i===active}" aria-label="Details für ${label}" aria-describedby="${profilePage?'prof':'match'}-rating-${i}">
      <span>${label}</span><span id="${profilePage?'prof':'match'}-rating-${i}"><b>${show(c.rating)}</b><small>${c.rank?'Platz '+c.rank:c.team?'Team '+c.team:'Offen'}</small></span></button></th>`;
  }).join('');
  const matrix=model.rows.map(({label,key,percent,leaders})=>{
    const cells=columns.map(col=>{
      const c=col.cells[key],best=leaders.includes(col.index);
      const note=sample(key,c);
      const extras=key==='ue'&&c.total===0&&c.errors!=null?`<small>${c.errors} UE</small>`:'';
      return `<td class="${best?'cmp-best':''}"><span>${best?'<span class="visually-hidden">Bestwert </span>':''}${show(c.value)}${percent&&c.value!=null?'%':''}${c.partial&&c.value!=null?'<sup>*</sup>':''}</span>${extras}${note?`<small class="cmp-base">${note}</small>`:''}</td>`;
    }).join('');
    const unit=key==='spread'?'Streuung':key==='serve'?'gewonnen':key==='ue'?'je Kontakt':profile?'je 100 Pkt.':'Anzahl';
    return `<tr><th scope="row">${key==='created'?'Druck&shy;punkte':label}<small>${unit}</small></th>${cells}</tr>`;
  }).join('');
  return `<section class="cmp" data-basis="${basis}" aria-label="Vier Spieler im Vergleich">
    <div class="cmp-top"><h2>Spielervergleich</h2>${known?`<button type="button" data-basis-toggle aria-pressed="${basis}">Zahlenbasis</button>`:''}</div>
    <table><caption class="visually-hidden">${profile?'Gewertete Spiele':'Matchwertung'} – bei UE-Quote und Streuung ist der niedrigste Wert am besten.</caption>
    <thead><tr><th scope="col">${profile?'Form':'Score'}<small>von 100</small></th>${top}</tr></thead>
    <tbody>${matrix}</tbody></table>
    ${known?`<div class="cmp-key">${marked?'<b>Bestwert</b>':''}<span>Bei UE-Quote und Streuung zählt der niedrigste Wert.</span></div>
      ${partial?'<p class="cmp-partial">* Nur ein Teil der Ballwechsel ist dokumentiert.</p>':''}`:`<p class="cmp-empty">${profile?'Nach dem ersten gewerteten Match erscheinen hier eure Werte.':'Der Vergleich beginnt mit dem ersten geklärten Punkt.'}</p>`}
    ${known?'<p class="cmp-basis-note">Unter den Werten stehen Anzahl und Bezugsgröße. Bei Konstanz siehst du die einzelnen Scores in zeitlicher Reihenfolge.</p>':''}
    ${help(profile)}
  </section>`;
}
export function bindBasis(root,change){
  const toggle=root.querySelector('[data-basis-toggle]');
  if(!toggle)return;
  toggle.onclick=()=>{
    const active=toggle.getAttribute('aria-pressed')!=='true';
    toggle.setAttribute('aria-pressed',String(active));toggle.closest('.cmp').dataset.basis=String(active);
    change(active);
  };
}
