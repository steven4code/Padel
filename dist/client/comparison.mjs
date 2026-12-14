// Descriptive comparison shared by the website and CLI. Never feeds MVP or xP.
export const criteria=[
  {key:'winner',label:'Winner',lower:false},
  {key:'created',label:'Druckpunkte',lower:false},
  {key:'ue',label:'UE-Quote',lower:true,percent:true},
  {key:'serve',label:'Aufschlag',lower:false,percent:true},
  {key:'spread',label:'Konstanz',lower:true}
];
const rounded=x=>Number.isFinite(x)?Math.round(x*10)/10:null;
function column(index,p,summary,history){
  const samples=summary?.known??0;
  const fraction=(n,d)=>d?rounded(100*n/d):null;
  const count=n=>samples?(history?fraction(n,samples):n):null;
  const measured=!!p&&samples>0;
  const shots=p?.contacts??0,serves=p?.attempts??0;
  const sparse=!!summary&&summary.resolvedRallies>summary.complete;
  const missing=summary?.missingServer>0;
  const rating=history?p?.form:p?.rating;
  return {
    index,rank:p?.rank??null,rating:rating??null,team:p?.team??null,games:p?.history?.length??null,
    cells:{
      winner:{value:count(p?.winner),count:p?.winner??0,total:samples,eligible:measured},
      created:{value:count(p?.created),count:p?.created??0,total:samples,eligible:measured},
      ue:{value:fraction(p?.contactUE,shots),count:p?.contactUE??0,total:shots,errors:measured?p.unforced:null,partial:sparse,eligible:!sparse&&shots>=20},
      serve:{value:fraction(p?.wonServe,serves),count:p?.wonServe??0,total:serves,partial:missing,eligible:!missing&&serves>=8},
      spread:{value:rounded(p?.dispersion),eligible:Number.isFinite(p?.dispersion),
        scores:history?(p?.history.slice(-5).map(h=>h.match)??[]):(p?.phaseScores??[])}
    }
  };
}
function compare(columns,scope,ready){
  const rows=criteria.map(criterion=>{
    const cells=columns.map(c=>c.cells[criterion.key]);
    const values=cells.map(c=>c.value);
    const comparable=ready&&cells.length===4&&cells.every(c=>c.eligible&&c.value!=null);
    const best=comparable&&new Set(values).size>1?(criterion.lower?Math.min:Math.max)(...values):null;
    // Use the precision shown in the table so equal visible results always tie.
    const leaders=columns.filter((_,i)=>best!=null&&values[i]===best).map(c=>c.index);
    return {...criterion,leaders};
  });
  return {scope,columns,rows};
}
export function matchComparison(result){
  return compare(result.players.map(p=>column(p.i,p,result,false)),'match',result.eligible);
}
export function profileComparison(profiles,ids){
  return compare(ids.map((id,i)=>column(i,profiles.get(id),profiles.get(id),true)),'profile',true);
}
