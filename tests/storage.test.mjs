import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../dist/server/index.js';

test('Private roster, invalid assignments, review validation, stale saves and removal',async()=>{
 const files=new Map(),id='1'.repeat(48),key='video/one/index/'+id;
 let n=0;
 const BUCKET={get:k=>files.get(k),put:(k,value,opts)=>{
   const v={etag:String(++n),json:async()=>JSON.parse(value)};files.set(k,v);return v;
 }, delete:list=>list.forEach(k=>files.delete(k))};
 BUCKET.put(key,JSON.stringify({id,count:4,status:'complete'}));
 const url='https://example.test';
 const call=(file,body,user='one',origin=url)=>{
   const text=body?JSON.stringify(body):undefined;
   return worker.fetch(new Request(url+'/api/videos/'+id+file,{method:!file?'DELETE':body?'PUT':'GET',body:text,
    headers:{origin,'oai-authenticated-user-id':user,'content-length':String(text?.length||0)}}),{BUCKET});
 };
 const teams=['A','B','B','A'],roster=['p','q','r','s'];
 assert.equal((await call('/review',null,'two')).status,404);
 assert.equal((await call('/review',null,'')).status,401);
 assert.equal((await call('/roster',{teams,roster},'one','https://other.test')).status,403);
 assert.equal((await call('/roster',{teams,roster:['p','p','r','s']})).status,400);
 assert.equal((await call('/roster',{teams,roster})).status,200);
 assert.deepEqual((await files.get(key).json()).teams,teams);
 const log={teams,points:[],version:1,duration:100,final:false};
 assert.equal((await call('/review',{log:{...log,points:[{phase:'pause'}]},rev:null})).status,400);
 const saved=await call('/review',{log,rev:null});assert.equal(saved.status,200);
 assert.equal((await call('/review',{log,rev:null})).status,409);
 const {rev}=await saved.json();
 assert.deepEqual(await (await call('/review')).json(),{rev,log});
 assert.equal((await call('')).status,200);
 assert.equal(files.size,0);
});
