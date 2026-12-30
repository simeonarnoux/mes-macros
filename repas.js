'use strict';
const motionEnabled=()=>data.motion&&!matchMedia('(prefers-reduced-motion: reduce)').matches;
function touchFeedback(){
  if(motionEnabled()&&typeof navigator.vibrate==='function')try{navigator.vibrate(12)}catch{}
}
function mealFeedback(){
  touchFeedback();
  if(!motionEnabled())return;
  $('.instruments')?.classList.add('energized');
  $('.mainAdd')?.classList.add('received');
}

// Une recette décrit le plat en entier. La quantité prélevée appartient au repas.
const validParts=n=>Number.isInteger(n)&&n>=1&&n<=1000;
const validWeight=n=>Number.isFinite(n)&&n>0&&n<=100000;
const servingCount=n=>fmt(n,2)+(n>=2?' parts':' part');
const fractions=[[1,4,'¼'],[1,3,'⅓'],[1,2,'½'],[2,3,'⅔'],[3,4,'¾'],[1,1,'Tout']];
function validShare(p){
  if(!p||!validWeight(p.total)||!validWeight(p.amount)||p.amount>p.total)return false;
  return p.mode==='grams'||(p.mode==='fraction'&&fractions.some(([a,b])=>p.amount===a&&p.total===b));
}
function mealRatio(r){
  if(validShare(r.share))return r.share.amount/r.share.total;
  return (r.servings??1)/(r.parts||1);
}
function partDescription(r){
  const s=r.share;
  if(s?.mode==='grams')return fmt(s.amount,2)+' g sur '+fmt(s.total,2)+' g';
  if(s?.mode==='fraction')return s.amount===s.total?'Tout le plat':s.amount+'/'+s.total+' du plat';
  return r.parts>1||r.servings&&r.servings!==1?servingCount(r.servings??1)+' sur '+r.parts:'Tout le plat';
}
function nutritionFor(items,ratio=1){
  return sum(items.map(forItem),1/ratio);
}
function estimate(){
  return nutritionFor(draft.items,draft.recipe?1/draft.parts:mealRatio(draft));
}
function asPortion(r){
  return {id:'meal-'+idGen(),name:r.nom,label:'portion',unit:'portion',qty:1,weight:1,nutrition:keys.map(k=>r[k])};
}
function recipeFromMeal(r){
  return {nom:r.nom,items:r.items?.length?clone(r.items):[asPortion(r)],parts:r.parts||1,
    ...(r.totalWeight?{totalWeight:r.totalWeight}:{})};
}
// Les anciens favoris simples sont déjà dans la liste. Une variante ou un
// ancien total saisi à la main reste réutilisable avec sa portion exacte.
// Conversion en mémoire seulement, puis persistance avec la prochaine écriture des recettes.
function mergeOldMeals(state){
  if(!state.stars?.length)return state;
  const recipes=(state.recipes||[]).slice();
  const foods=new Map([...ALIMENTS.map(f=>state.edits?.[f.id]||f),...(state.custom||[])].map(f=>[f.id,f]));
  const removed=new Set(state.removed||[]);
  for(const row of state.stars){
    const it=row.items?.[0],food=foods.get(it?.id);
    if(food&&!removed.has(food.id)&&row.items.length===1&&row.nom===food.name&&mealRatio(row)===1){
      const preferred=state.units?.[food.id],label=preferred?.label||food.units[0][0];
      if(it.name===food.name&&it.qty===1&&it.label===label&&it.weight===(preferred?.weight??food.units[0][1])&&
        it.unit===(food.unit||'g')&&food.nutrition.every((v,i)=>v===it.nutrition[i])&&
        keys.every(k=>row[k]===nutritionFor([it])[k]))continue;
    }
    const rec=recipeFromMeal(row);
    if(row.servings&&row.servings!==1)rec.defaultServings=row.servings;
    if(!recipes.some(x=>sameRecipe(x,rec)))recipes.push(rec);
  }
  return {...state,recipes,stars:[]};
}
function sameRecipe(a,b){
  const signature=r=>JSON.stringify([norm(r.nom),r.parts,r.totalWeight,r.defaultServings||1,
    r.items.map(it=>[norm(it.name),it.unit,it.label,it.qty,it.weight,it.nutrition])]);
  return signature(a)===signature(b);
}
function startDraft(old=null,index=-1){
  draft={d:day,index,old:clone(old||{}),name:old?.nom||'',items:clone(old?.items||[]),parts:old?.parts||1,
    servings:old?.servings??1,share:old?.share?clone(old.share):null,totalWeight:old?.totalWeight??null,
    query:'',recipeIndex:-1,recipe:false,alsoRecipe:false,saveIngredients:false,raw:'',recipeSource:-1};
  if(draft.items.length&&draft.name===titleFor(draft.items))draft.name='';
  savedScroll=0;
}
function startRecipe(r=null,index=-1){
  startDraft(r);
  draft.recipe=true;draft.recipeIndex=index;
  if(r)draft.name=r.nom;
  if(draft.items.length)recap();else choose();
}
function editMealAsRecipe(){
  const r=lines()[viewIndex];
  if(r)startRecipe(recipeFromMeal(r));
}
function loadRecipe(i,context={}){
  const r=data.recipes[i];
  if(!r)return;
  startDraft(r);
  Object.assign(draft,context,{name:r.nom,recipeSource:i,servings:r.defaultServings||1});
  recap();
}
function removeRecipe(i){
  const r=data.recipes[i];
  if(!r)return;
  confirmDialog('Supprimer la recette ?',`« ${r.nom} » sera retirée de Ma cuisine. Les repas du journal resteront inchangés.`,'Supprimer',async()=>{
    const before=data.recipes,recipes=before.filter((_,k)=>k!==i);
    if(!await commit({recipes}))return;
    closeSheet();render();
    notice('Recette supprimée',async()=>{
      if(JSON.stringify(data.recipes)!==JSON.stringify(recipes)){notice('La liste a changé.');return}
      if(await commit({recipes:before})){render();notice('Recette restaurée')}
    });
  },()=>startRecipe(r,i));
}
function validDraft(d){
  return d.items.length&&validParts(d.parts)&&(d.totalWeight==null||validWeight(d.totalWeight))&&
    (d.recipe||(d.share?validShare(d.share):d.servings>0&&d.servings<=d.parts))&&okValues(keys.map(k=>estimate()[k]));
}
function makeRecord(){
  if(!validDraft(draft))throw Error('Vérifie la quantité du plat et ta portion.');
  const r={nom:draft.name.trim()||titleFor(draft.items),items:clone(draft.items),parts:draft.parts};
  if(draft.totalWeight)r.totalWeight=draft.totalWeight;
  if(draft.share)r.share=clone(draft.share);
  else if(draft.parts>1||draft.servings!==1)r.servings=draft.servings;
  return {...r,...estimate()};
}
async function savePortion(later=false){
  if(!draft.items.length)return;
  const keepOnly=draft.recipe||later;
  const writeRecipe=draft.recipe||draft.alsoRecipe||later&&!draft.imported;
  const d=draft;
  if(!validParts(d.parts)||d.totalWeight!=null&&!validWeight(d.totalWeight)){
    notice('Vérifie le nombre de parts et le poids du plat.');return;
  }
  const patch={},items=clone(d.items);
  const fresh=d.saveIngredients?newIngredients(items):[];
  if(fresh.length)patch.custom=[...data.custom,...fresh];
  let duplicate=false;
  if(writeRecipe){
    const rec={nom:d.name.trim()||titleFor(items),items,parts:d.parts};
    if(d.totalWeight)rec.totalWeight=d.totalWeight;
    const prev=data.recipes[d.recipeIndex];
    if(prev){rec._mmid=prev._mmid;rec._mmorder=prev._mmorder}
    if(prev?.defaultServings&&prev.defaultServings<=rec.parts)rec.defaultServings=prev.defaultServings;
    const others=data.recipes.filter((_,i)=>i!==d.recipeIndex);
    duplicate=d.recipeIndex<0&&others.some(x=>sameRecipe(x,rec));
    if(!duplicate&&others.some(x=>norm(x.nom)===norm(rec.nom))&&(!prev||norm(rec.nom)!==norm(prev.nom))){
      $('#mealName')?.focus();notice('Ce nom de recette existe déjà. Précise le nom ou modifie la recette dans Ma cuisine.');return;
    }
    if(!duplicate){
      patch.recipes=data.recipes.slice();
      if(d.recipeIndex>=0)patch.recipes[d.recipeIndex]=rec;
      else patch.recipes.unshift(rec);
    }
  }
  if(keepOnly){
    if(!Object.keys(patch).length){notice(duplicate?'Cette recette est déjà dans Ma cuisine.':'Choisis ce que tu veux garder dans Ma cuisine.');return}
    if(!await commit(patch))return;
    closeSheet();
    if(page==='kitchen')showKitchen(patch.recipes?.[d.recipeIndex<0?0:d.recipeIndex]?.nom||(fresh.length===1?fresh[0].name:''));
    else render();
    notice(patch.recipes?'Recette enregistrée dans Ma cuisine':fresh.length===1?'Aliment enregistré':fresh.length+' aliments enregistrés');
    return;
  }
  const record=makeRecord();record.items=items;
  await saveRows([record],patch);
}
// Une seule écriture logique pour le journal, les fiches, la recette et les objectifs.
async function saveRows(rows,patch={}){
  const d=draft.d,list=[...lines(d)];
  if(draft.index>=0)list[draft.index]={...rows[0],heure:draft.old.heure||'',_mmid:draft.old._mmid,_mmorder:draft.old._mmorder};
  else list.push(...rows.map(r=>({...r,heure:d===today()?time():''})));
  patch.days={...data.days,[d]:list};
  const event=d===today()?goalEvent(d,lines(d),list,data.goals,data.wins):null;
  if(event?.stamp)patch.wins=event.stamp;
  if(!await commit(patch))return;
  const changed=draft.index>=0;
  closeSheet();day=d;
  if(page==='kitchen')goto('today');else render();
  mealFeedback();
  const message=changed?'Repas modifié':patch.recipes?'Repas et recette enregistrés':'Repas enregistré';
  if(!celebrate(event))notice(message+(day!==today()?' · '+dateFormat(day):''));
}
