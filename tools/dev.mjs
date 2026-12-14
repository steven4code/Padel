// Dev-only in-memory R2 adapter. The hosted build exclusively serves dist/.
import http from 'node:http';
import fs from 'node:fs';
import {resolve,extname} from 'node:path';
import worker from '../dist/server/index.js';
const files=new Map();
const BUCKET={
  async put(key,value,opts={}){
    const was=files.get(key);
    if(opts.onlyIf?.etagMatches&&was?.etag!==opts.onlyIf.etagMatches||opts.onlyIf?.etagDoesNotMatch==='*'&&was)return null;
    const body=Buffer.from(await new Response(value).arrayBuffer());
    const obj={key,body,size:body.length,etag:crypto.randomUUID(),json:async()=>JSON.parse(body),customMetadata:opts.customMetadata};
    files.set(key,obj);return obj;
  },
  async list({prefix}){return {objects:[...files.values()].filter(o=>o.key.startsWith(prefix))}},
  async get(key,{range}={}){
    const o=files.get(key);
    return o&&range?{...o,body:o.body.subarray(range.offset,range.offset+range.length)}:o;
  },
  async head(key){return files.get(key)},
  async delete(keys){keys.forEach(k=>files.delete(k))},
  parts:new Map(),
  async createMultipartUpload(key){this.parts.set(key,[]);return {uploadId:key}},
  resumeMultipartUpload(key){
    const list=this.parts.get(key);
    return {abort:()=>Promise.resolve(this.parts.delete(key)),uploadPart:async(n,body)=>{
      list[n-1]=Buffer.from(await new Response(body).arrayBuffer());return {partNumber:n,etag:String(n)}
    },complete:()=>this.put(key,Buffer.concat(list))};
  }
};
const root=resolve('dist/client');
const assets={fetch:async req=>{
  const pathname=new URL(req.url).pathname;
  const file=resolve(root,'.'+(pathname==='/'?'/index.html':pathname));
  if(!file.startsWith(root+'/')||!fs.statSync(file,{throwIfNoEntry:false})?.isFile())return new Response(null,{status:404});
  const mime={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'application/javascript','.mjs':'application/javascript','.json':'application/json','.svg':'image/svg+xml','.woff2':'font/woff2','.wasm':'application/wasm','.png':'image/png','.webp':'image/webp'};
  return new Response(fs.readFileSync(file),{headers:{'Content-Type':mime[extname(file)]||'application/octet-stream'}});
}};
const option=(s,def)=>process.argv.includes(s)?process.argv[process.argv.indexOf(s)+1]:def;
http.createServer(async(req,res)=>{
  try{
    const origin='http://'+req.headers.host;
    const headers=new Headers(req.headers);
    headers.set('oai-authenticated-user-id','local');
    if(headers.has('origin'))headers.set('origin',origin);
    const r=await worker.fetch(new Request(origin+req.url,{method:req.method,headers,body:['GET','HEAD'].includes(req.method)?null:req,duplex:'half'}),{BUCKET,ASSETS:assets});
    res.writeHead(r.status,Object.fromEntries(r.headers));res.end(Buffer.from(await r.arrayBuffer()));
  }catch{res.writeHead(500);res.end()}
}).listen(Number(option('--port',process.env.PORT||5173)),option('--host','127.0.0.1'));
