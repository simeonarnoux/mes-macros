'use strict';
// Recommandations calculées à la demande. Aucune copie séparée du journal.
const motionEnabled=()=>data.motion&&!matchMedia('(prefers-reduced-motion: reduce)').matches;
function touchFeedback(){
  if(motionEnabled()&&typeof navigator.vibrate==='function')try{navigator.vibrate(12)}catch{}
}
function mealFeedback(){
  touchFeedback();
  if(!motionEnabled())return;
  const dial=$('.instruments'),primary=$('.mainAdd');
  if(dial)dial.classList.add('energized');
  if(primary)primary.classList.add('received');
}
const portionKey=it=>[it.id,it.label,it.qty,it.weight,it.unit];
const mealKey=r=>JSON.stringify([norm(r.nom),r.items?.map(portionKey),r.parts||1,r.servings||1,...keys.map(k=>r[k])]);
function learnHabits(hour=new Date().getHours()){
  const out={meal:null,ids:[],portions:new Map()};
  if(!data.suggestions)return out;
  const current=today(),from=shift(current,-42), meals=new Map(),foods=new Map(),portions=new Map();
  const already=new Set(lines().map(mealKey));
  function rank(map,k,v,d,score){
    let row=map.get(k);
    if(!row){row={v,days:new Set(),score:0};map.set(k,row)}
    if(!row.days.has(d)){row.score+=score;row.days.add(d)}
  }
  for(const d of Object.keys(data.days).filter(d=>d>=from&&d<=current).sort().reverse()){
    for(const r of [...lines(d)].reverse()){
      const match=/^(\d\d?):/.exec(r.heure||'');
      const delta=match?Math.abs(Number(match[1])-hour):6;
      const distance=Math.min(delta,24-delta);
      const score=(distance<=2?3:distance<=4?1.5:0.65)*(d>=shift(current,-10)?1.5:1);
      const sig=mealKey(r);
      if(!already.has(sig)&&d!==day&&(!match||distance<=4)&&!r.items?.some(it=>!getFood(it.id)))rank(meals,sig,r,d,score);
      for(const it of r.items||[]){
        const f=getFood(it.id);
        if(!f||it.unit!==(f.unit||'g'))continue;
        rank(foods,it.id,f,d,score);
        if((r.parts||1)===1&&(r.servings||1)===1)rank(portions,JSON.stringify(portionKey(it)),it,d,score);
      }
    }
  }
  const sorted=map=>[...map.values()].filter(r=>r.days.size>=2).sort((a,b)=>b.score-a.score);
  out.ids=sorted(foods).slice(0,12).map(v=>v.v.id);
  for(const {v} of sorted(portions)){
    if(out.portions.has(v.id)||data.units[v.id])continue;
    const f=getFood(v.id),u=f.units.findIndex(([label,weight])=>label===v.label&&weight===v.weight);
    if(u>=0)out.portions.set(v.id,{...newItem(f,u),qty:v.qty});
  }
  const best=sorted(meals)[0];
  if(best)out.meal=best.v;
  return out;
}
function habitCard(r){
  if(!r)return '';
  return button('habit',`${badge('spark',0)}<span class="grow"><span class="meta">Ton repas habituel</span><strong>${esc(r.nom)}</strong></span><span class="kc">${energy(r)}</span>${icon('right',17)}`,'row meal habit');
}
function repeatHabit(){
  const meal=learnHabits().meal;
  if(!meal){render();return}
  startDraft(meal);
  if(draft.items.length)recap();else manualView();
}
function openQuick(id){
  const usualItem=learnHabits().portions.get(id);
  startDraft();openPortion(id,-1,'',usualItem);
}
function servingCount(s){return fmt(s,2)+(s>=2?' parts':' part')}
function partDescription(r){
  return r.servings?servingCount(r.servings)+' sur '+r.parts:r.parts>1?'1 part sur '+r.parts:'Tout le plat';
}
function portionFields(){
  const n=draft.parts;
  const label=draft.recipe?'Nombre de parts':draft.servings?'Parts dans le plat':'Ma part';
  return `<div class="parts"><label for="parts">${label}</label><select id="parts" aria-label="${label}">${Array.from({length:16},(_,i)=>`<option value="${i+1}" ${i+1===n?'selected':''}>${draft.recipe||draft.servings?servingCount(i+1):i===0?'Tout le plat':'1 part sur '+(i+1)}</option>`).join('')}</select></div>
    ${draft.servings?`<div class="parts"><label for="served">Parts mangées</label><select id="served">${servingOptions(n,draft.servings)}</select></div>`:''}
    ${draft.recipe?'<p class="hint">Indique les ingrédients du plat entier. Les valeurs en bas correspondent à une seule part.</p>':''}`;
}
function servingOptions(n,qty=1){
  return Array.from({length:n*2},(_,i)=>(i+1)/2).map(s=>`<option value="${s}" ${s===qty?'selected':''}>${servingCount(s)}</option>`).join('');
}
function recipeList(){
  const list=data.recipes;
  return `<div class="recipeList">${button('createRecipe',icon('plus',20)+' Nouvelle recette','primary')}
    ${list.length?`<div class="stack">${list.map((r,i)=>{
      const serving=recipeMeal(r,1);
      return `<div class="card">${button('recipe',`${badge('book')}<span class="grow"><span class="meta">${servingCount(r.parts)} · par part</span>
      <strong>${esc(r.nom)}</strong>${chips(serving)}</span><span class="kc">${energy(serving)}</span>`,'row meal',i)}
      <div class="recipeActions">${button('recipe','Détails','plain',i)}
      ${button('serveOne',icon('plus',16)+' 1 part '+(day===today()?'aujourd’hui':'le '+dateFormat(day)),'plain',i)}</div></div>`
    }).join('')}</div>`:
    `<div class="box empty">${badge('book')}<h2>Tes recettes</h2><p>Ajoute les ingrédients du plat entier et choisis le nombre de parts. La prochaine fois, une touche suffira pour ajouter ta part.</p></div>`}
    </div>`;
}
function startRecipe(r=null,index=-1){
  startDraft(r);
  draft.recipe=true;draft.recipeIndex=index;draft.servings=null;
  if(r)draft.name=r.nom;
  if(draft.items.length)recap();else choose();
}
function recipeMeal(r,n){
  return {nom:r.nom,items:clone(r.items),parts:r.parts,servings:n,...sum(r.items.map(forItem),r.parts/n)};
}
function recipeView(i){
  const r=data.recipes[i];
  if(!r)return;
  draft=null;
  show('recipe',r.nom,`<div class="parts"><label for="howMany">Quantité à ajouter</label><select data-i="${i}" id="howMany">${servingOptions(r.parts)}</select></div>
    <div id="servingValues">${stats(recipeMeal(r,1),true)}</div>
    <section class="detailList"><h3>Ingrédients pour ${servingCount(r.parts)}</h3>
    ${r.items.map(it=>`<div class="row"><span class="grow">${esc(it.name)}<span class="sub">${esc(measureText(it))}</span></span></div>`).join('')}</section>
    ${button('editRecipe',icon('edit',18)+' Modifier la recette','secondary full',i)}
    ${button('deleteRecipe',icon('trash',18)+' Supprimer la recette','plain bad full',i)}`,
    button('servePicked','Ajouter au journal','primary',i),'','Recette · '+dateTitle(day));
}
function serveRecipe(i,n){
  const r=data.recipes[i];
  if(!r||n<=0||n>r.parts||!Number.isInteger(2*n))return;
  startDraft();saveRows([recipeMeal(r,n)]);
}
function writeRecipe(){
  const nom=draft.name.trim()||titleFor(draft.items);
  const rec={nom,items:clone(draft.items),parts:draft.parts};
  const recipes=data.recipes.slice();
  if(draft.recipeIndex>=0)recipes[draft.recipeIndex]=rec;
  else recipes.unshift(rec);
  if(!commit({recipes}))return;
  closeSheet();shelf='recipes';goto('favorites');notice('Recette enregistrée');
}
function removeRecipe(i){
  confirmDialog('Supprimer la recette ?','Tes repas déjà enregistrés restent inchangés.','Supprimer',()=>{
    if(commit({recipes:data.recipes.filter((_,k)=>k!==i)})){closeSheet();render();notice('Recette supprimée')}
  },()=>recipeView(i));
}
