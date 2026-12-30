import {changesBetween,cloudKey,fromView} from './cloud-model.mjs';
const roleKey=n=>n.trim().replace(/\s+/g,' ').toLocaleLowerCase('fr');
const enc=new TextEncoder();
const stable=x=>JSON.stringify(x===null||typeof x!=='object'?x:Array.isArray(x)?x.map(v=>JSON.parse(stable(v))):Object.fromEntries(Object.keys(x).sort().map(k=>[k,JSON.parse(stable(x[k]))])));
export function validateBackupIds(state){
 for(const rows of [Object.values(state.days).flat(),state.recipes]){
  const ids=new Set();
  for(const row of rows){if(typeof row._mmid!=='string'||!row._mmid||row._mmid.length>300||row._mmid.startsWith('mm-v5-test:')||ids.has(row._mmid)||!Number.isFinite(row._mmorder))throw Error('Identifiants V5 invalides. Utilise une sauvegarde V5 complète.');ids.add(row._mmid)}
 }
 if(new Set(state.custom.map(f=>f.id)).size!==state.custom.length)throw Error('Identifiants aliments dupliqués.');
}
export function planRestore(current,target,records,cursor,defaults,today){
 validateBackupIds(target);
 const a={...current,roles:{...current.roles,days:{}}},b={...target,roles:{...target.roles,days:{}}};
 const changes=changesBetween(a,b,records);
 const add=(entity,key,payload,action)=>{const r=records[cloudKey(entity,key)];changes.push({entity,key,action:action??(r?.deleted_at?'restore':'put'),expected_revision:r?.revision??0,...(payload?{payload}:{})});};
 const roleDates=new Set([...Object.keys(current.roles.days),...Object.keys(target.roles.days),...Object.values(records).filter(r=>r.entity==='roles'&&r.record_key.startsWith('day:')).map(r=>r.record_key.slice(4))]);
 for(const date of roleDates){
  const before=current.roles.days[date]??[],after=target.roles.days[date]??[],key='day:'+date,r=records[cloudKey('roles',key)];
  const cast=after.map(x=>x.name);
  if(after.length&&(!r||r.deleted_at||stable(r.payload.cast)!==stable(cast)))add('roles',key,{cast});
  else if(!after.length&&r&&!r.deleted_at)add('roles',key,null,'delete');
  const old=new Map(before.map(x=>[roleKey(x.name),x])),next=new Map(after.map(x=>[roleKey(x.name),x]));
  for(const k of new Set([...old.keys(),...next.keys()])){
   const delta=(next.get(k)?.n??0)-(old.get(k)?.n??0);
   if(Math.abs(delta)>25000-changes.length)throw Error('Restauration trop volumineuse. Demande une restauration guidée.');
   for(let i=0;i<Math.abs(delta);i++)add('role_events',crypto.randomUUID(),{date,role_key:k,role_name:next.get(k)?.name??old.get(k)?.name,delta:Math.sign(delta),cast:cast.length?cast:before.map(r=>r.name)});
  }
 }
 // Validate full projected state before asking for authorization.
 const simulation=structuredClone(records);let seq=cursor;
 for(const c of changes)simulation[cloudKey(c.entity,c.key)]={entity:c.entity,record_key:c.key,payload:c.payload??{},deleted_at:c.action==='delete'?'restore':null,revision:c.expected_revision+1,change_seq:++seq};
 const projected=fromView(simulation,defaults,today);
 // Sets/lists of catalog records may have a different index while preserving their contents.
 const compare=s=>({...s,custom:[...s.custom].sort((a,b)=>a.id.localeCompare(b.id)),removed:[...s.removed].sort(),savedFoods:[...s.savedFoods].sort()});
 if(stable(compare(projected))!==stable(compare(target)))throw Error('La restauration ne reconstituerait pas exactement les données. Aucun changement effectué.');
 const batches=[];let batch=[],size=0;
 for(const {expected_revision,...r} of changes){const x={...r,base_revision:expected_revision},n=enc.encode(JSON.stringify(x)).length+1;if(n>450000)throw Error('Enregistrement trop volumineux.');if(batch.length>=50||size+n>450000){batches.push({operation_id:crypto.randomUUID(),changes:batch});size=0;batch=[]}batch.push(x);size+=n}
 if(batch.length)batches.push({operation_id:crypto.randomUUID(),changes:batch});
 if(changes.length>25000||enc.encode(JSON.stringify(batches)).length>1500000)throw Error('Sauvegarde trop volumineuse. Demande une restauration guidée.');
 return {cursor,batches,changes:changes.length,puts:changes.filter(x=>x.action!=='delete').length,deletes:changes.filter(x=>x.action==='delete').length};
}
