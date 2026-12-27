'use strict';
// Le journal et Ma cuisine partagent la recherche, l’ordre et les portions.
let kitchenQuery='';
const collator=new Intl.Collator('fr',{sensitivity:'base',numeric:true});
function matchesFood(food,q){
  const words=q.split(' ').filter(w=>!['de','du','des','d','un','une','la','le','au','a'].includes(w)||q.length<4)
    .map(w=>w.length>3?w.replace(/s$/,''):w);
  const tokens=norm(food.name+' '+(food.tags||'')).split(' ');
  return norm(food.name).includes(q)||words.length>0&&words.every(w=>tokens.some(token=>token.startsWith(w)));
}
function entriesFor(query,selecting=false){
  const q=norm(query),list=[];
  for(const f of allFoods()){
    if(!q||matchesFood(f,q))list.push({name:f.name,f,value:f.id});
  }
  data.recipes.forEach((r,i)=>{
    if(selecting&&draft.recipeIndex===i)return;
    if(!q||matchesFood({name:r.nom,tags:r.items.map(it=>it.name).join(' ')},q))
      list.push({name:r.nom,r,value:i});
  });
  const rank=e=>!q?0:norm(e.name)===q?0:norm(e.name).startsWith(q)?1:2;
  return list.sort((a,b)=>rank(a)-rank(b)||collator.compare(a.name,b.name));
}
function searchBar(id,query){
  return `<label class="search">${icon('search',20)}<input id="${id}" type="search" autocapitalize="off" autocomplete="off" spellcheck="false" aria-label="Rechercher un aliment ou une recette" placeholder="Aliment ou recette…" value="${esc(query)}"></label>`;
}
function listRow({f,r,name,value},picker){
  const it=f?newItem(f):null,n=r?.defaultServings||1;
  const subtitle=f?measureText(it):'Recette · '+servingCount(n)+' sur '+r.parts;
  const info=`${f?foodBadge(f):badge('book',0)}<span class="grow"><strong>${esc(name)}</strong>
    <span class="sub">${esc(subtitle)}</span></span><span class="kc">${energy(f?forItem(it):nutritionFor(r.items,n/r.parts))}</span>`;
  const pick=picker?(f?'portion':'pickRecipe'):(f?'editFood':'editRecipe');
  const main=button(pick,info+(picker?'':icon('edit',16)),'row food',value,
    `aria-label="${picker?'Choisir':'Modifier'} ${esc(name)}${r?' · recette':''}"`);
  const side=picker?(f?pickerQuantity(it):mini('pickRecipe','plus','Choisir la portion de '+name,value,'addMini')):
    mini(f?'kitchenFood':'kitchenRecipe','plus','Ajouter '+name+' au journal',value,'addMini');
  return `<div class="foodLine${r?' dishLine':''}">${main}${side}</div>`;
}
function resultList(query,picker){
  const entries=entriesFor(query,picker),n=entries.length;
  const title=query.trim()?(n?n+' résultat'+(n>1?'s':''):'Aucun résultat'):'Aliments et recettes';
  const empty=`<div class="emptyMatch"><p>Aucune fiche pour « ${esc(query)} ».</p>
    ${button(picker?'custom':'createFood',icon('plus',17)+' Créer cet aliment','secondary full')}</div>`;
  return `<div class="between listTitle"><span>${title}</span><small>${n&&!query.trim()?'A – Z':''}</small></div>
    ${n?'<div class="foodLines">'+entries.map(row=>listRow(row,picker)).join('')+'</div>':empty}`;
}
function kitchen(){
  const bin=button('bin',icon('trash',17)+' Corbeille'+(data.removed.length?' ('+data.removed.length+')':''),'plain');
  return `<section class="narrow kitchen">
    <div class="between pageTitle"><h1>Ma cuisine</h1>${bin}</div>
    <div class="kitchenActions">
      ${button('createFood',icon('plus',18)+' Créer un aliment','secondary')}
      ${button('createRecipe',icon('book',18)+' Créer une recette','secondary')}
      ${button('kitchenPaste',icon('clipboard',18)+' Coller depuis ChatGPT','secondary')}
    </div>
    <div class="stickySearch">${searchBar('kitchenSearch',kitchenQuery)}</div>
    <div id="kitchenList">${resultList(kitchenQuery,false)}</div>
  </section>`;
}
function showKitchen(query=''){kitchenQuery=query;goto('kitchen')}
function entryActions(){
  const picking=draft.items.length||draft.index>=0||draft.recipeIndex>=0;
  const making=draft.recipe||draft.composing;
  return picking?button('custom',icon('plus',17)+' Créer un aliment','plain full'):
    `<div class="entryActions">
      ${button('paste',icon('clipboard',17)+' Coller depuis ChatGPT','secondary')}
      ${making?button('custom',icon('plus',17)+' Créer un aliment','secondary'):button('manualMenu',icon('edit',17)+' Créer à la main','secondary')}
    </div>`;
}
function choose(){
  const picking=draft.items.length||draft.index>=0;
  const making=draft.recipe||draft.composing;
  show('choose',making?'Ingrédients':picking?'Ajouter un ingrédient':'Ajouter',
    `<div class="searchArea">${searchBar('foodSearch',draft.query)}</div><div id="entryOptions">${entryActions()}</div>
      <div id="results"></div>`,
    '<div id="selection" class="full"></div>',draft.items.length?'recap':'',making?'Recette · plat entier':dayLabel());
  refreshFoods(false);updateSelection();
  $('.sheetBody').scrollTop=savedScroll;
}
function refreshFoods(reset=true){
  $('#results').innerHTML=resultList(draft.query,true);
  if(reset){$('.sheetBody').scrollTop=0;savedScroll=0}
}
function manualMenu(){
  const option=(go,sym,name,desc)=>button(go,badge(sym)+`<span class="grow"><strong>${name}</strong><span class="sub">${desc}</span></span>`+icon('right',18),'row food');
  show('manualMenu','Créer à la main',
    option('custom','fruit','Un aliment','Saisir une portion ou une étiquette')+
    option('composeRecipe','book','Une recette','Assembler des ingrédients pour plusieurs parts')+
    option('manual','energy','Un repas en chiffres','Saisir directement les calories et les macros'),
    '','choose',dayLabel());
}
function updateSelection(){
  const box=$('#selection'),n=draft.items.length;
  box.parentElement.hidden=!n;
  if(!n)return;
  const direct=!draft.recipe&&draft.index<0&&!draft.imported&&draft.recipeSource<0&&!draft.alsoRecipe&&!draft.share&&draft.parts===1&&draft.servings===1;
  const label=draft.recipe||draft.composing?'Voir la recette':'Voir le repas';
  const count=n+' ingrédient'+(n>1?'s':'');
  box.innerHTML=`<div class="between selectionTop"><span>${count}</span><strong>${energy(nutritionFor(draft.items))}</strong></div>
    <div class="selectionActions">
    ${button('recap',label,direct?'secondary':'primary')}
    ${direct?button('savePortion','Ajouter au journal','primary'):''}
    </div>`;
}
// Le compteur agit sur la portion affichée sur la ligne. Les pesées et
// portions personnalisées du même aliment ne sont pas modifiées.
function quickIndex(it){
  return draft.items.findIndex(x=>x.id===it.id&&x.unit===it.unit&&x.label===it.label&&x.weight===it.weight&&
    x.nutrition.every((v,i)=>v===it.nutrition[i]));
}
function pickerQuantity(it){
  const qty=draft.items[quickIndex(it)]?.qty;
  if(!qty)return mini('fastFood','plus','Ajouter '+it.name+' au repas',it.id,'addMini');
  return `<div class="lineQty">
    ${mini('lessFood','minus','Retirer une portion de '+it.name,it.id)}
    <strong>${fmt(qty,2)}</strong>
    ${mini('fastFood','plus','Ajouter une portion de '+it.name,it.id)}
  </div>`;
}
function fastPick(id,delta){
  const food=getFood(id);
  if(!food)return;
  const it=newItem(food),i=quickIndex(it);
  if(i<0){if(delta<0)return;draft.items.push(it)}
  else{
    const next=round(draft.items[i].qty+delta);
    if(next>999||next*it.weight>100000){notice('Vérifie la quantité.');return}
    if(next<=0)draft.items.splice(i,1);
    else draft.items[i].qty=next;
  }
  draft.changed=true;
  const line=$('[data-go="fastFood"][data-v="'+id+'"]',sheet).closest('.foodLine');
  line.outerHTML=listRow({f:food,name:food.name,value:id},true);
  $('#entryOptions').innerHTML=entryActions();
  updateSelection();touchFeedback();
}
// Lorsqu'on complète un plat avec autre chose, seule la portion choisie
// entre dans le repas. La fraction du plat ne s'applique jamais à l'accompagnement.
function pickRecipe(i){
  const previous={draft,scroll:$('.sheetBody').scrollTop};
  const nested=draft.recipe||draft.composing||draft.items.length>0||draft.index>=0||draft.imported;
  loadRecipe(i,{previous,nested});
}
function insertRecipe(continuePicking=false){
  if(!validDraft(draft))return;
  const child=draft,record=makeRecord(),it=asPortion(record);
  const known=data.recipes[child.recipeSource];
  if(record.share?.mode==='grams'&&record.share.amount<=10000){
    it.unit='g';it.label='portion pesée';it.weight=record.share.amount;
    it.nutrition=keys.map(k=>record[k]*100/it.weight);
  }else if(record.share){
    it.name=record.nom+' · '+partDescription(record);
  }else if(child.servings<=999){
    it.label='part';it.qty=child.servings;
    const perPart=nutritionFor(known.items,1/known.parts);
    it.nutrition=keys.map(k=>perPart[k]);
  }
  if(child.previous)draft=child.previous.draft;
  else startDraft();
  draft.items.push(it);
  draft.changed=true;draft.query='';savedScroll=0;
  if(continuePicking)choose();else recap();
}
