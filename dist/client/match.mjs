// Confirmed events and machine proposals deliberately have disjoint schemas.
export const kinds={winner:'Winner',forced:'Fehler unter Druck',unforced:'Unerzwungener Fehler',double:'Doppelfehler',unknown:'Ursache offen'};
export const strokes=['Offen','Aufschlag','Return','Vorhand','Rückhand','Volley','Lob','Bandeja','Víbora','Smash','Glas','Stopp'];
export const flaws=['Offen','Schlagwahl','Ausführung','Beides','Kein Befund'];
const ok=(check,msg)=>{if(!check)throw Error(msg)};
const ratio=(a,b)=>b?a/b:null;
export const delta=p=>p.winner+p.created-p.unforced-p.double;
export const opposite=t=>t==='A'?'B':'A';

// A matching score is a consistency check. It cannot prove that the recording is complete.
export function reconcile(points,ref){
  const A=points.filter(p=>p.win==='A').length,B=points.length-A;
  if(!ref)return {A,B,ok:false,reason:'Bitte die Vollständigkeit prüfen.'};
  if(ref.mode==='review')return {A,B,ok:ref.checked===true,reason:'Bitte das gesamte Video prüfen.'};
  if(ref.mode!=='counts'||![ref.A,ref.B].every(n=>Number.isSafeInteger(n)&&n>=0&&n<=5000))
    return {A,B,ok:false,reason:'Gib für beide Teams die Zahl gewonnener Punkte ein.'};
  const discrepancies=[];
  for(const [team,n] of Object.entries({A,B})){
    const diff=ref[team]-n;
    if(diff)discrepancies.push('Team '+team+' hat '+Math.abs(diff)+' '+(Math.abs(diff)===1?'Punkt':'Punkte')+(diff>0?' zu wenig':' zu viel'));
  }
  if(ref.order!=null&&(!/^[AB]+$/.test(ref.order)||typeof ref.order!=='string'||ref.order.length!==ref.A+ref.B||ref.order.split('A').length-1!==ref.A))
    return {A,B,ok:false,reason:'Punktfolge und Kontrollstand widersprechen sich.'};
  if(ref.order){
    const j=points.findIndex((p,i)=>p.win!==ref.order[i]);
    if(j>=0)discrepancies.push('Abweichung bei Punkt '+(j+1));
  }
  return {A,B,ok:!discrepancies.length,reason:discrepancies.join('. ')};
}
export function rankReady(points){
  const n=[0,0,0,0];let known=0;
  for(const p of points)if(p.kind!=='unknown'){
    known++;n[p.kind==='forced'?p.by:p.actor]++;
  }
  return known>=20&&known>=points.length*.8&&n.every(v=>v>=3);
}
export function checkFinal(log){
  const audit=reconcile(log.points,log.audit);
  ok(audit.ok,audit.reason);
  ok(rankReady(log.points),'Für die Profilwertung fehlen bestätigte Aktionen.');
}


