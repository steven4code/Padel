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

test('The Worker validates recording duration, teams, roster, audit, counts and completion independently',async()=>{
 const files=new Map(),id='2'.repeat(48),key='video/two/index/'+id;
 const teams=['A','A','B','B'],roster=['p','q','r','s'];
 const BUCKET={get:k=>files.get(k),put:(k,value)=>{
   const v={etag:crypto.randomUUID(),json:async()=>JSON.parse(value)};files.set(k,v);return v;
 }};
 BUCKET.put(key,JSON.stringify({id,count:4,status:'ready',teams,roster}));
 const origin='https://example.test';
 const call=async (path,body,headers={})=>{
   const text=JSON.stringify(body);
   const response=await worker.fetch(new Request(origin+'/api/videos/'+id+'/'+path,{method:'PUT',body:text,
    headers:{origin,'oai-authenticated-user-id':'two','content-length':String(text.length),...headers}}),{BUCKET});
   return response.status;
 };
 assert.equal(await call('result.json',{}),400);
 assert.equal(await call('result.json',{duration_s:150},{'X-Video-Duration':'150'}),200);
 assert.equal(await call('result.json',{duration_s:15},{'X-Video-Duration':'15'}),409);
 const log={duration:150,version:1,final:true,teams,points:Array.from({length:24},(_,j)=>({
  start:6*j+1,t:6*j+4,actor:j%4,kind:'winner',serve:1,win:teams[j%4],confirmed:true
 }))};
 const save=(entry,ids=roster)=>call('review',{log:entry,roster:ids,rev:null});
 assert.equal(await save(log),400);
 log.audit={mode:'counts',A:12,B:12};
 assert.equal(await save({...log,duration:151}),400);
 assert.equal(await save({...log,teams:['A','B','A','B']}),409);
 assert.equal(await save(log,roster.toReversed()),409);
 assert.equal(await save({...log,audit:{mode:'counts',A:11,B:13}}),400);
 assert.equal(await save(log),200);
 assert.equal(await save(log),409);
});
