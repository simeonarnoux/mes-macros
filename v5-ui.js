'use strict';
// V5 presentation + boot, loaded after the V4 feature modules.
let cloudDetails={state:'locked',pending:0,conflicts:0};
const cloudLabels={locked:'Connexion requise',offline:'Hors connexion',error:'Cloud indisponible',pending:'À synchroniser',syncing:'Synchronisation…',synced:'Synchronisé',preview:'Aperçu local'};
function updateCloudBadge(){
 const el=$('#cloudIndicator');if(!el)return;
 const d=cloudDetails, status=d.conflicts?'conflict':d.state;
 el.dataset.state=status;
 const labels=status==='conflict'?'Conflit à résoudre':cloudLabels[d.state]||'Connexion requise';
 el.innerHTML='<span class="cloudDot"></span><span>'+esc(labels)+'</span>'+(d.pending?'<span class="cloudCount">'+d.pending+'</span>':'');
 el.disabled=!liveCloud||!appReady||d.state==='syncing';
 el.title=d.pending+' modification(s) en attente ; '+d.conflicts+' conflit(s)';
}
function cloudSettings(){
 const d=cloudDetails;
 if(!liveCloud)return '<section class="box cloudSettings"><div class="row">'+badge('shield')+'<div class="grow"><h2>Mes Macros Cloud</h2><p>Aperçu local séparé · aucun transfert.</p></div><span class="cloudTag">V5</span></div><p>La connexion Google et les données Cloud ne sont actives que sur l’adresse finale, après publication et autorisation.</p></section>';
 return '<section class="box cloudSettings"><div class="row">'+badge('shield')+'<div class="grow"><h2>Mes Macros Cloud</h2><p>Espace personnel Google</p></div><span class="cloudTag">V5</span></div><div class="cloudStatusDetail"><span id="cloudDetailState">'+esc(cloudLabels[d.state]||'Connexion requise')+'</span><span id="cloudDetailPending">'+d.pending+' en attente · '+d.conflicts+' conflit(s)</span></div><button type="button" class="secondary full" data-cloud="sync">Synchroniser maintenant</button><button type="button" class="plain full" data-cloud="conflicts">Voir les modifications en conflit</button><button type="button" class="plain full" data-cloud="exportConflicts">Exporter les opérations en attente</button><button type="button" class="plain full" data-cloud="trust">Autoriser l’usage hors connexion sur cet appareil</button><button type="button" class="plain bad full" data-cloud="logout">Se déconnecter</button></section>';
}
function desktopSummary(totals){
 return '<section class="desktopSummary" aria-label="Bilan nutritionnel">'+keys.map((k,i)=>{
  const goal=data.goals[k],value=totals[k],pct=Math.max(0,Math.min(1,value/goal)),unit=i?'g':'kcal';
  return '<article class="desktopMetric" style="--tone:'+colors[i]+'"><div class="metricTop">'+icon(symbols[i],20)+'<span>'+labels[i]+'</span></div><div class="metricBody"><svg viewBox="0 0 56 56" aria-hidden="true"><circle cx="28" cy="28" r="23" fill="none" stroke="#ffffff13" stroke-width="4"/><circle cx="28" cy="28" r="23" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-dasharray="'+(144.51*pct)+' 144.51" transform="rotate(-90 28 28)"/></svg><div><strong>'+fmt(value,i?1:0)+'</strong><span> / '+fmt(goal,0)+' '+unit+'</span></div></div><div class="metricFoot">'+Math.round(value/goal*100)+' % · '+(value>=goal?'Objectif atteint':fmt(goal-value,i?1:0)+' '+unit+' restants')+'</div></article>'
 }).join('')+'</section>';
}
function desktopWeek(){
 const dates=Array.from({length:7},(_,i)=>shift(today(),i-6)), values=dates.map(d=>sum(lines(d)).calories);
 const max=Math.max(1,...values,data.goals.calories);
 return '<aside class="desktopWeek box"><div class="row between"><h2>Cette semaine</h2>'+button('history','Stats '+icon('right',16),'plain')+'</div><div class="weekBars">'+dates.map((d,i)=>'<button data-go="selectDay" data-v="'+d+'" type="button" class="weekBar '+(d===day?'chosen':'')+'" aria-label="'+esc(dateFormat(d,{weekday:'long',day:'numeric',month:'long'})+', '+fmt(values[i],0)+' kcal')+'"><span class="barSpace"><i style="height:'+Math.max(3,values[i]/max*100)+'%"></i></span><b>'+esc(dateFormat(d,{weekday:'short'}).slice(0,3))+'</b><small>'+fmt(values[i],0)+'</small></button>').join('')+'</div><p class="sub">Journal des sept derniers jours</p></aside>';
}
function cloudStatus(d){
 cloudDetails=d;updateCloudBadge();
 const a=$('#cloudDetailState'),b=$('#cloudDetailPending');
 if(a)a.textContent=cloudLabels[d.state]||'Connexion requise';
 if(b)b.textContent=d.pending+' en attente · '+d.conflicts+' conflit(s)';
}
function lockApp(message){
 appReady=false;readOnly=true;document.body.classList.remove('v5-ready');$('#gate').hidden=false;
 $('#gateMessage').textContent=message;$('#gateLogin').hidden=false;$('#gateTrust').hidden=false;
 if(sheet.open)closeSheet();root.replaceChildren();data=clone(DEFAULT);clearNotice();
}
function unlockApp(){
 appReady=true;readOnly=false;$('#gate').hidden=true;document.body.classList.add('v5-ready');render();
}
async function startV5(){
 try{
  mmModel=await import('./cloud-bridge.mjs');liveCloud=mmModel.live;
  if(!liveCloud){loadData();data=mmModel.normalizeState(data);appReady=true;$('#gate').hidden=true;document.body.classList.add('v5-ready');cloudStatus({state:'preview',pending:0,conflicts:0});render();openGoalPreview();return}
  mmCloud=mmModel.createBridge({defaults:DEFAULT,today,
    onStatus:cloudStatus,onData:s=>{if(!validBackup({app:'MesMacros',version:4,data:s})){throw Error('Données Cloud inattendues. Aucune modification effectuée.')}if(!appReady||JSON.stringify(data)!==JSON.stringify(s)){data=s;unlockApp()}},
    canApply:()=>!saving&&!sheet.open&&!(document.activeElement?.matches('input,textarea,select')),onLock:lockApp
  });
  await mmCloud.initialize();
 }catch(e){lockApp('Impossible de charger la V5. '+(e.message||'Réessaie.'))}
}
async function showCloudConflicts(){
 const s=await mmCloud.snapshot();
 const list=s?.conflicts??[];
 const names={journal_entries:'Journal',recipes:'Recettes',foods:'Aliments',goals:'Objectifs',roles:'Rôles',role_events:'Compteur',user_preferences:'Préférences',profiles:'Profil'};
 show('cloudConflicts','Modifications en conflit',list.length?'<p>La version locale est conservée séparément. Télécharge les modifications avant d’abandonner une opération.</p>'+list.map(x=>'<article class="box"><h3>'+esc(names[x.server.entity]||'Modification')+'</h3><p>'+esc(x.server.reason==='negative_role_count'?'Le compteur ne peut pas devenir négatif.':'Ce contenu a changé sur un autre appareil.')+'</p><details><summary>Voir ma modification locale</summary><pre class="conflictJson">'+esc(JSON.stringify(x.operation.changes,null,2))+'</pre></details><button type="button" class="plain bad full" data-cloud="discard" data-id="'+esc(x.operation.id)+'">Conserver la version Cloud</button></article>').join('')+'<button type="button" class="secondary full" data-cloud="exportConflicts">Exporter les modifications en attente</button>':'<p>Aucun conflit à résoudre.</p>','','','Cloud');
}
function downloadConflict(s){
 const obj={app:'MesMacros',version:'v5-pending',outbox:s.outbox,conflicts:s.conflicts};
 const a=document.createElement('a'),u=URL.createObjectURL(new Blob([JSON.stringify(obj,null,2)],{type:'application/json'}));a.href=u;a.download='MesMacros-modifications-en-attente.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),30000);
}
document.addEventListener('click',async e=>{
 const b=e.target.closest('[data-cloud]');if(!b||!mmCloud||b.disabled)return;
 try{
  switch(b.dataset.cloud){
   case 'login':b.disabled=true;await mmCloud.login($('#trustDevice').checked);break;
   case 'sync':await mmCloud.synchronize();break;
   case 'logout':if(confirm('Se déconnecter et effacer la copie Cloud locale de cet appareil ?'))await mmCloud.signout();break;
   case 'trust':if(confirm('Autoriser l’accès hors réseau sur cet appareil personnel ? La copie locale n’est pas chiffrée par Mes Macros.')){await mmCloud.trust();notice('Appareil autorisé hors connexion')}break;
   case 'conflicts':await showCloudConflicts();break;
   case 'exportConflicts':downloadConflict(await mmCloud.snapshot());break;
   case 'discard':if(confirm('Abandonner cette modification locale et les opérations qui en dépendent ? Exporte-les avant si tu souhaites les conserver.')){await mmCloud.discardConflict(b.dataset.id,true);closeSheet();render();notice('Version Cloud conservée')}break;
  }
 }catch(err){b.disabled=false;const msg=err.message||'Action impossible.';if(!appReady)$('#gateMessage').textContent=msg;else notice(msg)}
});
document.addEventListener('focusout',()=>{setTimeout(()=>mmCloud?.flushView().catch(()=>{}),150)});