export function validate(log,duration){
  const {teams,points}=log;
  ok(Number.isFinite(log.duration)&&log.duration>0&&log.duration===duration,'Videodauer prüfen.');
  ok(log.played==null||Number.isFinite(log.played)&&Number.isFinite(new Date(log.played).getTime()),'Ungültige Spielzeit.');
  ok(log.version===1&&Array.isArray(teams)&&teams.length===4&&teams.every(t=>['A','B'].includes(t))&&teams.filter(t=>t==='A').length===2,'Zwei Spieler pro Team auswählen.');
  ok(Array.isArray(points)&&points.length<=5000,'Ungültige Punktliste.');
  const player=i=>Number.isInteger(i)&&i>=0&&i<4;
  let previous=-1,lastSet=0;
  for(const p of points){
    ok(Number.isFinite(p.t)&&p.t>=0&&p.t<=duration&&p.t>previous,'Die Punktzeiten müssen eindeutig sein und im Video liegen.');
    ok(p.confirmed===true && typeof p.kind==='string' && Object.hasOwn(kinds,p.kind)&&['A','B'].includes(p.win),'Bitte Punktgewinner und Ursache prüfen.');
    ok(p.server==null||player(p.server),'Ungültiger Aufschläger.');
    ok(p.phase==null||p.phase===(p.kind==='double'?'double':'live'),'Unterbrechungen sind keine Punkte.');
    ok(p.set==null||Number.isInteger(p.set)&&p.set>0&&p.set>=lastSet&&p.set<=9,'Satzfolge prüfen.');
    if(p.set)lastSet=p.set;
    if(p.kind==='double'){
      ok(player(p.server)&&p.actor===p.server&&p.serve===2&&p.start==null&&(p.stroke==null||p.stroke==='Aufschlag')&&p.shots==null&&p.speed==null,'Doppelfehler nur als separaten Aufschlagpunkt erfassen.');
    }else{
      ok([1,2].includes(p.serve)&&Number.isFinite(p.start)&&p.start>=0&&p.start>previous&&p.start<p.t,'Start beim gültigen Aufschlag setzen. Ballwechsel dürfen sich nicht überschneiden.');
      if(p.fault!=null)ok(p.serve===2&&Number.isFinite(p.fault)&&p.fault>=0&&p.fault>previous&&p.fault<p.start,'Der erste Fehlversuch liegt vor dem zweiten Aufschlag.');
      if(p.stroke==='Aufschlag')ok(p.kind==='winner'&&(p.server==null||p.actor===p.server),'Fehlaufschläge separat behandeln.');
      if(p.stroke==='Return'&&p.server!=null&&p.actor!=null)ok(teams[p.actor]!==teams[p.server],'Der Rückschlag gehört zum anderen Team.');
      if(p.kind==='forced'&&p.stroke==='Return'&&p.server!=null)ok(p.by===p.server,'Der Aufschläger erzeugt den Return-Druck.');
    }
    if(p.kind==='unknown')ok(p.actor==null&&p.flaw!=='Kein Befund','Bei ungeklärter Ursache keinen Spieler belasten.');
    else ok(player(p.actor)&&teams[p.actor]===(p.kind==='winner'?p.win:opposite(p.win)),'Spieler und Punktgewinner widersprechen einander.');
    ok(p.kind==='forced'?player(p.by)&&teams[p.by]===p.win:p.by==null,'Bitte den Druck erzeugenden Gegner prüfen.');
    ok(strokes.includes(p.stroke??'Offen')&&flaws.includes(p.flaw??'Offen'),'Schlag oder Befund unbekannt.');
    ok(p.note==null||typeof p.note==='string'&&p.note.length<=240,'Befund zu lang.');
    if(['Schlagwahl','Ausführung','Beides'].includes(p.flaw))ok(p.note?.trim().length>=4&&p.actor!=null,'Bitte den sichtbaren Befund kurz beschreiben.');
    if(p.speed!=null)ok(Number.isFinite(p.speed)&&p.speed>0&&p.speed<=300&&['radar','3d'].includes(p.method)&&p.actor!=null,'Tempo nur mit Radar oder geprüfter 3D-Messung.');
    if(p.shots!=null){
      ok(Array.isArray(p.shots)&&p.shots.length>0&&p.shots.length<=500,'Schlagfolge fehlt.');
      ok(p.shots[0].t===p.start&&p.shots[0].stroke==='Aufschlag'&&p.shots.slice(1).every(s=>s.stroke!=='Aufschlag'),'Nur einen gültigen Aufschlag am Beginn erfassen.');
      ok(p.shots.length>1||['winner','unknown'].includes(p.kind),'Ein Fehlaufschlag ist kein Rallyfehler.');
      ok(p.shots.every((s,i)=>s.stroke!=='Return'||i===1),'Nur der zweite Kontakt kann ein Return sein.');
      let last=previous,team=null;
      for(const s of p.shots){
        ok(player(s.i)&&teams[s.i]!==team&&Number.isFinite(s.t)&&s.t>last&&s.t<=p.t&&strokes.includes(s.stroke),'Schlagfolge, Zeiten und Teams prüfen.');
        last=s.t;team=teams[s.i];
      }
      ok(p.server==null||p.shots[0].i===p.server,'Falscher Aufschläger.');
      ok(p.actor==null||p.shots.at(-1).i===p.actor,'Letzter Spieler stimmt nicht.');
      if(p.kind==='forced')ok(p.shots.at(-2)?.i===p.by,'Druckspieler stimmt nicht.');
      if(p.stroke&&p.stroke!=='Offen')ok(p.shots.at(-1).stroke===p.stroke,'Letzter Schlag stimmt nicht.');
    }
    previous=p.t;
  }
  if(log.final===true&&log.audit!=null)checkFinal(log);
  return log;
}

