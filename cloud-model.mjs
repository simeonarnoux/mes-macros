const copy=structuredClone, same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export const cloudKey=(e,k)=>JSON.stringify([e,k]);
const roleKey=n=>n.trim().replace(/\s+/g,' ').toLocaleLowerCase('fr');
const has=(x,k)=>Object.hasOwn(x,k);
function ordered(list,used=new Set()) {
 return list.map((item,i)=>{
   let id=item._mmid; if(typeof id!=='string'||used.has(id))id=crypto.randomUUID();used.add(id);
   let pos=item._mmorder;
   if(!Number.isFinite(pos)){
     let prev=i?list[i-1]._mmorder:undefined, next=list.slice(i+1).find(x=>Number.isFinite(x._mmorder))?._mmorder;
     if(!Number.isFinite(prev))prev=undefined;
     pos=prev!==undefined&&Number.isFinite(next)&&next>prev?(prev+next)/2:prev!==undefined?prev+1:Number.isFinite(next)?next-1:i;
   }
   const result={...item,_mmid:id,_mmorder:pos};list[i]=result;return result;
 });
}
export function normalizeState(state){
 const s=copy(state);
 const journalIds=new Set();for(const d of Object.keys(s.days))s.days[d]=ordered(s.days[d],journalIds);
 s.recipes=ordered(s.recipes);return s;
}
function flat(s) {
 const m=new Map(),add=(e,k,p)=>m.set(cloudKey(e,k),{entity:e,key:k,payload:p});
 for(const [d,rows] of Object.entries(s.days))for(const r of rows)add('journal_entries',r._mmid,{day:d,record:r});
 for(const r of s.recipes)add('recipes',r._mmid,{recipe:r});
 for(const f of s.custom)add('foods','custom:'+f.id,{food:f});
 for(const [k,f] of Object.entries(s.edits))add('foods','edit:'+k,{food:f});
 for(const [k,v] of Object.entries(s.goals))add('goals',k,{value:v});
 for(const k of ['motion','suggestions','wins','stars'])add('user_preferences',k,{value:s[k]});
 add('user_preferences','journal:empty-days',{value:Object.keys(s.days).filter(d=>s.days[d].length===0)});
 for(const [k,v] of Object.entries(s.units))add('user_preferences','unit:'+k,{value:v});
 for(const k of s.removed)add('user_preferences','removed:'+k,{value:true});
 for(const k of s.savedFoods)add('user_preferences','saved:'+k,{value:true});
 add('roles','cast',{names:s.roles.names});
 return m;
}
export function changesBetween(before,after,view){
 const a=flat(before),b=flat(after), out=[];
 for(const k of new Set([...a.keys(),...b.keys()])){
   const old=a.get(k),next=b.get(k),remote=view[k];if(same(old?.payload,next?.payload))continue;
   if(next){out.push({...next,action:remote?.deleted_at?'restore':'put',expected_revision:remote?.revision??0})}
   else if(remote&&!remote.deleted_at)out.push({entity:old.entity,key:old.key,action:'delete',expected_revision:remote.revision});
 }
 const dates=new Set([...Object.keys(before.roles.days),...Object.keys(after.roles.days)]);
 for(const d of dates){
   const old=before.roles.days[d]??[], current=after.roles.days[d]??[];
   const a=new Map(old.map(r=>[roleKey(r.name),r])),b=new Map(current.map(r=>[roleKey(r.name),r]));
   for(const k of new Set([...a.keys(),...b.keys()])){
     const prev=a.get(k)?.n??0,now=b.get(k)?.n??0,delta=now-prev;
     if(Math.abs(delta)>50)throw Error('Import des rôles volumineux : migration dédiée nécessaire.');
     for(let i=0;i<Math.abs(delta);i++)out.push({entity:'role_events',key:crypto.randomUUID(),action:'put',expected_revision:0,payload:{date:d,role_key:k,role_name:b.get(k)?.name??a.get(k)?.name,delta:Math.sign(delta),cast:current.length?current.map(r=>r.name):old.map(r=>r.name)}});
   }
 }
 return out;
}
export function fromView(view,defaults,currentDay){
 const s=copy(defaults),events=[],explicitDays=new Map(),eventCasts=new Map();
 const sort=(a,b)=>(a._mmorder??0)-(b._mmorder??0)||String(a._mmid).localeCompare(String(b._mmid));
 for(const r of Object.values(view)){
   if(r.deleted_at)continue;
   const p=r.payload,k=r.record_key;
   if(!p||typeof p!=='object')continue;
   switch(r.entity){
   case 'journal_entries':if(typeof p.day==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(p.day)&&p.record){(s.days[p.day]??=[]).push({...p.record,_mmid:k})}break;
   case 'recipes':if(p.recipe)s.recipes.push({...p.recipe,_mmid:k});break;
   case 'foods':if(p.food&&k==='custom:'+p.food.id)s.custom.push(p.food);else if(p.food&&k==='edit:'+p.food.id&&!has(Object.prototype,p.food.id))s.edits[p.food.id]=p.food;break;
   case 'goals':if(has(s.goals,k)&&Number.isFinite(p.value)&&p.value>0)s.goals[k]=p.value;break;
   case 'roles':if(k==='cast'&&Array.isArray(p.names))s.roles.names=p.names;else if(k.startsWith('day:')&&Array.isArray(p.cast)){const date=k.slice(4);explicitDays.set(date,p.cast);s.roles.days[date]=p.cast.map(name=>({name,n:0}));}break;
   case 'role_events':events.push(r);break;
   case 'user_preferences':
     if(['motion','suggestions','wins','stars'].includes(k))s[k]=p.value;
     else if(k==='journal:empty-days'&&Array.isArray(p.value)){for(const d of p.value)if(/^\d{4}-\d{2}-\d{2}$/.test(d))s.days[d]??=[];}
     else if(k.startsWith('unit:')&&!has(Object.prototype,k.slice(5)))s.units[k.slice(5)]=p.value;
     else if(k.startsWith('removed:')&&p.value===true)s.removed.push(k.slice(8));
     else if(k.startsWith('saved:')&&p.value===true)s.savedFoods.push(k.slice(6));
     break;
   }
 }
 events.sort((a,b)=>(a.change_seq??Number.MAX_SAFE_INTEGER)-(b.change_seq??Number.MAX_SAFE_INTEGER));
 for(const e of events){
   const p=e.payload;if(typeof p.date!=='string'||typeof p.role_key!=='string'||![-1,1].includes(p.delta))continue;
   if(Array.isArray(p.cast))eventCasts.set(p.date,p.cast);
   const list=s.roles.days[p.date]??=(Array.isArray(p.cast)?p.cast:[]).map(name=>({name,n:0}));
   let r=list.find(r=>roleKey(r.name)===p.role_key);if(!r){r={name:p.role_name,n:0};list.push(r)}r.n+=p.delta;
 }
 // Preserve stored day order and names, but do not resurrect deleted zero-count roles.
 for(const [date,list] of Object.entries(s.roles.days)){
   const cast=explicitDays.get(date)??eventCasts.get(date)??list.map(r=>r.name);
   const names=new Set(cast.map(roleKey)),counts=new Map(list.map(r=>[roleKey(r.name),r.n]));
   s.roles.days[date]=cast.map(name=>({name,n:counts.get(roleKey(name))??0})).concat(list.filter(r=>r.n!==0&&!names.has(roleKey(r.name))));
   if(!explicitDays.has(date)&&s.roles.days[date].every(r=>r.n===0))delete s.roles.days[date];
 }
 for(const rows of Object.values(s.days))rows.sort(sort);s.recipes.sort(sort);
 return s;
}
