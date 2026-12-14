import {onCourt} from './court.mjs';
import {descriptor} from './vision.mjs';

export function median(images){
  const bg=new Uint8Array(images[0].length);
  const values=new Uint8Array(images.length);
  for(let i=0;i<bg.length;i++){
    for(let k=0;k<images.length;k++)values[k]=images[k][i];
    bg[i]=values.sort()[images.length>>1];
  }
  return bg;
}
// Independently measured silhouettes in a stationary view. Never seed identities or infer feet from these.
export function foreground(pixels,bg,w,h){
  const stride=416, cols=Math.ceil(w/3), rows=Math.ceil(h/3);
  const cells=new Uint8Array(rows*cols);
  let changed=0;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const i=4*(stride*y+x);
    const diff=Math.abs(pixels[i]-bg[i])+Math.abs(pixels[i+1]-bg[i+1])+Math.abs(pixels[i+2]-bg[i+2]);
    if(diff>76){changed++;cells[Math.floor(y/3)*cols+Math.floor(x/3)]++}
  }
  if(changed>w*h*.2)return [];
  const result=[];
  for(let i=0;i<cells.length;i++){
    if(cells[i]<3)continue;
    let left=w,right=0,top=h,bottom=0,n=0;
    const queue=[i];cells[i]=0;
    for(let index=0;index<queue.length;index++){
      const x=queue[index]%cols,y=Math.floor(queue[index]/cols);
      left=Math.min(x*3,left);right=Math.max(x*3+3,right);
      top=Math.min(y*3,top);bottom=Math.max(y*3+3,bottom);n++;
      for(let dy=-3;dy<=3;dy++)for(let dx=-1;dx<=1;dx++){
        const j=(y+dy)*cols+x+dx;
        if(x+dx>=0&&x+dx<cols&&cells[j]>=3){cells[j]=0;queue.push(j)}
      }
    }
    const a=right-left,b=bottom-top;
    if(n<12||n*9<a*b*.18||b<h*.08||b>h*.55||a>b*1.3||a<b*.15||top<h*.25||left<2||right>=w||bottom>=h)continue;
    result.push({rect:[left/w,top/h,right/w,bottom/h],x:(left+right)/(2*w),y:bottom/h,
      height:b/h,score:.43,shirt:descriptor(pixels,stride,left,top,right,bottom),motion:true});
  }
  return result;
}
export function combine(full,far,motion,court){
  // Ignore tiny people behind the far glass and suppress boxes overlapping a stronger view.
  const picks=court?onCourt(far,court).filter(p=>p.score>=.3&&p.depth<=10.5&&p.inside):far.filter(p=>p.score>=.3&&p.y<.35&&p.x>.28&&p.x<.72&&p.y>.08&&p.height>=.058);
  const nearby=(a,b)=>Math.abs(a.x-b.x)<.035 && Math.abs(a.y-b.y)<.055;
  const seen=[...picks,...full.filter(p=>!picks.some(q=>nearby(p,q)))];
  const extra=motion.filter(p=>!seen.some(q=>Math.abs(p.x-q.x)<.055&&Math.abs((p.y-p.height/2)-(q.y-q.height/2))<.09));
  return onCourt([...seen,...extra],court).slice(0,12);
}

export function restoreFar(people,[x,y,w,h]=[.2,0,.6,.5]){
  return people.filter(p=>!p.edge).map(p=>({...p,x:x+w*p.x,y:y+h*p.y,height:p.height*h,
    rect:p.rect.map((v,i)=>i%2?y+h*v:x+w*v)}));
}
