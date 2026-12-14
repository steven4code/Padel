import {reconcile} from './match.mjs';

// Combine repeated cues for review only. Never combine or infer scored points.
export function groupCues(hints){
  const out=[];
  for(const h of [...hints].sort((a,b)=>a.t-b.t)){
    const last=out.at(-1);
    if(last&&h.i===last.i&&h.t-last.t<=.4+1e-8){
      last.end=h.t;last.count++;last.high||=h.high;last.ball||=h.ball;
    }else out.push({...h,end:h.t,count:1});
  }
  return out;
}

// Enumerate the complement of confirmed rallies, including silent sections.
// A double fault is a time marker and does not create active seconds.
export function reviewGaps(log,hints=[]){
  const gaps=[],cues=hints.filter(h=>h.t>=0&&h.t<log.duration).sort((a,b)=>a.t-b.t);
  let from=0,i=0;
  function add(to){
    if(to<=from)return;
    const items=[];
    while(i<cues.length&&cues[i].t<to){
      const h=cues[i++];
      if(h.t>=from)items.push(h);
    }
    gaps.push({from,to,cues:groupCues(items)});
  }
  for(const p of log.points){
    add(p.start??p.t);from=p.t;
    while(i<cues.length&&cues[i].t<=p.t)i++;
  }
  add(log.duration);
  return gaps;
}
const ts=t=>Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0');
export function auditPanel(log,gaps){
  if(log.final)return '<p>'+(!log.audit?'Früherer Abschluss ohne separaten Punktabgleich.':log.audit.mode==='review'?'Abschluss nach vollständiger Sichtprüfung.':log.audit.order?'Kontrollstand und Punktfolge stimmen überein.':'Kontrollstand beider Teams stimmt überein.')+'</p>';
  const list=gaps.slice().sort((a,b)=>b.cues.length-a.cues.length||(b.to-b.from)-(a.to-a.from));
  return `<details id="qaudit"><summary>Vollständigkeit prüfen</summary>
    <p>Kontrolliere zuerst die Zeiträume mit vielen Hinweisen. Auch Pausen und Fehlaufschläge können Bewegungen auslösen.</p>
    <div class="qclips">${list.map(g=>`<div><button data-qjump="${g.from}">${ts(g.from)} – ${ts(g.to)}</button><span>${g.cues.length} ${g.cues.length===1?'Hinweis':'Hinweise'}</span></div>`).join('')}</div>
    <p>Vergleiche die gewonnenen Einzelpunkte inklusive Doppelfehlern mit einer unabhängigen Zählung. Ein Satzergebnis wie 6:4 reicht dafür nicht.</p>
    <div class="qfields"><label>Kontrollpunkte Team A<input type="number" min="0" max="5000" inputmode="numeric" id="qa"></label>
    <label>Kontrollpunkte Team B<input type="number" min="0" max="5000" inputmode="numeric" id="qb"></label>
    <label>Punktfolge, optional<input id="qorder" maxlength="10000" placeholder="ABBA…" autocomplete="off"></label></div>
    <label class="qseen"><input type="checkbox" id="qseen">Ich habe das ganze Video geprüft und alle Punkte erfasst.</label>
    <p id="qresult" role="status"></p></details>`;
}
export function attachAudit(root,log,state){
  const panel=root.querySelector('#qaudit');
  if(!panel)return;
  const [a,b,sequence,seen]=panel.querySelectorAll('input');
  a.value=state.a??'';b.value=state.b??'';sequence.value=state.sequence??'';seen.checked=!!state.checked;
  const update=()=>{
    Object.assign(state,{a:a.value,b:b.value,sequence:sequence.value,checked:seen.checked});
    const order=sequence.value.replace(/\s/g,'').toUpperCase();
    const counts=a.value!==''||b.value!==''||order||a.validity.badInput||b.validity.badInput;
    const audit=counts?{mode:'counts',A:a.valueAsNumber,B:b.valueAsNumber,order:order||undefined}:{mode:'review',checked:seen.checked};
    const result=reconcile(log.points,audit);
    panel.querySelector('#qresult').textContent=!result.ok?result.reason:counts?'Der Kontrollstand stimmt überein.':'Sichtprüfung bestätigt, ohne unabhängige Zählung.';
    return {...result,audit};
  };
  panel.oninput=update;update();
  return ()=>{
    const result=update();
    if(!result.ok){panel.open=true;panel.scrollIntoView({block:'center'})}
    return result;
  };
}
