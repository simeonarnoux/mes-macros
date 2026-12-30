import {CLOUD as c} from './cloud-config.mjs';
import {createAuth,isLive} from './cloud-auth.mjs';
import {openIndexedStore,createSyncEngine} from './sync-engine.mjs';
import {normalizeState,changesBetween,fromView,cloudKey} from './cloud-model.mjs';
import {planRestore} from './cloud-restore.mjs';
export const live=isLive();
export {normalizeState};
export function createBridge({defaults,today,onStatus,onData,canApply,onLock}){
 const auth=createAuth();let engine,store,displayView={},ready=false,working=false,queuedRefresh=false,timer,interval,details={state:'locked',pending:0,conflicts:0};
 const report=(state,extra={})=>{details={...details,...extra,state};onStatus(details)};
 function startEngine(){if(!engine){store=openIndexedStore(c.ownerId);engine=createSyncEngine({ownerId:c.ownerId,store,transport:{verifyOwner:async()=> (await auth.user()).id,push:(device,id,changes)=>auth.rpc('mm_sync_push',{p_device_id:device,p_operation_id:id,p_changes:changes}),pull:(after,limit)=>auth.rpc('mm_sync_pull',{p_after:after,p_limit:limit})}})}}
 async function refresh(force=false){
   if(!engine)return;
   if(!force&&!canApply()){queuedRefresh=true;return}
   const view=await engine.view(),s=fromView(view,defaults,today());
   if(!force&&!canApply()){queuedRefresh=true;return}
   // onData verifies the resulting V4-compatible state before making it visible.
   onData(s);displayView=view;queuedRefresh=false;
 }
 async function counters(state){
   const s=await engine.snapshot();report(state,{pending:s.outbox.length,conflicts:s.conflicts.length});return s;
 }
 async function synchronize(){
   if(!ready||working)return;
   if(!navigator.onLine){await counters('offline');return}
   working=true;report('syncing');
   try{
     await engine.sync();await refresh();const s=await engine.snapshot();await counters(s.outbox.length?'pending':'synced');
   }catch(e){
     if(e?.status===401||e?.status===403){ready=false;report('locked');onLock('Session expirée ou accès refusé. Tes modifications locales restent conservées.');}
     else await counters(navigator.onLine?'error':'offline');
   }finally{working=false}
 }
 function schedule(delay=700){clearTimeout(timer);timer=setTimeout(synchronize,delay)}
 async function initialize(){
   try{
     await auth.callback();
     if(!auth.session()){report('locked');onLock('Connecte-toi avec ton compte Google.');return}
     if(navigator.onLine){
       try{await auth.user()}catch(e){if(e?.status===401||e?.status===403||!auth.trusted())throw e}
     }else if(!auth.trusted())throw Error('Connecte-toi à Internet pour ouvrir cet appareil.');
     startEngine();
     // Do not display a blank default journal before the first successful download.
     const cached=await engine.snapshot();
     let onlineLoaded=false;
     if(navigator.onLine){
       try{await engine.sync();onlineLoaded=true}catch(e){if(e.status===401||e.status===403||!auth.trusted()||cached.cursor===0)throw e}
     }else if(cached.cursor===0)throw Error('Première synchronisation nécessaire avant le mode hors connexion.');
     ready=true;await refresh(true);await counters(onlineLoaded?'synced':'offline');
     schedule(0);interval=setInterval(()=>{if(!document.hidden)schedule(0)},45000);
   }catch(e){ready=false;report('locked');onLock(e.message||'La connexion a échoué.')}
 }
 async function commit(before,after){
   if(!ready||!engine)throw Error('Connecte-toi avant de modifier.');
   const normalized=normalizeState(after),changes=changesBetween(before,normalized,displayView);
   if(changes.length>50)throw Error('Modification trop volumineuse. Utilise la migration guidée.');
   if(changes.length){
     await engine.stage(changes);
     const view=await engine.view();
     for(const change of changes){const k=cloudKey(change.entity,change.key);displayView[k]=view[k]}
   }
   await counters(navigator.onLine?'pending':'offline');schedule();
   return normalized;
 }
 async function prepareRestore(target){
   if(!ready||working||!navigator.onLine)throw Error('Connecte-toi et attends la fin de la synchronisation.');
   working=true;clearTimeout(timer);report('syncing');
   try{
     const s0=await engine.snapshot();
     if(s0.outbox.length||s0.conflicts.length)throw Error('Synchronise tes changements et résous les conflits avant de restaurer.');
     await engine.sync();
     const s=await engine.snapshot();
     if(s.outbox.length||s.conflicts.length)throw Error('Modifications en attente.');
     const current=fromView(s.records,defaults,today());
     const plan=planRestore(current,target,s.records,s.cursor,defaults,today());
     await counters('synced');return plan;
   }catch(e){await counters('error');throw e}
   finally{working=false}
 }
 async function applyRestore(plan){
   if(!ready||working||!navigator.onLine)throw Error('Connecte-toi et réessaie.');
   if(!plan.changes)return;
   working=true;clearTimeout(timer);report('syncing');
   try{
     const s=await engine.snapshot();
     if(s.outbox.length||s.conflicts.length||s.cursor!==plan.cursor)throw Error('Le journal a changé. Recommence la préparation.');
     await auth.user();
     const result=await auth.rpc('mm_sync_restore',{p_device_id:s.deviceId,p_expected_cursor:plan.cursor,p_batches:plan.batches});
     if(result?.status!=='applied'||result.changes!==plan.changes)throw Error('Réponse de restauration inconnue. Synchronise avant de réessayer.');
     await engine.sync();await refresh(true);await counters('synced');
   }catch(e){await counters('error');throw e}
   finally{working=false}
 }
 async function flushView(){if(ready&&queuedRefresh&&!working&&canApply())await refresh()}
 async function signout(){
   if(!engine)return auth.clear();
   const s=await engine.snapshot();
   if(s.outbox.length||s.conflicts.length)throw Error('Synchronise ou exporte les modifications en attente avant de te déconnecter.');
   if(!navigator.onLine)throw Error('Connecte-toi à Internet pour te déconnecter en sécurité.');
   if(working)throw Error('Attends la fin de la synchronisation.');
   await auth.logout();ready=false;clearInterval(interval);clearTimeout(timer);onLock('Tu es déconnecté.');report('locked');try{await store.destroy()}catch(e){onLock('Déconnecté. Ferme les autres fenêtres pour supprimer la copie locale.');throw e}
 }
 async function trust(){await auth.user();auth.trust();return true}
 const onOnline=()=>schedule(0),onOffline=()=>{if(ready)counters('offline').catch(()=>report('error'))};
 window.addEventListener('online',onOnline);window.addEventListener('offline',onOffline);
 window.addEventListener('storage',e=>{if(ready&&e.key==='mesMacrosV5:cloud:session'&&!e.newValue){ready=false;clearInterval(interval);clearTimeout(timer);engine?.close().catch(()=>{});report('locked');onLock('Session fermée dans une autre fenêtre.')}});
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)schedule(0)});
 return {initialize,commit,synchronize,flushView,prepareRestore,applyRestore,login:auth.login,signout,trust,isTrusted:auth.trusted,
   getDetails:()=>({...details}),snapshot:()=>engine?.snapshot(),
   discardConflict:async(id,discardDependent)=>{await engine.discardConflict(id,{discardDependent});await refresh(true);await counters('pending');schedule(0)}};
}
