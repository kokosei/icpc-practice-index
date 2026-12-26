import {test} from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import worker from './src/worker.mjs';
const sqlite=new DatabaseSync(':memory:');
const DB={prepare(sql){const stmt=sqlite.prepare(sql);const wrap=values=>({bind:(...args)=>wrap(args),run:async()=>stmt.run(...values),first:async()=>stmt.get(...values)});return wrap([])}};
const auth=email=>({access:{getIdentity:async()=>({email})}});
const url='https://example.workers.dev';
const req=(path,method='GET',body,origin=url)=>new Request(url+path,{method,headers:method==='POST'?{'Content-Type':'application/json',origin}:{},...(body?{body:JSON.stringify(body)}:{})});
const send=async(path,ctx,method='GET',body,origin)=>worker.fetch(req(path,method,body,origin),{DB,OWNER_EMAIL:ctx.access?(await ctx.access.getIdentity()).email:'one@example.com'},ctx);
const data=(accepted,scanned=accepted,qojUser='sample')=>({format:'icpc-qoj-sync-v2',accepted,scanned,qojUser});
test('requires verified Access context on every path, not a caller-provided header',async()=>{
 for(const path of ['/','/catalog.json','/api/progress'])assert.equal((await send(path,{})).status,403);
 const r=await worker.fetch(new Request(url+'/api/progress',{headers:{'Cf-Access-Authenticated-User-Email':'one@example.com'}}),{DB},{});
 assert.equal(r.status,403);
});
test('serves dashboard only to Access identities',async()=>{const r=await send('/',auth('one@example.com'));assert.equal(r.status,200);assert.match(await r.text(),/ICPC 過去問一覧/);assert.equal((await send('/.dev.vars',auth('one@example.com'))).status,404)});
test('cloud sync persists, merges and isolates identities',async()=>{
 const a=auth('one@example.com'),b=auth('two@example.com');
 assert.deepEqual((await(await send('/api/progress',a)).json()).accepted,[]);
 let r=await send('/api/progress',a,'POST',data(['4550:A'],['4550:A','4550:B']));assert.equal(r.status,200);
 assert.deepEqual((await r.json()).accepted,['4550:A']);
 r=await send('/api/progress',a,'POST',data(['4550:C'],['4550:C']));assert.equal(r.status,200);
 const persisted=await(await send('/api/progress',auth('ONE@example.com'))).json();
 assert.deepEqual(new Set(persisted.accepted),new Set(['4550:A','4550:C']));
 assert.deepEqual(new Set(persisted.scanned),new Set(['4550:A','4550:B','4550:C']));
 assert.deepEqual((await(await send('/api/progress',b)).json()).accepted,[]);
 assert.equal((await send('/api/progress',a,'POST',data(['4550:D'],['4550:D'],'different'))).status,409);
});
test('rejects cross-origin and unknown/invalid data',async()=>{
 const a=auth('one@example.com');
 assert.equal((await send('/api/progress',a,'POST',data(['4550:D']), 'https://attacker.example')).status,403);
 assert.equal((await send('/api/progress',a,'POST',data(['fake'],['fake']))).status,400);
 assert.equal((await send('/api/progress',a,'POST',data(['4550:A'],['4550:C']))).status,400);
});
test('denies unconfigured and non-owner Access identities',async()=>{
 for(const OWNER_EMAIL of [undefined,'other@example.com']){
  for(const path of ['/','/api/progress'])assert.equal((await worker.fetch(req(path),{DB,OWNER_EMAIL},auth('one@example.com'))).status,403);
 }
});
