// Minimal first-party Auth REST adapter: PKCE, verified user, rotating refresh token.
// No service-role key, no client secret and no OAuth access tokens in URLs.
import {CLOUD as c} from './cloud-config.mjs';
const prefix='mesMacrosV5:cloud:', sessionKey=prefix+'session', verifierKey=prefix+'pkce', trustKey=prefix+'trusted';
const b64=b=>btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const read=k=>{try{return JSON.parse(localStorage.getItem(k))}catch{return null}};
function write(k,v){localStorage.setItem(k,JSON.stringify(v))}
function clean(){localStorage.removeItem(sessionKey);localStorage.removeItem(verifierKey);localStorage.removeItem(trustKey)}
export const isLive=()=>location.origin===new URL(c.liveUrl).origin&&[new URL(c.liveUrl).pathname,new URL('index.html',c.liveUrl).pathname].includes(location.pathname);
export function createAuth(){
 let refreshWork=null;
 const session=()=>read(sessionKey);
 async function request(path,{method='GET',body,bearer,signal}={}){
   const h={apikey:c.publishableKey,'Content-Type':'application/json'};
   if(bearer)h.Authorization='Bearer '+bearer;
   const response=await fetch(c.url+path,{method,headers:h,body:body===undefined?undefined:JSON.stringify(body),cache:'no-store',signal:signal??(typeof AbortSignal.timeout==='function'?AbortSignal.timeout(18000):undefined)});
   const raw=await response.text();let data;try{data=raw?JSON.parse(raw):null}catch{throw Error('Réponse Cloud invalide.')}
   if(!response.ok){const err=Error(response.status===401?'Ta session a expiré. Reconnecte-toi.':response.status===403?'Accès non autorisé.':'Le Cloud a refusé la demande.');err.status=response.status;if(path.endsWith('/mm_sync_restore')&&data?.code==='40001')err.message='Le Cloud a changé. Recommence la préparation de la restauration.';throw err}return data;
 }
 function accept(data){
   if(!data?.access_token||!data?.refresh_token)throw Error('Session non valide.');
   const s={access_token:data.access_token,refresh_token:data.refresh_token,expires_at:data.expires_at??Math.floor(Date.now()/1000)+(data.expires_in??3600)};
   write(sessionKey,s);return s;
 }
 async function login(trust){
   if(!isLive())throw Error('La connexion Google est réservée à l’adresse finale.');
   const verifier=b64(crypto.getRandomValues(new Uint8Array(48)));
   const challenge=b64(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier)));
   write(verifierKey,{verifier,created:Date.now(),trust:!!trust});
   const q=new URLSearchParams({provider:'google',redirect_to:c.liveUrl,code_challenge:challenge,code_challenge_method:'s256',prompt:'select_account'});
   location.assign(c.url+'/auth/v1/authorize?'+q);
 }
 async function callback(){
   if(!isLive())return false;
   const url=new URL(location.href),code=url.searchParams.get('code'),err=url.searchParams.has('error')||url.hash.includes('error=');
   if(!code&&!err)return false;
   url.searchParams.delete('code');for(const k of ['error','error_code','error_description'])url.searchParams.delete(k);url.hash='';
   history.replaceState(null,'',url.pathname+url.search);
   const p=read(verifierKey);localStorage.removeItem(verifierKey);
   if(err||!code||!p?.verifier||Date.now()-p.created>15*60000)throw Error('Connexion interrompue. Relance Google dans le même navigateur.');
   accept(await request('/auth/v1/token?grant_type=pkce',{method:'POST',body:{auth_code:code,code_verifier:p.verifier}}));
   const u=await user();if(p.trust)write(trustKey,{id:u.id});else localStorage.removeItem(trustKey);
   return true;
 }
 async function refresh(){
   if(refreshWork)return refreshWork;
   const run=async()=>{
     const s=session();if(!s)throw Error('Connecte-toi avec Google.');
     if(s.expires_at>Date.now()/1000+60)return s;
     return accept(await request('/auth/v1/token?grant_type=refresh_token',{method:'POST',body:{refresh_token:s.refresh_token}}));
   };
   refreshWork=(navigator.locks?navigator.locks.request(prefix+'refresh',run):run()).finally(()=>refreshWork=null);
   return refreshWork;
 }
 async function user(){
   const s=await refresh(),u=await request('/auth/v1/user',{bearer:s.access_token});
   if(u?.id!==c.ownerId||u?.app_metadata?.provider!=='google'){clean();throw Error('Ce compte Google n’est pas autorisé.')}
   return u;
 }
 async function rpc(name,args){
   const s=await refresh();return request('/rest/v1/rpc/'+name,{method:'POST',body:args,bearer:s.access_token});
 }
 async function logout(){
   const s=session();if(s)await request('/auth/v1/logout?scope=local',{method:'POST',bearer:s.access_token,body:{}});
   clean();
 }
 return {login,callback,user,rpc,logout,session,clear:clean,trusted:()=>read(trustKey)?.id===c.ownerId&&!!session(),trust:()=>write(trustKey,{id:c.ownerId})};
}
