import {validate} from './match.mjs';

// This sampled digest guards against accidental cross-video imports. It is not authentication.
export async function videoKey(file){
  const n=Math.min(65536,file.size),last=file.size-n;
  const sample=new Blob([0,Math.floor(last/2),last].map(x=>file.slice(x,x+n)));
  const digest=await crypto.subtle.digest('SHA-256',await sample.arrayBuffer());
  return file.size+'-'+Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('');
}

export function importReview(incoming,{id,duration,videoKey,roster}){
  const same=!!id&&incoming.id===id;
  if(videoKey&&incoming.videoKey&&videoKey!==incoming.videoKey)throw Error('Videoprüfsumme stimmt nicht überein.');
  if(!same&&(!videoKey||videoKey!==incoming.videoKey))throw Error('Das Protokoll gehört zu einem anderen Video.');
  if(!Number.isFinite(incoming.duration)||Math.abs(incoming.duration-duration)>.05)throw Error('Die Videolänge stimmt nicht überein.');
  validate(incoming,incoming.duration);
  const known=a=>Array.isArray(a)&&a.length===4&&a.every(Boolean)&&new Set(a).size===4;
  if(!known(incoming.roster)){
    if(!same)throw Error('Für ein externes Protokoll fehlen die vier Namen.');
    return validate({version:1,duration,teams:incoming.teams,points:incoming.points,final:false,played:incoming.played},duration);
  }
  if(!known(roster)||incoming.roster.some(v=>!roster.includes(v)))throw Error('Bitte zuerst die vier Spieler zuordnen.');
  const mapped=i=>i==null?null:roster.indexOf(incoming.roster[i]);
  const teams=roster.map(v=>incoming.teams[incoming.roster.indexOf(v)]);
  const points=incoming.points.map(p=>({...p,actor:mapped(p.actor),by:mapped(p.by),server:mapped(p.server),
    shots:p.shots?.map(s=>({...s,i:mapped(s.i)}))}));
  return validate({version:1,duration,teams,points,played:incoming.played,final:false},duration);
}