// Prior-only empirical model. No labels of the evaluated match feed the forecast.
export function expected(log,history=[]){
  const ids=log.roster;
  if(!log.id||!Array.isArray(ids)||ids.length!==4||!ids.every(Boolean)||new Set(ids).size!==4)return null;
  const counts=ids.map(()=>[0,0]),seen=new Set([log.id]);
  let matches=0;
  for(const past of history){
    if(past.final!==true||!past.id||seen.has(past.id)||!((past.played??past.created)<(log.played??log.created))||!Array.isArray(past.roster)||past.roster.length!==4||new Set(past.roster).size!==4||!ids.every(id=>past.roster.includes(id)))continue;
    try{validate(past,past.duration)}catch{continue}
    const map=past.roster.map(id=>ids.indexOf(id));
    if(map.some((i,a)=>map.some((j,b)=>(past.teams[a]===past.teams[b])!==(log.teams[i]===log.teams[j]))))continue;
    seen.add(past.id);
    let used=false;
    for(const p of past.points){
      if(p.server==null)continue;
      const c=counts[map[p.server]];
      c[0]+=Number(p.win===past.teams[p.server]);c[1]++;used=true;
    }
    if(used)matches++;
  }
  if(matches<2||!log.points.length||log.points.some(p=>p.server==null||counts[p.server][1]<15))return null;
  let a=0;
  for(const p of log.points){
    const [w,n]=counts[p.server],prob=(w+1)/(n+2);
    a+=log.teams[p.server]==='A'?prob:1-prob;
  }
  return {A:a,B:log.points.length-a,matches,counts};
}

const ratingFor=(positive,total)=>total?Math.round(1000*(positive+4)/(total+8))/10:null;
const spread=values=>{
  if(values.length<3||!values.every(Number.isFinite))return null;
  const mean=values.reduce((sum,v)=>sum+v,0)/values.length;
  return Math.sqrt(values.reduce((sum,v)=>sum+(v-mean)**2,0)/values.length);
};

export function score(input,duration,history=[]){
  const log=validate(input,duration);
  const players=log.teams.map((team,i)=>({i,team,winner:0,created:0,forced:0,unforced:0,double:0,
    contacts:0,contactUE:0,attempts:0,wonServe:0,shots:{},incidents:[],speeds:[],bins:[]}));
  const teams=Object.fromEntries(['A','B'].map(t=>[t,{won:0,winner:0,created:0,gifts:0,double:0,unknown:0}]));
  const live=log.points.reduce((v,p)=>v+(p.kind==='double'?0:p.t-p.start),0);
  const span=live<=300?60:live<=1800?180:300;
  let clock=0;
  const blocks=[];
  let complete=0;
  // Common thirds by adjudicated point order. Pauses and unknown outcomes cannot move a boundary.
  const known=log.points.filter(p=>p.kind!=='unknown').length;
  const phases=players.map(()=>Array.from({length:3},()=>({positive:0,total:0})));
  let ordinal=0;
  for(const p of log.points){
    const team=teams[p.win],a=players[p.actor];
    team.won++;
    if(p.kind!=='unknown'){
      const bucket=phases[p.kind==='forced'?p.by:p.actor][Math.floor(3*ordinal++/known)];
      bucket.total++;
      if(p.kind==='forced'||p.kind==='winner')bucket.positive++;
    }
    if(p.server!=null){
      const s=players[p.server];s.attempts++;s.wonServe+=Number(s.team===p.win);
    }
    if(a){
      a[p.kind]++;a.incidents.push(p);
      if(p.speed!=null)a.speeds.push({t:p.t,stroke:p.stroke,speed:p.speed,method:p.method});
    }
    if(p.kind==='forced'){players[p.by].created++;players[p.by].incidents.push(p);team.created++}
    else if(p.kind==='unforced')team.gifts++;
    else team[p.kind]++;
    if(p.kind==='double')continue;
    const end=clock+p.t-p.start;
    const block=blocks[Math.max(0,Math.ceil(end/span)-1)]??={t:p.start,n:0,ue:[0,0,0,0]};
    if(p.kind!=='unknown')block.n++;
    if(p.kind==='unforced')block.ue[p.actor]++;
    if(p.shots&&p.kind!=='unknown'){
      complete++;
      for(const s of p.shots){
        const player=players[s.i],bin=Math.max(0,Math.floor((clock+Math.min(s.t-p.start,p.t-p.start-1e-8))/span));
        const b=player.bins[bin]??={t:s.t,n:0,ue:0};
        const split=player.shots[s.stroke]??={n:0,ue:0,winners:0,pressure:0};
        player.contacts++;b.n++;split.n++;
        if(s===p.shots.at(-1)){
          if(p.kind==='unforced'){player.contactUE++;b.ue++;split.ue++}
          if(p.kind==='winner')split.winners++;
        }
        if(p.kind==='forced'&&s===p.shots.at(-2))split.pressure++;
      }
    }
    clock=end;
  }
  for(const p of players){
    p.net=delta(p);
    const positive=p.winner+p.created;
    p.decisions=positive+p.unforced+p.double;
    // Beta(4,4) regularises the proportion of positive decisive actions.
    p.rating=ratingFor(positive,p.decisions);
    p.phaseScores=phases[p.i].map(b=>b.total>=3?ratingFor(b.positive,b.total):null);
    p.dispersion=spread(p.phaseScores);
    p.ueRate=ratio(p.contactUE,p.contacts);
    p.serveRate=ratio(p.wonServe,p.attempts);
    p.share=ratio(p.winner+p.created,teams[p.team].won);
    p.bins=Array.from({length:Math.ceil(live/span)},(_,i)=>{
      const b=p.bins[i];return b?{...b,rate:b.ue/b.n}:null;
    });
  }
  const resolvedRallies=known-teams.A.double-teams.B.double;
  const missingServer=log.points.filter(p=>p.server==null).length;
  const ranking=players.slice().sort((a,b)=>(b.rating??-1)-(a.rating??-1)||a.i-b.i);
  const eligible=rankReady(log.points);
  for(const p of players)p.rank=eligible?1+players.filter(q=>q.rating>p.rating).length:null;
  const best=eligible&&ranking[0].rating>ranking[1].rating?ranking[0].i:null;
  // Only actual receiver contacts count toward involvement, never serves or point endings as proxies.
  for(const p of players){
    const same=players.filter(a=>a.team===p.team);
    const received=a=>a.contacts-(a.shots.Aufschlag?.n??0);
    p.received=received(p);
    p.involvement=ratio(p.received,same.reduce((sum,a)=>sum+received(a),0));
    p.cost=ratio(p.unforced+p.double,teams[opposite(p.team)].won);
  }
  return {players,teams,ranking,best,eligible,known,complete,resolvedRallies,missingServer,span,live,blocks,xp:expected(log,history)};
}

