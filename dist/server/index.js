// Private Sites Worker. Store each original with R2 multipart uploads for range playback.
const SIZE=8*1024*1024;
const reply=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store'}});
export default {
  async fetch(req,env){
    const url=new URL(req.url);
    if(!url.pathname.startsWith('/api/'))return env.ASSETS.fetch(req);
    const user=req.headers.get('oai-authenticated-user-id');
    if(!user)return reply({error:'Bitte melde dich erneut bei ChatGPT an.'},401);
    if(req.method!=='GET' && req.method!=='HEAD' && req.headers.get('Origin')!==url.origin)return reply({},403);
    const path=/^\/api\/videos(?:\/([a-f0-9]{48})(?:\/(part|finish|video.mp4|reference.jpg|result.json|poses.json|review|roster))?)?$/.exec(url.pathname);
    if(!path)return reply({},404);
    const [,id,file]=path, bucket=env.BUCKET;
    const root='video/'+encodeURIComponent(user)+'/';
    const meta=root+'index/'+id,base=root+'files/'+id+'/';
    const read=async key=>(await bucket.get(key))?.json();
    const save=(key,data)=>bucket.put(key,JSON.stringify(data));
    if(!id && req.method==='GET'){
      const items=await bucket.list({prefix:root+'index/',include:['customMetadata']});
      return reply(items.objects.map(o=>JSON.parse(o.customMetadata.summary)).sort((a,b)=>b.created-a.created));
    }
    const summary=j=>({id:j.id,name:j.name,created:j.created,status:j.status,roster:j.roster,teams:j.teams,count:j.count,points:j.points});
    const write=j=>bucket.put(root+'index/'+j.id,JSON.stringify(j),{customMetadata:{summary:JSON.stringify(summary(j))}});
    if(!id && req.method==='POST'){
      const {name,size,count=4,points=null}=await req.json();
      if(![2,4].includes(count))return reply({},400);
      if(points!==null && (count!==4 || !Array.isArray(points) || points.length!==4 ||
          !points.every(p=>Array.isArray(p)&&p.length===2&&p.every(v=>Number.isFinite(v)&&v>=0&&v<=1))))return reply({},400);
      if(typeof name!=='string'||name.length>150||!/[.](mov|mp4)$/i.test(name)||!Number.isSafeInteger(size)||size<=0||size>12*1024**3)return reply({},400);
      const key=Array.from(crypto.getRandomValues(new Uint8Array(24)),n=>n.toString(16).padStart(2,'0')).join('');
      const m=await bucket.createMultipartUpload(root+'files/'+key+'/video.mp4');
      const j={id:key,name,size,count,points,uploadId:m.uploadId,parts:[],created:Date.now(),status:'uploading'};
      await write(j);return reply(summary(j),201);
    }
    const job=await read(meta);
    if(!job)return reply({},404);
    const multipart=()=>bucket.resumeMultipartUpload(base+'video.mp4',job.uploadId);
    if(!file && req.method==='DELETE'){
      if(job.uploadId)await multipart().abort().catch(()=>{});
      await bucket.delete([meta,...['video.mp4','result.json','poses.json','reference.jpg','review'].map(f=>base+f)]);
      return reply({});
    }
    if(file==='part' && req.method==='PUT' && job.uploadId){
      const offset=Number(url.searchParams.get('offset'));
      if(offset!==job.parts.length*SIZE){
        return reply({},offset>=0&&offset%SIZE===0&&offset<job.parts.length*SIZE?200:409);
      }
      if(Number(req.headers.get('Content-Length'))!==Math.min(SIZE,job.size-offset) || offset>=job.size)return reply({},400);
      const part=await multipart().uploadPart(job.parts.length+1,req.body);
      job.parts.push({partNumber:part.partNumber,etag:part.etag});await write(job);
      return reply({});
    }
    if(file==='finish' && req.method==='POST'){
      if(job.uploadId){
        if(job.parts.length!==Math.ceil(job.size/SIZE))return reply({},409);
        const object=await multipart().complete(job.parts);
        if(object.size!==job.size)return reply({},409);
        delete job.parts;delete job.uploadId;job.status='ready';await write(job);
      }
      return reply(summary(job));
    }
    if(job.uploadId)return reply({},409);
    if(file==='review'){
      if(job.status!=='complete')return reply({},409);
      const key=base+'review';
      const current=await bucket.get(key);
      if(req.method==='GET')return reply({log:current?await current.json():null,rev:current?.etag??null});
      if(req.method!=='PUT')return reply({},405);
      const bytes=Number(req.headers.get('Content-Length'));
      if(!bytes||bytes>2097152)return reply({},413);
      const body=await req.json().catch(()=>null);
      if(!body?.log||body.rev!==(current?.etag??null))return reply({},409);
      const log=body.log;
      if(log.version!==1||!Array.isArray(log.points)||log.points.length>5000||
        !Array.isArray(log.teams)||log.teams.length!==4||!log.teams.every(t=>['A','B'].includes(t))||
        !Number.isFinite(log.duration)||log.duration<=0||log.duration>10800)return reply({},400);
      try{validate(log,log.duration)}catch{return reply({},400)}
      if(typeof log.final!=='boolean'||job.count!==4)return reply({},400);
      if(log.final&&(!job.roster?.every(Boolean)||new Set(job.roster).size!==4))return reply({},400);
      const onlyIf=current?{etagMatches:current.etag}:{etagDoesNotMatch:'*'};
      const saved=await bucket.put(key,JSON.stringify(log),{onlyIf});
      return saved?reply({rev:saved.etag}):reply({},409);
    }
    if(file==='roster' && req.method==='PUT'){
      const body=await req.json();
      const roster=Array.isArray(body)?body:body?.roster;
      const teams=body?.teams;
      if(teams!=null&&(!Array.isArray(teams)||teams.length!==4||!teams.every(t=>['A','B'].includes(t))||teams.filter(t=>t==='A').length!==2))return reply({},400);
      if(!Array.isArray(roster)||roster.length>4||roster.some(x=>typeof x!=='string'||x.length>40))return reply({},400);
      if(new Set(roster.filter(Boolean)).size!==roster.filter(Boolean).length)return reply({},400);
      const review=await read(base+'review');
      if(review?.final||review?.points?.length&&teams&&teams.some((t,k)=>t!==review.teams[k]))return reply({},409);
      if(teams)job.teams=teams;
      job.roster=roster;await write(job);return reply({});
    }
    const type={'reference.jpg':'image/jpeg','result.json':'application/json','poses.json':'application/json','video.mp4':/\.mov$/i.test(job.name)?'video/quicktime':'video/mp4'}[file];
    if(!type)return reply({},404);
    if(req.method==='PUT' && file!=='video.mp4'){
      if(Number(req.headers.get('Content-Length'))>80*1024*1024)return reply({},413);
      await bucket.put(base+file,req.body);
      if(file==='result.json'){job.status='complete';await write(job)}
      return reply({});
    }
    if(!['GET','HEAD'].includes(req.method))return reply({},405);
    const headers={'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
    let range;
    if(file==='video.mp4'){
      headers['Accept-Ranges']='bytes';
      const m=/^bytes=(\d+)-(\d*)$/.exec(req.headers.get('range')||'');
      if(m){
        const offset=Number(m[1]),end=m[2]?Math.min(job.size-1,Number(m[2])):job.size-1;
        if(offset>end)return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+job.size}});
        range={offset,length:end-offset+1};
        headers['Content-Range']='bytes '+offset+'-'+end+'/'+job.size;
      }
    }
    const head=req.method==='HEAD';
    const object=head?await bucket.head(base+file):await bucket.get(base+file,range?{range}:{});
    if(!object)return reply({},404);
    headers['Content-Length']=String(range?.length??object.size);
    return new Response(head?null:object.body,{status:range?206:200,headers});
  }
};

// BEGIN GENERATED VALIDATOR (node tools/worker.mjs)
// Confirmed events and machine proposals deliberately have disjoint schemas.
const kinds={winner:'Winner',forced:'Fehler unter Druck',unforced:'Unerzwungener Fehler',double:'Doppelfehler',unknown:'Ursache offen'};
const strokes=['Offen','Aufschlag','Return','Vorhand','Rückhand','Volley','Lob','Bandeja','Víbora','Smash','Glas','Stopp'];
const flaws=['Offen','Schlagwahl','Ausführung','Beides','Kein Befund'];
const ok=(check,msg)=>{if(!check)throw Error(msg)};
const ratio=(a,b)=>b?a/b:null;
const delta=p=>p.winner+p.created-p.unforced-p.double;
const opposite=t=>t==='A'?'B':'A';

function validate(log,duration){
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
  return log;
}
