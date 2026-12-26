import {test} from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import worker from './src/worker.mjs';
const sqlite=new DatabaseSync(':memory:');
const DB={prepare(sql){const stmt=sqlite.prepare(sql);const wrap=values=>({bind:(...args)=>wrap(args),run:async()=>stmt.run(...values),first:async()=>stmt.get(...values)});return wrap([])}};
const env={DB,GH_CLIENT_ID:'test',GH_CLIENT_SECRET:'test',SESSION_KEY:'test-key'};
const url='https://example.workers.dev';
function send(path,cookie='',body,origin=url){
 return worker.fetch(new Request(url+path,{method:body?'POST':'GET',headers:{cookie,origin,'Content-Type':'application/json','Cf-Access-Authenticated-User-Email':'fake@example.com'},body:body&&JSON.stringify(body)}),env);
}
const cookieOf=r=>r.headers.getSetCookie()[0].split(';')[0];
async function login(t,id=118099269){
 const start=await send('/');
 assert.equal(start.status,302);
 const u=new URL(start.headers.get('location'));
 assert.equal(u.origin,'https://github.com');
 const state=u.searchParams.get('state');
 const flow=cookieOf(start);
 assert.equal((await send('/auth/callback?code=test&state=invalid',flow)).status,403);
 const mock=t.mock.method(globalThis,'fetch',async (path,opts)=>{
  if(path==='https://github.com/login/oauth/access_token'){
   const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(opts.body.get('code_verifier')));
   assert.equal(Buffer.from(hash).toString('base64url'),u.searchParams.get('code_challenge'));
   return Response.json({access_token:'temporary'});
  }
  assert.equal(path,'https://api.github.com/user');
  assert.equal(opts.headers.Authorization,'Bearer temporary');
  return Response.json({id});
 });
 try{return await send('/auth/callback?code=test&state='+state,flow)}finally{mock.mock.restore()}
}
test('only owner gets a signed session',async t=>{
 for(const path of ['/catalog.json','/api/progress','/index.html'])assert.equal((await send(path)).status,403);
 assert.equal((await login(t,123)).status,403);
 const r=await login(t);
 assert.equal(r.status,302);
 const c=cookieOf(r);
 assert.match(await (await send('/',c)).text(),/ICPC 過去問一覧/);
 assert.equal((await send('/api/progress',c.replace('118099269','123'))).status,403);
 assert.equal((await send('/api/progress',c.slice(0,-3)+'abc')).status,403);
 assert.match((await send('/auth/logout',c,{})).headers.get('set-cookie'),/Max-Age=0/);
});
const data=(accepted,scanned=accepted,qojUser='sample')=>({format:'icpc-qoj-sync-v2',accepted,scanned,qojUser});
test('sessions merge ACs and reject invalid imports',async t=>{
 const a=cookieOf(await login(t)),b=cookieOf(await login(t));
 const post=(body,origin)=>send('/api/progress',a,body,origin);
 assert.equal((await post(data(['4550:A'],['4550:A','4550:B']))).status,200);
 assert.equal((await send('/api/progress',b,data(['4550:C']))).status,200);
 const persisted=await(await send('/api/progress',a)).json();
 assert.deepEqual(persisted.accepted,['4550:A','4550:C']);
 assert.deepEqual(persisted.scanned,['4550:A','4550:B','4550:C']);
 assert.equal((await post(data(['4550:D'],['4550:D'],'different'))).status,409);
 assert.equal((await post(data(['4550:D']),'https://attacker.example')).status,403);
 assert.equal((await post(data(['fake']))).status,400);
 assert.equal((await post(data(['4550:A'],['4550:C']))).status,400);
});
