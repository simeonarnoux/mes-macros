'use strict';
// Une seule liste pour l'onglet et le sélecteur. Les repas conservent leurs
// instantanés, les aliments restent reliés à leur fiche et à leurs mesures.
let shelf='stars',editingFavorites=false;
const isPersonal=f=>f.id.startsWith('u-');
const inMyFoods=f=>isPersonal(f)?f.favorite!==false:data.savedFoods.includes(f.id);
const favoriteLabel=()=>day===today()?'aujourd’hui':'le '+dateFormat(day,{day:'numeric',month:'short',year:'numeric'});

function favoriteFood(r){
  if(r.items?.length!==1||r.parts!==1||r.servings)return;
  const it=r.items[0],food=getFood(it.id);
  if(!food||r.nom!==food.name||it.name!==food.name)return;
  const item=newItem(food);
  if(it.qty!==1||it.label!==item.label||it.weight!==item.weight||it.unit!==item.unit)return;
  const total=sum([forItem(item)]);
  if(keys.every((k,i)=>it.nutrition[i]===item.nutrition[i]&&r[k]===total[k]))return food;
}
function pinPatch(f,pin){
  if(isPersonal(f))return {custom:data.custom.map(c=>c.id===f.id?{...c,favorite:pin}:c)};
  return {savedFoods:pin?[...new Set([...data.savedFoods,f.id])]:data.savedFoods.filter(k=>k!==f.id)};
}
function alreadySaved(r){
  const f=favoriteFood(r);
  return !!(f&&inMyFoods(f))||data.stars.some(s=>mealKey(s)===mealKey(r));
}
function favoritePatch(r){
  if(alreadySaved(r))return {};
  const f=favoriteFood(r);
  return f?pinPatch(f,true):{stars:[...data.stars,starred(r)]};
}
function starControl(f,compact=false){
  const active=inMyFoods(f);
  const title=active?'Retirer des favoris':'Ajouter aux favoris';
  const label=active?'Retirer '+f.name+' des favoris':'Ajouter '+f.name+' aux favoris';
  return button('toggleFoodStar',icon('star',19)+(compact?'':title),compact?'square pinFood':'plain full pinFood',f.id,
    `aria-label="${esc(label)}" aria-pressed="${active}"`);
}
function showFavorites(query=''){
  favQuery=query;editingFavorites=false;shelf='stars';goto('favorites');
}
function refreshSavedViews(){
  if(page==='favorites')render();
  if(modal==='manage')managerList();
  else if(modal==='portion'){
    const f=getFood(editor.item.id),star=$('.pinFood',sheet);
    if(f&&star){editor.food=f;star.outerHTML=starControl(f)}
  }
}
function toggleFoodStar(id){
  const food=getFood(id);
  if(!food)return;
  const pin=!inMyFoods(food),patch=pinPatch(food,pin);
  // Une ancienne copie identique pouvait être présente dans les deux listes.
  if(!pin){
    const keep=data.stars.filter(r=>favoriteFood(r)?.id!==id);
    if(keep.length!==data.stars.length)patch.stars=keep;
  }
  const before=Object.fromEntries(Object.keys(patch).map(k=>[k,data[k]]));
  if(!commit(patch))return;
  refreshSavedViews();
  notice(pin?'Ajouté aux favoris':'Retiré des favoris',()=>{
    if(Object.keys(patch).some(k=>data[k]!==patch[k])){notice('La liste a changé.');return}
    if(commit(before)){refreshSavedViews();notice('Modification annulée')}
  });
}
function favoriteEntries(q=''){
  const entries=[];
  for(const f of allFoods()){
    if(!inMyFoods(f)||(q&&!matchesFood(f,q)&&!norm(f.name).includes(q)))continue;
    entries.push({name:f.name,food:f});
  }
  data.stars.forEach((r,index)=>{
    const f=favoriteFood(r);
    if(f&&inMyFoods(f))return;
    if(q&&!norm([r.nom,...(r.items||[]).map(it=>it.name)].join(' ')).includes(q))return;
    entries.push({name:r.nom,record:r,index});
  });
  return entries.sort((a,b)=>a.name.localeCompare(b.name,'fr',{sensitivity:'base'}));
}
function savedDescription(r){
  if(!r.items?.length)return 'Repas enregistré';
  if(r.items.length===1&&r.parts===1&&!r.servings)return 'Repas · '+measureText(r.items[0]);
  return 'Repas · '+r.items.length+(r.items.length===1?' aliment':' aliments')+
    (r.parts>1||r.servings?' · '+fmt(r.servings||1)+'/'+r.parts:'');
}
function favoriteCard({name,food,record,index}){
  const item=food?newItem(food):null,macros=food?forItem(item):record;
  const sub=food?measureText(item):savedDescription(record);
  const value=food?food.id:index;
  const action=editingFavorites?(food?'editFood':'editStar'):(food?'fav-portion':'fav-detail');
  const main=`${food?foodBadge(food):badge('meal',3)}<span class="grow">
    <strong>${esc(name)}</strong><span class="sub">${esc(sub)}</span>${chips(macros)}
    </span>${editingFavorites?icon('edit',17):'<span class="kc">'+energy(macros)+'</span>'}`;
  const side=editingFavorites
    ?mini(food?'toggleFoodStar':'trashRecord','minus','Retirer '+name+' des favoris',food?food.id:'star|'+index,'unpin')
    :mini(food?'fav-food-add':'fav-add','plus','Ajouter '+name+' '+favoriteLabel(),value,'saveQuick');
  return `<div class="card favoriteCard">${button(action,main,'row',value)}${side}</div>`;
}
function favorites(){
  const header=`<section class="narrow kitchen"><div class="between pageTitle"><h1>Ma cuisine</h1>
    ${button('manage',icon('book',17)+' Catalogue','plain')}</div>
    <div class="tabs shelf">${button('shelf',icon('star',17)+' Favoris',shelf==='stars'?'selected':'','stars','aria-label="Aliments et repas favoris" aria-pressed="'+(shelf==='stars')+'"')}
    ${button('shelf',icon('book',17)+' Recettes',shelf==='recipes'?'selected':'','recipes','aria-pressed="'+(shelf==='recipes')+'"')}</div>`;
  if(shelf==='recipes')return header+recipeList()+'</section>';
  return `${header}
    <div class="libraryActions">${button('createFood',icon('plus',18)+' Créer un aliment','primary')}${button('startFoodImport',icon('clipboard',17)+' Importer','secondary','favorites')}</div>
    <label class="search">${icon('search')}<input type="search" id="favSearch" aria-label="Rechercher un aliment ou un repas favori" placeholder="Chercher dans les favoris" value="${esc(favQuery)}"></label>
    <div id="favList">${favList()}</div>
  </section>`;
}
function favList(){
  const list=favoriteEntries(norm(favQuery));
  if(!list.length)return favQuery.trim()?'<p class="noResults">Aucun favori trouvé.</p>':
    `<div class="box empty">${badge('star',3)}<h2>Tes aliments et repas favoris</h2>
      <p>Crée ou importe un aliment, touche l’étoile du catalogue ou enregistre un repas depuis le journal.</p>
      ${button('manage','Parcourir le catalogue')}</div>`;
  return `<div class="between savedHead"><span>${list.length} favori${list.length>1?'s':''} · ${editingFavorites?'Modifier ou retirer':'Ajout '+esc(favoriteLabel())}</span>
    ${button('editFavorites',editingFavorites?'Terminer':'Modifier','plain','','aria-pressed="'+editingFavorites+'"')}</div>
    <div class="stack">${list.map(favoriteCard).join('')}</div>`;
}
function logFavoriteFood(id){
  const f=getFood(id);
  if(!f)return;
  startDraft();draft.items=[newItem(f)];savePortion();
}
function chooseSavedMeal(index){
  const r=data.stars[index];
  if(!r)return;
  // Un repas utilisé seul conserve les ingrédients et les parts du modèle.
  if(!draft.items.length&&draft.index<0&&!draft.recipe&&!draft.star){
    startDraft(r);
    if(draft.items.length)recap();
    else{draft.manual=clone(r);manualView()}
    return;
  }
  // Dans une composition, une portion représente le repas enregistré tel quel.
  // Une ancienne saisie manuelle ne donne pas de poids en grammes.
  const item={id:'fav-'+idGen(),name:r.nom,label:'portion',unit:'portion',qty:1,weight:1,nutrition:keys.map(k=>r[k])};
  openPortion(item.id,-1,'choose',item);
}
function pickFavorite(entry){
  if(entry.food)return portionEntry(entry.food);
  const r=entry.record;
  return button('pickMeal',`${badge('meal',3)}<span class="grow"><strong>${esc(r.nom)}</strong>
   <span class="sub">${esc(savedDescription(r))}</span></span>
   <span class="kc">${energy(r)}</span>${icon('right',16)}`,'row food',entry.index);
}
