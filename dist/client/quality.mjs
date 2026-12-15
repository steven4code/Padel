import {matchComparison,profileComparison} from './comparison.mjs';
import {comparisonView,bindBasis} from './comparison-view.mjs';
import {reviewGaps,auditPanel,attachAudit} from './audit.mjs';
import {importReview} from './protocol.mjs';
import {score,profiles,kinds,strokes,flaws,validate,opposite} from './match.mjs';
import {liveView} from './live.mjs';
import {activity,suggestions} from './signals.mjs';
const fmt=x=>!Number.isFinite(x)?'–':x.toLocaleString('de-DE',{maximumFractionDigits:1});
const pct=x=>x==null?'–':fmt(x*100)+' %';
const sign=x=>x==null?'neu':(x>0?'+':'')+fmt(x);
const time=t=>Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0');
const esc=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const table=(head,rows)=>`<div class="qscroll"><table><thead><tr>${head.map(x=>`<th scope="col">${x}</th>`).join('')}</tr></thead><tbody>${rows.map(row=>`<tr>${row.map(v=>`<td>${v}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
const trio=values=>`<div class="qtrio">${values.map(([k,v])=>`<div><strong>${v}</strong><span>${k}</span></div>`).join('')}</div>`;
const date=t=>new Date(t).toLocaleDateString('de-DE',{day:'2-digit',month:'2-digit',year:'2-digit'});
const movement=h=>!h?'–':h.previous==null?'Neu '+h.rank:h.previous===h.rank?String(h.rank):`${h.previous} auf ${h.rank}`;
const method=`<details><summary>Wie wird gewertet?</summary>
<p>Ein Winner oder ein erzwungener Gegnerfehler zählt positiv. Eigene unerzwungene Fehler und Doppelfehler zählen negativ. Wer unter Druck patzt, bekommt keinen zweiten Abzug. Unklare Punkte zählen nur für das Team.</p>
<p>Der Score ist 100 × (positive Aktionen + 4) / (positive + negative Aktionen + 8). Der Startwert 50 dämpft kleine Stichproben. Die Wertung misst den Anteil erfolgreicher entscheidender Aktionen. Aufbauarbeit und Gegnerstärke bleiben außen vor.</p>
<p>Ränge ab 20 geklärten Punkten, mindestens 80 % geklärten Ursachen und drei wertbaren Aktionen pro Person. Gleiche Werte teilen sich den Platz. Die Form gewichtet das jüngste Spiel mit 20 %, die bisherige Form mit 80 %.</p><a href="konzept.html">Messmethoden und Grenzen</a></details>`;
const bind=(row,log)=>({...log,id:row.id,created:row.created,roster:row.roster||[]});
async function history(api,ignore){
  const entries=(await api()).filter(x=>x.status==='complete'&&x.id!==ignore&&x.roster?.length===4&&x.roster.every(Boolean));
  const result=[];
  for(let i=0;i<entries.length;i+=5){
    await Promise.all(entries.slice(i,i+5).map(async row=>{
      const {log}=await api('/'+row.id+'/review');
      if(log?.final)result.push(bind(row,validate(log,log.duration)));
    }));
  }
  return result;
}
export async function profileView(root,people,i,api,focus){
  const logs=await history(api),all=profiles(logs);
  if(!root.isConnected)return;
  const ids=people.map(a=>a.id),names=people.map(a=>a.name);
  const overall=profileComparison(all,ids);
  // Only games included by profiles() may appear as the most recent comparison.
  const latestId=all.get(ids[0])?.history.at(-1)?.id;
  const lastGame=logs.find(g=>g.id===latestId&&g.roster.every(id=>ids.includes(id)));
  let recent;
  if(lastGame){
    recent=matchComparison(score(lastGame,lastGame.duration));
    const remap=k=>ids.indexOf(lastGame.roster[k]);
    for(const c of recent.columns)c.index=remap(c.index);
    for(const r of recent.rows)r.leaders=r.leaders.map(remap);
  }
  let basis=false,scope='profile';
  function paint(focusIndex){
    const person=people[i],p=all.get(person.id),last=p?.history.at(-1);
    root.innerHTML=`${recent?`<div class="cmp-switch" role="group" aria-label="Vergleichszeitraum">
      <button type="button" data-window="profile" aria-pressed="${scope==='profile'}">Gesamt</button>
      <button type="button" data-window="match" aria-pressed="${scope==='match'}">Letztes Match</button>
      ${scope==='match'?`<a href="#video-${lastGame.id}">Bericht vom ${date(lastGame.played??lastGame.created)}</a>`:''}</div>`:''}
    ${comparisonView(scope==='profile'?overall:recent,names,i,{profilePage:true,basis})}
    ${p?'<h2>Individuelles Profil</h2>':''}
    ${p?`<div class="qhero"><div><h2>${person.name}</h2><p>Profilrang ${p.rank} von ${all.size} aus ${p.history.length} Spiel${p.history.length===1?'':'en'}</p></div><div><strong>${fmt(p.form)}</strong><p>Form / 100</p></div></div>
    ${trio([['Letztes Spiel',fmt(last.match)],['Durchschnitt',fmt(last.average)],['Formänderung',sign(last.change)]])}
    <h2>Entwicklung pro Spiel</h2>
    <div class="qhistory">${table(['Spiel','Rang','Score','Form','Ø','Profilrang'],[...p.history].reverse().map(h=>[`<a href="#video-${h.id}">${date(h.date)}</a>`,h.place,fmt(h.match),fmt(h.form),fmt(h.average),movement(h)]))}</div>
    <h2>Bilanz aller Spiele</h2>${trio([['Winner',p.winner],['Druckpunkte',p.created],['Unerzwungen',p.unforced]])}
    <p>Fehler unter Druck &nbsp; ${p.forced} &nbsp; / &nbsp; Doppelfehler &nbsp; ${p.double}${p.contacts?' Unerzwungene Fehler bei '+pct(p.contactUE/p.contacts)+' von '+p.contacts+' erfassten Kontakten.':''}</p>
    ${p.attempts?`<p>Beim Aufschlag von ${person.name} gewann das Team ${p.wonServe} von ${p.attempts} erfassten Punkten (${pct(p.wonServe/p.attempts)}).</p>`:''}
    <h2>Konstanz</h2><p>${p.dispersion==null?'Ab drei gewerteten Spielen siehst du die Streuung deiner Matchwerte.':'Die letzten '+Math.min(5,p.history.length)+' Matchwerte streuen um '+fmt(p.dispersion)+' Scorepunkte (Standardabweichung). Je kleiner der Wert, desto konstanter die Leistung.'}</p>`:`<h2>Noch keine Wertung für ${person.name}</h2><p>Ordne im Video alle vier Namen zu und schließe die Punktprüfung ab.</p><a href="#spiele">Meine Spiele öffnen</a>`}
    ${method}`;
    bindBasis(root,value=>basis=value);
    if(focusIndex)root.querySelector(focusIndex)?.focus({preventScroll:true});
  }
  root.onclick=e=>{
    const button=e.target.closest('button');
    if(!button)return;
    if(button.dataset.cprofile!=null){
      i=Number(button.dataset.cprofile);
      root.dispatchEvent(new CustomEvent('profilechange',{detail:i}));
      paint('[data-cprofile="'+i+'"]');
    }else if(button.dataset.window){
      scope=button.dataset.window;
      paint('[data-window="'+scope+'"]');
    }
  };
  paint(focus?'[data-cprofile="'+i+'"]':null);
}

function trend(log,r,p){
  const perShot=p.contacts>0&&r.complete===log.points.filter(q=>!['double','unknown'].includes(q.kind)).length;
  const values=perShot?p.bins:p.bins.map((_,j)=>{
    const b=r.blocks[j];return b?.n?{t:b.t,n:b.n,ue:b.ue[p.i],rate:b.ue[p.i]/b.n}:null;
  });
  const clean=values.filter(Boolean);
  if(!clean.length)return '';
  const best=Math.max(.1,...clean.map(b=>b.rate));
  const diff=clean.at(-1).rate-clean[0].rate;
  return `<details><summary>Unerzwungene Fehler im Verlauf${clean.length>1&&Math.min(clean[0].n,clean.at(-1).n)>=5?' ('+sign(diff*100)+' Prozentpunkte)':''}</summary>
    <p>${perShot?'Pro eigenem Schlag in vollständig erfassten Ballwechseln':'Je geklärtem Ballwechsel im Match. Für die Schlagquote fehlen vollständige Folgen'}. Zeitachse ab dem ersten gültigen Aufschlag, ohne Pausen. Änderung vom ersten zum letzten belegten Fenster.</p>
    <div class="qbars">${values.map((b,j)=>`<button data-qjump="${b?.t??0}" ${b?"":"disabled"} title="${b?b.ue+' / '+b.n:'Keine Daten'}"><span>${b?pct(b.rate):'–'}</span><i style="height:${b?2+60*b.rate/best:0}px"></i>${time(j*r.span)}<small>${b?b.ue+'/'+b.n:'–'}</small></button>`).join('')}</div>
    </details>`;
}
function breakdown(p){
  const split=Object.entries(p.shots).sort((a,b)=>b[1].n-a[1].n);
  const looks=p.incidents.filter(x=>x.actor===p.i&&x.note);
  const speeds=p.speeds;
  return `<details><summary>Schlagqualität und Tempo</summary>
    ${split.length?table(['Schlag','Anzahl','Winner','Druckpunkte','Unerzwungen'],split.map(([s,b])=>[s,b.n,b.winners,b.pressure,b.ue])):'<p>Für Schlagquoten fehlen vollständige Schlagfolgen.</p>'}
    ${looks.map(x=>`<p><button data-qjump="${x.t}">${time(x.t)}</button> ${x.stroke||''} / ${x.flaw||'Offen'} – ${esc(x.note)}</p>`).join('')}
    ${speeds.length?table(['Schlag','Zeit','km/h','Messung'],speeds.map(s=>[s.stroke??'Offen',time(s.t),fmt(s.speed),s.method==='radar'?'Radar':'3D'])):'<p>Keine verlässliche Tempomessung vorhanden.</p>'}
    </details>`;
}
function estimate(log,r,history){
  if(!r.eligible||log.roster.length!==4||!log.roster.every(Boolean))return '';
  const list=profiles([...history,{...log,final:true}]);
  return `<details><summary>${log.final?'Profil nach diesem Spiel':'Voraussichtliche Profiländerung'}</summary>
    ${table(['Spieler','Profilrang','Form','Änderung','Ø'],r.ranking.map(p=>{
      const h=list.get(log.roster[p.i])?.history.find(x=>x.id===log.id);
      return [log.names[p.i],movement(h),fmt(h?.form),sign(h?.change),fmt(h?.average)];
    }))}</details>`;
}
const metrics=(p,n)=>trio([['Winner',n?p.winner:'–'],['Druckpunkte',n?p.created:'–'],['Unerzwungene Fehler',n?p.unforced:'–']]);
function board(log,r,i,past,basis){
  const names=log.names,p=r.players[i],{A,B}=r.teams,n=log.points.length;
  const team=t=>names.filter((_,k)=>log.teams[k]===t).join(' / ');
  const best=r.players[r.best];
  const sets=n&&log.points.every(x=>x.set)?[...new Set(log.points.map(x=>x.set))]:[];
  const rowName=a=>`<button data-qplayer="${a.i}" aria-pressed="${a.i===i}">${a.rank?a.rank+'. ':''}${names[a.i]} <small>${a.team}</small></button>`;
  return `<div class="qhero"><div>${team('A')}</div><div><strong>${n?A.won+' : '+B.won:'– : –'}</strong><p>${log.final?'Punkte':'Geprüfte Punkte'}</p></div><div>${team('B')}</div></div>
    ${comparisonView(matchComparison(r),names,i,{basis})}
    ${n?`<h2>${best?(log.final?'MVP des Spiels':'Vorläufiger MVP')+' – '+names[r.best]:r.eligible?'Geteilter erster Platz':'Zwischenstand'}</h2>
    ${best?`<p>${best.winner+best.created} direkt erspielt, ${best.unforced+best.double} selbst abgegeben. Beste Quote nach Gewichtung der Aktionszahl.</p>`:''}
    <h2>${names[i]} im Detail</h2>${metrics(p,r.known)}
    <p>${names[i]} erspielte ${p.winner+p.created} von ${r.teams[p.team].won} Teampunkten. Durch UE und Doppelfehler abgegeben &nbsp; ${p.unforced+p.double}</p>
    ${p.dispersion!=null?`<p>Scores je Spieldrittel &nbsp; ${p.phaseScores.map(fmt).join(' / ')}. Streuung &nbsp; ${fmt(p.dispersion)} Scorepunkte.</p>`:''}
    <details><summary>Punkte und Fehler im Vergleich</summary>
    <div class="qranking">${table(['Spieler','Score','Erspielt','Abgegeben','Winner','Druckpunkte','Eigene UE','Unter Druck','Doppelfehler'],r.ranking.map(a=>[rowName(a),fmt(a.rating),a.winner+a.created,a.unforced+a.double,a.winner,a.created,a.unforced,a.forced,a.double]))}</div>
    <div class="qmobile">${table(['Spieler','Eigene UE','Unter Druck','Doppel'],r.ranking.map(a=>[rowName(a),a.unforced,a.forced,a.double]))}</div></details>
    ${sets.length?`<details><summary>Punkte pro Satz</summary>${table(['Satz','Team A','Team B','MVP','Spielzeit'],sets.map(set=>{
      const part=score({...log,points:log.points.filter(q=>q.set===set)},log.duration);
      return [set,part.teams.A.won,part.teams.B.won,names[part.best]??(part.eligible?'Geteilt':'–'),time(part.live)];
    }))}</details>`:''}
    <p>${r.known} von ${n} Ursachen geklärt. ${r.eligible?'':'Für die Rangliste fehlen noch bestätigte Aktionen.'}</p>
    ${p.incidents.length?`<details><summary>Entscheidende Szenen von ${names[i]}</summary><div class="qclips">${p.incidents.map(x=>`<button data-qjump="${x.t}">${time(x.t)} &nbsp; ${x.by===i?'Druck gegen '+names[x.actor]:kinds[x.kind]}${x.stroke&&x.stroke!=='Offen'&&x.by!==i?' / '+x.stroke:''}</button>`).join('')}</div></details>`:''}
    ${estimate(log,r,past)}
    <details><summary>Punktquellen und Expected Points</summary>
    ${['A','B'].map(t=>{
      const duo=r.players.filter(p=>p.team===t);
      const leaders=fn=>{const max=Math.max(...duo.map(fn));return max?duo.filter(p=>fn(p)===max).map(p=>names[p.i]).join(' und ')+' ('+max+')':'–'};
      return `<p><b>Team ${t}</b> &nbsp; Am meisten erspielt &nbsp; ${leaders(a=>a.winner+a.created)} &nbsp; / &nbsp; Am meisten abgegeben &nbsp; ${leaders(a=>a.unforced+a.double)}</p>`;
    }).join('')}
    ${table(['Team','Winner','Druck','Gegnerfehler ohne Druck','Doppelfehler','Offen','Punkte','xP','Differenz'],['A','B'].map(t=>{
      const q=r.teams[t];return [t,q.winner,q.created,q.gifts,q.double,q.unknown,q.won,fmt(r.xp?.[t]),r.xp?sign(q.won-r.xp[t]):'–'];
    }))}
    <p>${r.xp?'Aufschlagprognose aus '+r.xp.matches+' früheren Spielen derselben Paarungen.':'xP braucht zwei frühere Spiele derselben Paarungen, je 15 erfasste Aufschlagpunkte pro eingesetztem Aufschläger und alle Aufschläger im aktuellen Spiel.'}</p></details>
    <details><summary>Aufschlag und Ballkontakte</summary>
    ${table(['Spieler','Aufschlagpunkte gewonnen','Quote','Kontakte ohne Aufschlag','Teamanteil','UE / Kontakte'],r.ranking.map(a=>[names[a.i],a.attempts?a.wonServe+' / '+a.attempts:'–',pct(a.serveRate),r.complete?a.received:'–',pct(a.involvement),a.contacts?a.contactUE+' / '+a.contacts+' ('+pct(a.ueRate)+')':'–']))}
    <p>${r.complete} Ballwechsel mit vollständiger Schlagfolge. Die UE-Quote umfasst alle eigenen Kontakte in diesen Folgen inklusive gültiger Aufschläge.</p></details>
    ${trend(log,r,p)}${breakdown(p)}`:'<p>Prüfe zuerst die Punktenden im Video. Bewegungen allein zählen nicht als Punkte.</p>'}`;
}
function physical(a,names,i){
  const p=a?.players[i];
  if(!p)return '';
  const angles=p.poseTotal&&p.poseFrames>=Math.max(4,p.poseTotal*.6);
  return `<details><summary>Bewegung von ${names[i]}</summary>
  ${trio([['Laufweg',p.metres==null?'–':p.metres+' m'],['Netzanteil',pct(p.net)],['Torso sichtbar',pct(p.poseTotal?p.poseFrames/p.poseTotal:null)]])}
  <p>${angles?'2D-Median für Knie '+(p.knee==null?'–':fmt(p.knee)+'°')+' und Ellenbogen '+(p.elbow==null?'–':fmt(p.elbow)+'°')+'.':'Zu wenig sichtbare Körperpunkte für mittlere Winkel.'} ${p.metres==null?'Für Wege fehlen sichere Courtpositionen.':'Weg aus '+fmt(p.seconds)+' s mit sichtbaren Fußpunkten im Spiel.'}</p></details>`;
}

const opts=(values,selected)=>values.map(([k,v])=>`<option value="${k}" ${String(k)===String(selected)?'selected':''}>${v}</option>`).join('');
const pairs=list=>list.map(x=>[x,x]);
function editor(log,v={}){
  const who=log.names.map((n,i)=>[i,n+' ('+log.teams[i]+')']);
  const field=(k,label,list,initial)=>`<label>${label}<select name="${k}">${opts(list,initial??v[k])}</select></label>`;
  const stamp=(k,label)=>`<label>${label}<input type="number" step=".001" min="0" name="${k}" value="${v[k]??''}" placeholder="Sekunden"></label>`;
  return `<form id="qedit"><div class="qfields">
  ${stamp('start','Gültiger Aufschlag (s)')}${stamp('t','Punktende (s)')}
  ${field('serve','Versuch',[[1,'Erster Aufschlag'],[2,'Zweiter Aufschlag']])}
  ${field('set','Satz',[['','Offen'],...Array.from({length:9},(_,i)=>[i+1,i+1])],v.set??log.points.at(-1)?.set)}
  ${field('server','Aufschläger',[['','Offen'],...who])}
  ${field('kind','Punktende',[['','Bitte wählen'],...Object.entries(kinds)])}
  ${field('actor','Winner / Fehler von',[['','Offen'],...who])}
  ${field('by','Druck erzeugt von',[['','Bitte wählen'],...who])}
  ${field('win','Gewinner bei offener Ursache',[['','Bitte wählen'],['A','Team A'],['B','Team B']])}
  </div>
  <details><summary>Schlag und Befund</summary><div class="qfields">${field('stroke','Letzter Schlag',pairs(strokes))}${field('flaw','Befund',pairs(flaws))}</div>
  <label>Beobachtung oder bessere Option<input name="note" maxlength="240" value="${esc(v.note??'')}"></label></details>
  <details><summary>Alle Schläge erfassen</summary>
  <p>Je Zeile Sekunden, Spielernummer und Schlag, getrennt durch Leerzeichen. Beginne beim gültigen Aufschlag. Bei Lücken das Feld leer lassen.</p>
  <p>${log.names.map((n,j)=>(j+1)+' = '+n).join(', ')}</p>
  <label>Schlagfolge<textarea rows="5" name="sequence" placeholder="12,5 1 Aufschlag&#10;13,8 3 Return">${esc(v.sequence??v.shots?.map(s=>s.t+' '+(s.i+1)+' '+s.stroke).join('\n')??'')}</textarea></label></details>
  <p>UE bedeutet unerzwungener Fehler. Bei sichtbarem Zeit- oder Raumdruck den letzten Gegner zuordnen. Ist die Ursache unsicher, wähle „Ursache offen“.</p><p>Ein erster Fehlversuch oder ein Netzaufschlag mit Wiederholung zählt nicht. Bei einem Doppelfehler nur das Ende markieren.</p>
  <div class="qactions"><button class="button button-dark">Punkt bestätigen</button><button type="button" class="button button-light" data-cancel>Abbrechen</button>
  ${v.confirmed?'<button type="button" class="button button-light" data-remove>Punkt entfernen</button>':''}</div>
  <div role="alert"></div></form>`;
}
export async function matchView(root,{data,entry,video,names,api,jump,assign,select,poses}){
  const id=entry.id,path='/'+id+'/review',duration=data.duration_s;
  const [pose,saved,past]=await Promise.all([poses,api(path),history(api,id)]);
  if(!root.isConnected)return;
  const signals=data.signals??(pose?activity(data,pose):null);
  const hints=signals?.hints??(signals?.candidates?suggestions(signals):[]);
  const ready=names.length===4&&data.expected_count!==2;
  const coverage=data.players.map((_,i)=>data.playback_positions.filter(v=>v[i]).length/data.playback_positions.length);
  const sparse=coverage.some(v=>v<.8)||data.image_size_px?.[1]<480;
  let rev=saved.rev,log=saved.log?validate(saved.log,duration):{version:1,duration,points:[],teams:entry.teams??signals?.teams??['A','A','B','B'],final:false};
  if(!log.points.length&&entry.teams)log.teams=entry.teams;
  const auditState={};
  let index=0,edit=null,busy=false,basis=false;
  root.addEventListener('selectplayer',event=>{if(ready&&!busy){index=event.detail;render()}});
  if(ready)select(index);
  const at=()=>Math.min(Math.floor(duration*1000)/1000,+video.currentTime.toFixed(3));
  const controls=document.createElement('div');
  controls.className='qactions qcapture';
  if(ready)video.closest('.real-video-panel').append(controls);
  const message=e=>{const el=root.querySelector('#qedit [role=alert]')||root.querySelector('[role=alert]');if(el){el.textContent=e.message;el.scrollIntoView({block:'nearest'})}};
  async function save(next){
    if(busy)return;
    try{
      validate(next,duration);
      busy=true;
      root.querySelectorAll('button').forEach(b=>b.disabled=true);
      const response=await api(path,'PUT',JSON.stringify({log:next,rev,roster:entry.roster}));
      if(next.points!==log.points||!next.final&&log.final)auditState.checked=false;
      rev=response.rev;log=next;edit=null;
      render();
    }catch(e){message(e);root.querySelectorAll('button').forEach(b=>b.disabled=false)}
    finally{busy=false}
  }
  function capture(key){
    if(busy||log.final)return;
    video.pause();
    edit={...edit,[key]:at()};
    if(key==='start'&&edit.t<=edit.start)delete edit.t;
    render();
    if(key==='t')root.querySelector('form')?.scrollIntoView({block:'center'});
  }
  function render(){
    const view=liveView(data,pose,ready?log.points:[]);
    root.dispatchEvent(new CustomEvent('livechange',{detail:view.data}));
    if(!ready){
      root.innerHTML='<h2>Einzelaufnahme</h2><p>Für die Doppelwertung und geprüfte Laufwege müssen vier Spieler erkennbar sein.</p>';
      return;
    }
    const a=activity(view.data,view.pose??{frames:[],hz:1,dimensions:data.image_size_px||[1,1]});
    const full={...bind(entry,log),names};
    const r=score(full,duration,past),n=log.points.length;
    const named=full.roster.length===4&&full.roster.every(Boolean)&&new Set(full.roster).size===4;
    const slots=log.teams.map((team,i)=>[i,team]).filter(([i,t])=>t===log.teams[0]&&i!==0);
    const gaps=reviewGaps(log,hints),available=gaps.flatMap(g=>g.cues);
    controls.innerHTML=log.final?'':`<button class="button button-light" data-mark="start">${edit?.start!=null?'Start '+time(edit.start):'Gültiger Aufschlag'}</button>
      <button class="button button-dark" data-mark="t">Punktende</button>`;
    controls.onclick=e=>{const k=e.target.closest('button')?.dataset.mark;if(k)capture(k)};
    root.innerHTML=`${board(full,r,index,past,basis)}
      ${r.live?physical(a,names,index):''}
      <p>${time(r.live)} von ${time(duration)} Min. im Spiel. Nur bestätigte Ballwechsel fließen in die Heatmap ein.</p>
      ${sparse?'<p role="status">Die Aufnahme hat eine geringe Auflösung oder längere Sichtlücken. Prüfe die Namen nach jedem Seitenwechsel.</p>':''}
      <div class="qactions">${!log.final?`<button class="button button-dark" data-begin>Zum Video</button>
      <button class="button button-light" data-names>Namen zuordnen</button>`:''}
      ${n?`<button class="button button-light" data-final>${log.final?'Wertung wieder öffnen':'Spiel abschließen'}</button>`:''}</div>
      ${n?auditPanel(log,gaps):''}
      ${edit?editor(full,edit):''}
      <div role="alert"></div>
      <details ${n?'':'open'}><summary>Teams, Szenen und Protokoll</summary>
      <div class="qfields"><label>Partner von ${names[0]}<select id="qpartner" ${n?'disabled':''}>${opts(names.map((s,i)=>[i,s]).slice(1),slots[0][0])}</select></label>
      <label>Spielzeit<input id="qdate" type="datetime-local" ${log.final?'disabled':''}></label></div>
      ${signals?.detector==='pt100-v1'?`<p>Fußpositionen im Video je Spieler<br>${names.map((name,i)=>name+' '+pct(coverage[i])).join(' / ')}. Nur bestätigte Spielzeit zählt für Laufwege.</p>`:''}
      <p>Prüfe die Paarung vor dem ersten Punkt. Markiere am Video den gültigen Aufschlag und das Punktende.</p>
      ${available.length?`<p>${available.length} Szenen zur Prüfung. Es können mehrere Hinweise zum selben Schlag gehören.</p>
      <div class="qclips">${available.map(h=>`<button data-qjump="${h.t}">${time(h.t)} &nbsp; ${names[h.i]} / ${h.high?'Arm oben':h.ball?'Ballnähe':'Impuls'}</button>`).join('')}</div>`:''}
      ${n?`<div class="qclips">${log.points.map((p,j)=>`<div><button data-qjump="${p.start??p.t}">${time(p.t)} &nbsp; ${kinds[p.kind]} ${names[p.actor]??''}</button>${log.final?'':`<button data-edit="${j}">Ändern</button>`}</div>`).join('')}</div>`:''}
      <div class="qactions"><button class="button button-light" data-download>Protokoll speichern</button>
      ${log.final?'':'<label class="button button-light">Protokoll einlesen<input type="file" id="qimport" class="visually-hidden" accept=".json"></label>'}</div>
      </details>${method}`;
    if(edit)root.querySelector('#qedit').querySelectorAll('details').forEach((el,k)=>el.open=k?!!edit.sequence:!!edit.note);
    bindBasis(root,value=>basis=value);
    const checkAudit=attachAudit(root,log,auditState);
    const day=root.querySelector('#qdate'),d=new Date(log.played??entry.created);
    day.value=new Date(d-d.getTimezoneOffset()*60000).toISOString().slice(0,16);
    day.onchange=()=>{const played=new Date(day.value).getTime();if(Number.isFinite(played))save({...log,played})};
    root.querySelector('#qpartner').onchange=async e=>{
      const teams=names.map((_,i)=>!i||i===+e.target.value?'A':'B');
      try{
        if(named){await api('/'+id+'/roster','PUT',JSON.stringify({roster:entry.roster,teams}));entry.teams=teams}
        log={...log,teams};render();
      }catch(err){message(err)}
    };
    const imp=root.querySelector('#qimport');
    if(imp)imp.onchange=async()=>{
      try{
        const file=imp.files[0];if(!file)return;
        if(file.size>2e6)throw Error('Protokoll zu groß.');
        const incoming=importReview(JSON.parse(await file.text()),{id,duration,roster:entry.roster,videoKey:data.videoKey});
        if(entry.teams&&incoming.teams.some((t,k)=>(t===incoming.teams[0])!==(entry.teams[k]===entry.teams[0])))throw Error('Die Paarungen stimmen nicht überein.');
        if(n&&!confirm('Vorhandene Punktliste durch das geprüfte Protokoll ersetzen?'))return;
        const teams=incoming.teams[0]===log.teams[0]?incoming.teams:incoming.teams.map(opposite);
        const points=teams===incoming.teams?incoming.points:incoming.points.map(p=>({...p,win:opposite(p.win)}));
        if(entry.teams&&teams.some((t,k)=>t!==entry.teams[k]))throw Error('Paarung vor dem Import prüfen.');
        await save({...log,teams,points,played:incoming.played??log.played,final:false});
      }catch(e){message(e)}
    };
    root.onclick=e=>{
      const b=e.target.closest('button');if(!b||busy)return;
      const a=b.dataset;
      if('qjump'in a)jump(Math.max(0,+a.qjump-1.5));
      if('qplayer'in a){index=+a.qplayer;select(index);render();root.querySelector('.cmp [data-qplayer="'+index+'"]').focus({preventScroll:true})}
      if('begin'in a)jump(at());
      if('names'in a)assign(log);
      if('cancel'in a){edit=null;render()}
      if('edit'in a){edit={...log.points[+a.edit],j:+a.edit};render();root.querySelector('form').scrollIntoView({block:'center'})}
      if('remove'in a&&confirm('Diesen Punkt entfernen?'))save({...log,points:log.points.filter((_,k)=>k!==edit.j)});
      if('final'in a){
        if(!log.final&&!named)return message(Error('Ordne zuerst alle vier Spielernamen zu.'));
        if(!log.final&&!r.eligible)return message(Error('Für die Profilwertung fehlen bestätigte Punkte oder Spieleraktionen. Siehe Wertungsregeln.'));
        if(edit)return message(Error('Bitte zuerst die aktuelle Punktbearbeitung abschließen.'));
        const check=log.final?null:checkAudit();
        if(check&&!check.ok)return;
        if(confirm(log.final?'Spiel bis zum erneuten Abschluss aus den Profilen nehmen?':'Sind alle Punkte inklusive Aufschlagfehlern geprüft und die Spieler richtig zugeordnet?'))save({...log,final:!log.final,audit:check?.audit});
      }
      if('download'in a){
        const link=document.createElement('a');
        link.href=URL.createObjectURL(new Blob([JSON.stringify({...full,videoKey:data.videoKey})],{type:'application/json'}));
        link.download='jarvis-'+id+'.json';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),5000);
      }
    };
    const f=root.querySelector('#qedit');
    if(!f)return;
    function fields(){
      const get=k=>f.elements.namedItem(k).value;
      const k=get('kind');edit.sequence=get('sequence');
      for(const [name,hide] of Object.entries({start:k==='double',actor:k==='unknown'||k==='double',by:k!=='forced',win:k!=='unknown',serve:k==='double'}))f.elements.namedItem(name).parentElement.hidden=hide;
      for(const key of ['start','t','set','server','actor','by','serve','win','kind','note','stroke','flaw']){
        const v=get(key);
        edit[key]=['win','kind','note','stroke','flaw'].includes(key)?v:v===''?null:Number(v);
      }
    }
    f.oninput=fields;fields();
    f.onsubmit=e=>{
      e.preventDefault();fields();
      try{
        const {j,sequence,...p}=edit;
        if(sequence?.trim()&&p.kind!=='double'){
          p.shots=sequence.trim().split(/\n/).map(line=>{
            const [t,id,stroke]=line.trim().split(/\s+/);
            return {t:Number(t.replace(',','.')),i:Number(id)-1,stroke};
          });
        }else delete p.shots;
        p.confirmed=true;
        if(p.kind==='double'){delete p.fault;delete p.phase;p.serve=2;p.start=null;p.actor=p.server;p.stroke='Aufschlag';p.shots=null;p.speed=null}
        if(p.kind!=='double')delete p.phase;
        if(p.kind!=='forced')p.by=null;
        if(p.serve===1)delete p.fault;
        if(p.kind==='unknown'){p.actor=null;p.speed=null;p.flaw='Offen'}
        else p.win=p.kind==='winner'?log.teams[p.actor]:opposite(log.teams[p.actor]);
        const points=[...log.points];points[j??points.length]=p;
        points.sort((a,b)=>a.t-b.t);
        save({...log,points});
      }catch(error){message(error)}
    };
  }
  render();
  if(ready&&data.markers&&!log.final&&(!entry.roster?.every(Boolean)||entry.roster.length!==4))assign(log.points.length||entry.teams||signals?.teams?log:null);
}

