// Standalone V5 sync core. No V4 access, no secrets, no network until sync().
const TABLES = new Set(['profiles','goals','journal_entries','foods','recipes','roles','role_events','user_preferences']);
const keyOf = (entity,key) => JSON.stringify([entity,key]);
const initial = () => ({deviceId:crypto.randomUUID(),cursor:0,records:{},outbox:[],conflicts:[]});
const clone = x => structuredClone(x);
const safeInt = n => Number.isSafeInteger(n) && n>=0;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function openIndexedStore(ownerId) {
  if (!uuid.test(ownerId)) throw Error('Invalid owner ID');
  const dbName = 'MesMacrosV5-sync-'+ownerId;
  const opened = new Promise((resolve,reject) => {
    const req=indexedDB.open(dbName,1);
    req.onupgradeneeded=()=>req.result.createObjectStore('state');
    req.onsuccess=()=>{req.result.onversionchange=()=>req.result.close();resolve(req.result)};
    req.onerror=()=>reject(req.error);
    req.onblocked=()=>reject(Error('IndexedDB upgrade blocked'));
  });
  // State, the offline queue and cursor are atomically persisted together.
  async function update(fn) {
    const db=await opened;
    return new Promise((resolve,reject)=>{
      const tx=db.transaction('state','readwrite');
      const s=tx.objectStore('state');const req=s.get('main');let result,err;
      req.onsuccess=()=>{try{const current=req.result??initial();result=fn(current);s.put(current,'main')}catch(e){err=e;tx.abort()}};
      tx.oncomplete=()=>resolve(clone(result));
      tx.onabort=()=>reject(err??tx.error??Error('IndexedDB transaction aborted'));
      tx.onerror=()=>{};
    });
  }
  return {update,close:async()=>{(await opened).close()},destroy:async()=>{(await opened).close();return new Promise((resolve,reject)=>{const r=indexedDB.deleteDatabase(dbName);r.onsuccess=()=>resolve();r.onerror=()=>reject(r.error);r.onblocked=()=>reject(Error('Ferme les autres fenêtres de Mes Macros.'))})}};
}
function overlay(state) {
  const view=clone(state.records);
  const blocked=blockedKeys(state);
  for(const item of state.outbox) {
    const keys=keysOf(item);if(keys.some(k=>blocked.has(k))){keys.forEach(k=>blocked.add(k));continue}
    for(const c of item.changes) {
    const k=keyOf(c.entity,c.key);
    view[k]={entity:c.entity,record_key:c.key,payload:c.action==='delete'?{}:clone(c.payload),revision:c.base_revision+1,deleted_at:c.action==='delete'?'pending':null,pending:true};
  }
  }
  return view;
}
function keysOf(op){return op.changes.map(c=>keyOf(c.entity,c.key))}
function blockedKeys(state) {return new Set(state.conflicts.flatMap(x=>keysOf(x.operation)))}
export function createSyncEngine({ownerId,store,transport}) {
  if(!uuid.test(ownerId))throw Error('Invalid owner ID');
  let active=null;
  const snapshot=()=>store.update(s=>s);
  async function stage(changes) {
    if(!Array.isArray(changes)||changes.length<1||changes.length>50)throw Error('Invalid batch');
    return store.update(s=>{
      const view=overlay(s), seen=new Set(), blocked=blockedKeys(s);
      // A pending operation may link several records; a blocked record blocks all its dependent keys.
      for(const pending of s.outbox) if(keysOf(pending).some(k=>blocked.has(k))) keysOf(pending).forEach(k=>blocked.add(k));
      const normalized=changes.map(input=>{
        const {entity,key,action='put',payload}=input;
        if(!TABLES.has(entity)||typeof key!=='string'||!key.length||key.length>300||!['put','delete','restore'].includes(action))throw Error('Invalid change');
        const k=keyOf(entity,key);if(seen.has(k)||blocked.has(k))throw Error('Resolve conflict or duplicate record first');seen.add(k);
        const prior=view[k];const base=prior?.revision??0;
        if(input.expected_revision!==undefined&&input.expected_revision!==base)throw Error('Une donnée a changé sur un autre appareil. Actualise avant de modifier.');
        if(!safeInt(base)||(!prior&&action!=='put')||(prior?.deleted_at&&action!=='restore')||(action==='restore'&&!prior?.deleted_at))throw Error('Invalid local revision or state');
        if(action!=='delete'&&(!payload||typeof payload!=='object'||Array.isArray(payload)))throw Error('Invalid payload');
        if(entity==='role_events'&&(base!==0||action!=='put'||![-1,1].includes(payload?.delta)))throw Error('Role events are append-only');
        return {entity,key,action,base_revision:base,...(action==='delete'?{}:{payload:clone(payload)})};
      });
      if(new TextEncoder().encode(JSON.stringify(normalized)).length>500000)throw Error('Operation too large');
      const id=crypto.randomUUID();s.outbox.push({id,deviceId:s.deviceId,changes:normalized});return id;
    });
  }
  async function pullAll(){
    // Commit pages atomically. Monotonic revision/change marker prevents stale replies replacing newer ones.
    for(let i=0;i<10000;i++){
      const after=(await snapshot()).cursor;
      const page=await transport.pull(after,100);
      if(!Array.isArray(page?.records)||!safeInt(page.next_cursor)||page.next_cursor<after||typeof page.has_more!=='boolean'||(page.has_more&&page.next_cursor===after))throw Error('Invalid pull response');
      await store.update(s=>{
        for(const row of page.records){
          if(!TABLES.has(row.entity)||typeof row.record_key!=='string'||!safeInt(row.revision)||!safeInt(row.change_seq)||row.change_seq>page.next_cursor)throw Error('Invalid remote record');
          const k=keyOf(row.entity,row.record_key), prior=s.records[k];
          if(!prior||row.change_seq>=prior.change_seq)s.records[k]=clone(row);
        }
        s.cursor=Math.max(s.cursor,page.next_cursor);
      });
      if(!page.has_more)return;
    }
    throw Error('Pull page limit exceeded');
  }
  async function performSync(){
    if(await transport.verifyOwner()!==ownerId)throw Error('Owner session required');
    await pullAll();
    for(let i=0;i<10000;i++){
      const s=await snapshot(),blocked=blockedKeys(s);
      // Scan in order, preserving causal ordering for atomic batches.
      let op;
      for(const candidate of s.outbox){
        const keys=keysOf(candidate);
        if(keys.some(k=>blocked.has(k))){keys.forEach(k=>blocked.add(k));continue}
        op=candidate;break;
      }
      if(!op)break;
      const result=await transport.push(op.deviceId,op.id,op.changes);
      if(result?.status==='applied'){
        if(!Array.isArray(result.changes)||result.changes.length!==op.changes.length)throw Error('Invalid acknowledgement');
        await store.update(state=>{
          if(!state.outbox.some(x=>x.id===op.id))return;
          for(let j=0;j<op.changes.length;j++){
            const c=op.changes[j],ack=result.changes[j],k=keyOf(c.entity,c.key),prior=state.records[k];
            if(ack.entity!==c.entity||ack.key!==c.key||ack.revision!==c.base_revision+1||!safeInt(ack.change_seq)||typeof ack.deleted!=='boolean')throw Error('Invalid acknowledgement item');
            if(!prior||ack.change_seq>=prior.change_seq) state.records[k]={entity:c.entity,record_key:c.key,payload:ack.deleted?{}:clone(c.payload),revision:ack.revision,change_seq:ack.change_seq,deleted_at:ack.deleted?'acknowledged':null};
          }
          state.outbox=state.outbox.filter(x=>x.id!==op.id);
        });
      }else if(result?.status==='conflict'){
        await store.update(state=>{
          if(!state.outbox.some(x=>x.id===op.id))return;
          state.conflicts.push({operation:op,server:clone(result)});
          state.outbox=state.outbox.filter(x=>x.id!==op.id);
        });
      }else throw Error('Unknown synchronization response');
    }
    await pullAll();
    const s=await snapshot();
    return {cursor:s.cursor,pending:s.outbox.length,conflicts:s.conflicts.length};
  }
  function sync(){
    if(active)return active;
    const run=()=>performSync();
    active=(globalThis.navigator?.locks?navigator.locks.request('mes-macros-sync-'+ownerId,run):run()).finally(()=>{active=null});
    return active;
  }
  // Conflict resolution requires explicit confirmation. Dependent batches must be reviewed together.
  async function discardConflict(id,{discardDependent=false}={}){
    return store.update(s=>{
      const conflict=s.conflicts.find(x=>x.operation.id===id);if(!conflict)throw Error('Conflict not found');
      const affected=new Set(keysOf(conflict.operation));const dependent=new Set();
      for(const op of s.outbox)if(keysOf(op).some(k=>affected.has(k))){dependent.add(op.id);keysOf(op).forEach(k=>affected.add(k))}
      if(dependent.size&&!discardDependent)throw Error('Dependent operations require confirmation');
      s.conflicts=s.conflicts.filter(x=>x.operation.id!==id);s.outbox=s.outbox.filter(x=>!dependent.has(x.id));
      return dependent.size;
    });
  }
  return {stage,sync,snapshot,view:async()=>overlay(await snapshot()),discardConflict,close:()=>store.close()};
}
export function supabaseTransport(client){
  return {
    verifyOwner:async()=>{const {data,error}=await client.auth.getUser();if(error)throw error;return data.user?.id},
    push:async(deviceId,operationId,changes)=>{const {data,error}=await client.rpc('mm_sync_push',{p_device_id:deviceId,p_operation_id:operationId,p_changes:changes});if(error)throw error;return data},
    pull:async(after,limit)=>{const {data,error}=await client.rpc('mm_sync_pull',{p_after:after,p_limit:limit});if(error)throw error;return data}
  };
}