export function profiles(logs){
  const table=new Map(),seen=new Set();
  const order=l=>l.played??l.created;
  const rank=value=>1+[...table.values()].filter(p=>p.form>value).length;
  for(const l of [...logs].sort((a,b)=>order(a)-order(b)||String(a.id).localeCompare(String(b.id)))){
    if(!l.id||seen.has(l.id)||l.final!==true||!Number.isFinite(order(l))||
      !Array.isArray(l.roster)||l.roster.length!==4||!l.roster.every(Boolean)||new Set(l.roster).size!==4)continue;
    let r;try{r=score(l,l.duration)}catch{continue}
    if(!r.eligible)continue;
    seen.add(l.id);
    for(const p of r.players){
      const id=l.roster[p.i];
      const row=table.get(id)??{id,history:[],sum:0,winner:0,created:0,unforced:0,forced:0,double:0,contacts:0,contactUE:0,attempts:0,wonServe:0,known:0,complete:0,resolvedRallies:0,missingServer:0};
      const last=row.history.at(-1);
      row.form=last?Math.round((.8*row.form+.2*p.rating)*10)/10:p.rating;
      row.sum+=p.rating;
      for(const field of ['winner','created','unforced','forced','double','contacts','contactUE','attempts','wonServe'])row[field]+=p[field];
      for(const field of ['known','complete','resolvedRallies','missingServer'])row[field]+=r[field];
      row.history.push({id:l.id,date:order(l),match:p.rating,place:p.rank,form:row.form,previous:row.rank,ue:p.unforced,pressure:p.forced,created:p.created,winner:p.winner,
        change:last?Math.round((row.form-last.form)*10)/10:null,average:row.sum/(row.history.length+1)});
      const window=row.history.slice(-5).map(h=>h.match);
      row.dispersion=spread(window);
      table.set(id,row);
    }
    for(const row of table.values()){
      row.rank=rank(row.form);
      if(row.history.at(-1).id===l.id)row.history.at(-1).rank=row.rank;
    }
  }
  return table;
}
