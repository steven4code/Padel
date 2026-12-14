// Moving yellow/green blobs, expressed in source-image fractions. Never project an airborne ball onto the floor.
export function locate(pixels,w,h,stride,previous){
  const mask=new Uint8Array(w*h),found=[];
  for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){
    const j=4*(y*stride+x),r=pixels[j],g=pixels[j+1],b=pixels[j+2];
    if(g<125||r<85||Math.min(r,g)-b<36||r>g*1.02||g>r*1.8)continue;
    if(previous&&Math.abs(g-previous[j+1])+Math.abs(r-previous[j])+Math.abs(b-previous[j+2])<70)continue;
    mask[y*w+x]=1;
  }
  for(let j=0;j<mask.length;j++){
    if(!mask[j])continue;
    let x=0,y=0,left=w,top=h,right=0,bottom=0;
    const queue=[j];mask[j]=0;
    for(let k=0;k<queue.length;k++){
      const a=queue[k],u=a%w,v=Math.floor(a/w);
      x+=u;y+=v;left=Math.min(left,u);right=Math.max(right,u);top=Math.min(top,v);bottom=Math.max(bottom,v);
      for(const b of [a-1,a+1,a-w,a+w,a-w-1,a-w+1,a+w-1,a+w+1])if(mask[b]){mask[b]=0;queue.push(b)}
    }
    const dx=right-left+1,dy=bottom-top+1,n=queue.length;
    if(n<2||Math.max(dx,dy)>Math.max(7,w*.02)||Math.max(dx,dy)>4*Math.min(dx,dy)||n/(dx*dy)<.32)continue;
    found.push([+(x/n/w).toFixed(5),+(y/n/h).toFixed(5),n]);
  }
  return found.length>30?[]:found;
}
export function contacts(rows,pose){
  const [w,h]=pose.dimensions,hits=[];
  for(let k=0;k<rows.length;k++){
    const near=[];
    for(const [x,y] of rows[k]||[]){
      // Exclude the shirt/shorts envelope of every confidently observed body.
      if(pose.frames[k]?.some(j=>{
        if(!j)return false;
        const body=[11,12,23,24].map(a=>j[a]).filter(a=>a?.[2]>=70);
        if(body.length<3)return false;
        const xs=body.map(a=>a[0]),ys=body.map(a=>a[1]),height=Math.max(...ys)-Math.min(...ys);
        return x*1000>=Math.min(...xs)-.18*height*h/w&&x*1000<=Math.max(...xs)+.18*height*h/w&&
          y*1000>=Math.min(...ys)-.12*height&&y*1000<=Math.max(...ys)+.46*height;
      }))continue;
      pose.frames[k]?.forEach((j,i)=>{
        if(!j)return;
        for(const s of [0,1]){
          const [a,b,c]=[j[11+s],j[23+s],j[15+s]];
          if([a,b,c].some(q=>!q||q[2]<76))continue;
          const d=(p,q)=>Math.hypot((p[0]-q[0])*w/1000,(p[1]-q[1])*h/1000);
          const length=d(a,b);
          if(length<20)continue;
          const gap=d(c,[x*1000,y*1000])/length;
          if(gap<1.1)near.push({gap,i,t:k/pose.hz,high:c[1]<a[1],ball:[x,y]});
        }
      });
    }
    near.sort((a,b)=>a.gap-b.gap);
    if(!near.length||near.some(m=>m.i!==near[0].i&&m.gap<near[0].gap+.35))continue;
    const v=near[0];
    if(hits.length&&v.t-hits.at(-1).t<.5){if(v.gap<hits.at(-1).gap)hits.pop();else continue}
    hits.push(v);
  }
  return hits;
}
