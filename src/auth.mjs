const owner = 118099269;
const session = '__Host-icpc';
const flow = '__Host-oauth';
const week = 7 * 86400;
const bytes = s => new TextEncoder().encode(s);
const encode = b => btoa(String.fromCharCode(...new Uint8Array(b))).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
const random = () => encode(crypto.getRandomValues(new Uint8Array(32)));
const cookie = (name,value,seconds) => `${name}=${value}; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=${seconds}`;
function redirect(location,...cookies) {
 const headers = new Headers({location,'cache-control':'no-store','referrer-policy':'no-referrer'});
 for(const c of cookies) headers.append('Set-Cookie',c);
 return new Response(null,{status:302,headers});
}
const denied = (status=403) => new Response('ログインできませんでした。トップページから再試行してください。',{
 status,headers:{'cache-control':'no-store','content-type':'text/plain;charset=utf-8','referrer-policy':'no-referrer'}
});
export async function authenticate(request,env) {
 const url = new URL(request.url);
 const {origin,pathname,searchParams} = url;
 if(!env.GH_CLIENT_ID || !env.GH_CLIENT_SECRET || !env.SESSION_KEY) return denied(503);
 const callback = origin+'/auth/callback';
 const cookies = (request.headers.get('cookie')||'').split(/;\s*/);
 const read = name => cookies.find(c=>c.startsWith(name+'='))?.slice(name.length+1)||'';
 const key = await crypto.subtle.importKey('raw',bytes(env.SESSION_KEY),{name:'HMAC',hash:'SHA-256'},false,['sign','verify']);
 async function issue(name,payload,ttl) {
  const value = payload+'.'+(Date.now()+ttl*1000);
  const mac = await crypto.subtle.sign('HMAC',key,bytes(name+':'+value));
  return cookie(name,value+'.'+encode(mac),ttl);
 }
 async function verify(name) {
  const raw = read(name);
  const parts = raw.split('.');
  const mac = parts.pop();
  if(!/^[\w-]{43}$/.test(mac)||!(Number(parts.at(-1))>Date.now()))return '';
  const sig = Uint8Array.from(atob(mac.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0));
  if(!await crypto.subtle.verify('HMAC',key,sig,bytes(name+':'+parts.join('.'))))return '';
  return parts.slice(0,-1).join('.');
 }
 if(pathname==='/auth/logout'){
  if(request.method!=='POST'||request.headers.get('origin')!==origin)return denied();
  return redirect('/auth/signed-out',cookie(session,'',0),cookie(flow,'',0));
 }
 if(pathname==='/auth/signed-out')return new Response('<a href="/">Sign in with GitHub</a>',{headers:{'content-type':'text/html','cache-control':'no-store'}});
 if(pathname==='/auth/callback'){
  const [state,verifier] = (await verify(flow)).split('.');
  const code = searchParams.get('code');
  if(!code||!verifier||state!==searchParams.get('state'))return denied();
  try {
   const exchange = await fetch('https://github.com/login/oauth/access_token',{
    method:'POST',redirect:'error',headers:{Accept:'application/json'},
    body:new URLSearchParams({client_id:env.GH_CLIENT_ID,client_secret:env.GH_CLIENT_SECRET,code,redirect_uri:callback,code_verifier:verifier})
   });
   if(!exchange.ok)return denied(502);
   const {access_token} = await exchange.json();
   if(!access_token)return denied();
   const user = await fetch('https://api.github.com/user',{redirect:'error',headers:{
    Authorization:'Bearer '+access_token,'User-Agent':'icpc-practice-index',Accept:'application/vnd.github+json'
   }});
   if(!user.ok|| (await user.json()).id!==owner)return denied();
   return redirect('/',await issue(session,String(owner),week),cookie(flow,'',0));
  } catch {return denied(502)}
 }
 if(await verify(session)===String(owner))return 'github:'+owner;
 if(request.method!=='GET'||pathname!=='/')return denied();
 const state=random(), verifier=random();
 const params = new URLSearchParams({client_id:env.GH_CLIENT_ID,redirect_uri:callback,state,
  code_challenge:encode(await crypto.subtle.digest('SHA-256',bytes(verifier))),code_challenge_method:'S256'});
 return redirect('https://github.com/login/oauth/authorize?'+params,await issue(flow,state+'.'+verifier,600));
}
