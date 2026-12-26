import assets from './assets.generated.mjs';
const catalog=JSON.parse(assets['/catalog.json'].body);
const valid=new Set(catalog.contests.flatMap(c=>c.labels.map(l=>c.id+':'+l)));
const schema="CREATE TABLE IF NOT EXISTS progress (account TEXT PRIMARY KEY, accepted TEXT NOT NULL DEFAULT '[]', scanned TEXT NOT NULL DEFAULT '[]', qoj_user TEXT, synced_at TEXT NOT NULL)";
const headers={'cache-control':'private, no-store','x-content-type-options':'nosniff','x-frame-options':'DENY','referrer-policy':'no-referrer','content-security-policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"};
const json=(obj,status=200)=>new Response(JSON.stringify(obj),{status,headers:{...headers,'content-type':'application/json; charset=utf-8'}});
const err=(message,status)=>json({error:message},status);
const safeArray=a=>Array.isArray(a)?[...new Set(a.filter(k=>typeof k==='string'&&valid.has(k)))]:[];
async function getProgress(db,account){
 const row=await db.prepare('SELECT accepted, scanned, qoj_user, synced_at FROM progress WHERE account = ?').bind(account).first();
 return row?{accepted:JSON.parse(row.accepted),scanned:JSON.parse(row.scanned),qojUser:row.qoj_user,syncedAt:row.synced_at}:{accepted:[],scanned:[],qojUser:null,syncedAt:null};
}
export default {async fetch(request,env,ctx){
 // Do not trust a header provided by a visitor. Only the platform's Access context is accepted.
 if(!ctx?.access)return new Response('Cloudflare Access required',{status:403,headers});
 let identity;
 try{identity=await ctx.access.getIdentity()}catch{return new Response('Cloudflare Access required',{status:403,headers})}
 const account=typeof identity?.email==='string'?identity.email.trim().toLowerCase():'';
 if(!account||account!==env.OWNER_EMAIL?.trim().toLowerCase())return new Response('Cloudflare Access identity required',{status:403,headers});
 const url=new URL(request.url);
 const path=url.pathname;
 if(path==='/api/progress'){
  if(!env.DB)return err('D1 データベースが未接続です。',503);
  try{
   await env.DB.prepare(schema).run();
   if(request.method==='GET')return json(await getProgress(env.DB,account));
   if(request.method!=='POST')return err('Method not allowed',405);
   // Same-origin write only: block cross-site form posts and forged browser requests.
   if(request.headers.get('origin')!==url.origin || !request.headers.get('content-type')?.toLowerCase().startsWith('application/json'))return err('Invalid request origin',403);
   const body=await request.text();
   if(body.length>450000)return err('同期データが大きすぎます。',413);
   let data;try{data=JSON.parse(body)}catch{return err('同期データの形式が違います。',400)}
   if(data?.format!=='icpc-qoj-sync-v2'||!Array.isArray(data.accepted)||!Array.isArray(data.scanned))return err('QOJ同期用データを取り込んでください。',400);
   const scanned=safeArray(data.scanned), accepted=safeArray(data.accepted), scannedSet=new Set(scanned);
   if(!scanned.length||accepted.some(k=>!scannedSet.has(k)))return err('取得結果を確認できません。QOJログイン後に再実行してください。',400);
   const qojUser=typeof data.qojUser==='string'?data.qojUser.trim().slice(0,100):'';
   if(!qojUser)return err('QOJユーザー名が取得できません。',400);
   const prior=await getProgress(env.DB,account);
   if(prior.qojUser&&prior.qojUser!==qojUser)return err('別のQOJアカウントです。現在の連携：'+prior.qojUser,409);
   // AC is monotonic during regular practice. Only add positive marks; never clear an AC on an incomplete scan.
   const now=new Date().toISOString();
   // Merge inside the SQL statement so two devices cannot overwrite each other's new ACs.
   await env.DB.prepare(`INSERT INTO progress (account,accepted,scanned,qoj_user,synced_at) VALUES (?,?,?,?,?)
   ON CONFLICT(account) DO UPDATE SET
    accepted=(SELECT json_group_array(value) FROM (SELECT value FROM json_each(progress.accepted) UNION SELECT value FROM json_each(excluded.accepted))),
    scanned=(SELECT json_group_array(value) FROM (SELECT value FROM json_each(progress.scanned) UNION SELECT value FROM json_each(excluded.scanned))),
    qoj_user=excluded.qoj_user, synced_at=excluded.synced_at
   WHERE progress.qoj_user IS NULL OR progress.qoj_user=excluded.qoj_user`).bind(account,JSON.stringify(accepted),JSON.stringify(scanned),qojUser,now).run();
   const updated=await getProgress(env.DB,account);
   if(updated.qojUser!==qojUser)return err('別のQOJアカウントです。',409);
   return json({...updated,added:updated.accepted.filter(k=>!prior.accepted.includes(k)).length});
  }catch(e){console.error('Progress storage error:',e?.name);return err('データベースの読み書きに失敗しました。',503)}
 }
 if(request.method!=='GET'&&request.method!=='HEAD')return new Response('Method not allowed',{status:405,headers});
 const asset=assets[path];
 if(!asset)return new Response('Not found',{status:404,headers});
 return new Response(request.method==='HEAD'?null:asset.body,{headers:{...headers,'content-type':asset.type}});
}};
