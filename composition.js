'use strict';
function tabsFor(go,items,active,label){
  return `<div class="tabs switch4" role="group" aria-label="${esc(label)}">${items.map(([id,text])=>button(go,text,id===active?'selected':'',id,'aria-pressed="'+(id===active)+'"')).join('')}</div>`;
}
function openPortion(id,index=-1,back='choose',preset=null){
  let food=getFood(id);
  if(!food&&index<0&&!preset){notice('Cet aliment a été retiré de Ma cuisine.');return}
  const item=index<0?(preset||newItem(food)):clone(draft.items[index]);
  if(food&&(food.unit||'g')!==item.unit)food=null;
  if(modal==='choose')savedScroll=$('.sheetBody').scrollTop;
  editor={food,item,index,back,keep:false,exact:item.label==='portion pesée'};
  portionView();
}
function portionView(){
  const {food,item,index,back,exact}=editor;
  const opts=[...(food?.units||[])];
  if(!opts.some(([label])=>label===item.label))opts.push([item.label,item.weight]);
  editor.opts=opts;
  const countOnly=isByCount(item),weightText=item.unit==='ml'?'Millilitres':'Grammes';
  const direct=index<0&&!draft.items.length&&!draft.recipe&&!draft.composing&&draft.index<0&&!draft.imported;
  const steps=`<div class="pickUnits">${opts.map(([u,w],i)=>button('setUnit',`<strong>${esc(unitName(u))}</strong>${countOnly?'':`<small>≈ ${fmt(u===item.label?item.weight:data.units[item.id]?.label===u?data.units[item.id].weight:w,2)} ${item.unit}</small>`}`,u===item.label?'chosen':'',i)).join('')}</div>
    <div class="stepper">${mini('reduce','minus','Retirer une portion')}<label>Nombre de portions<input id="amount" inputmode="decimal" autocomplete="off" value="${decimalText(item.qty)}"></label>${mini('increase','plus','Ajouter une portion')}</div>
    <div id="amounts">${[.5,1,1.5,2,3].map((n,i)=>button('setQty',['½','1','1 ½','2','3'][i],item.qty===n?'chosen':'',n)).join('')}</div>`;
  const mass=`<label class="massField">${item.unit==='ml'?'Volume':'Poids'} total (${item.unit})<input id="mass" inputmode="decimal" autocomplete="off" value="${decimalText(round(item.qty*item.weight))}"></label>`;
  show('portion',item.name,`
    ${countOnly?'':tabsFor('portionMode',[['count','Portions'],['mass',weightText]],exact?'mass':'count','Quantité')}
    ${exact?mass:steps}
    <div class="estBlock"><div class="row between"><strong id="totalWeight"></strong>${countOnly||exact?'':button('weightToggle','Ajuster','plain')}</div>
    <div id="adjust" hidden>
      <label id="perLabel">Pour 1 ${esc(unitName(item.label))} (${item.unit})<input id="weight" value="${decimalText(item.weight)}" autocomplete="off" inputmode="decimal"></label>
      ${food?.units.some(([name])=>name===item.label)?`<label class="toggle"><input id="remember" type="checkbox" ${editor.keep?'checked':''}> Garder cette mesure par défaut</label>`:''}
    </div><div id="nutrition"></div></div>`,
    (direct?button('addItem',icon('plus',17)+' Autre ingrédient','secondary'):'')+
      button(direct?'logItem':'addItem',direct?'Ajouter au journal':index>=0?'Valider la quantité':draft.recipe?'Ajouter à la recette':'Ajouter au repas','primary'),back,dayLabel());
  updatePortion();
}
function updatePortion(){
  const {item,exact}=editor;
  if(!exact){
    item.qty=number($('#amount').value);item.weight=number($('#weight').value);
    $('[data-go=reduce]').disabled=item.qty<=.5;
    document.querySelectorAll('#amounts button').forEach(b=>b.classList.toggle('chosen',Number(b.dataset.v)===item.qty));
  }
  const value=exact?{...item,label:'portion pesée',qty:1,weight:number($('#mass').value)}:item;
  const ok=value.qty>0&&value.qty<=999&&value.weight>0&&value.weight<=10000&&validWeight(value.qty*value.weight)&&okValues(Object.values(forItem(value)));
  editor.value=ok?value:null;
  $('#totalWeight').textContent=ok?(isByCount(value)?measureText(value):`${fmt(value.qty*value.weight,2)} ${value.unit} au total`):'Vérifie la quantité';
  $('#nutrition').innerHTML=ok?stats(forItem(value)):'<p>Vérifie la quantité saisie.</p>';
  sheet.querySelectorAll('[data-go=addItem],[data-go=logItem]').forEach(b=>b.disabled=!ok);
  const tag=$('.pickUnits .chosen small');if(tag&&ok)tag.textContent=`≈ ${fmt(value.weight,2)} ${value.unit}`;
}
async function addItem(logNow=false){
  if(!editor?.value)return;
  const {value:item,index,keep,exact}=editor;
  if(keep&&!exact&&!await commit({units:{...data.units,[item.id]:{label:item.label,weight:item.weight}}}))return;
  const first=index<0&&!draft.items.length;
  if(index<0)draft.items.push(clone(item));else draft.items[index]=clone(item);
  draft.changed=true;draft.query='';savedScroll=0;
  if(logNow){
    try{await savePortion()}finally{if(modal==='portion')draft.items.pop()}
    return;
  }
  editor=null;
  if(first&&!draft.recipe&&!draft.composing&&draft.index<0&&!draft.imported)choose();
  else recap();
}
function quantityField(id,label,value,suffix=''){
  return `<div class="qtyField"><label for="${id}">${label}</label><span class="qtyNumber">
    ${suffix?'':mini('quantityDown','minus','Réduire · '+label,id)}
    <input id="${id}" aria-label="${label}" inputmode="${id==='parts'?'numeric':'decimal'}" autocomplete="off" value="${Number.isFinite(value)?decimalText(value):''}" placeholder="–">
    ${suffix?'<b>'+suffix+'</b>':mini('quantityUp','plus','Augmenter · '+label,id)}
    </span></div>`;
}
function shareFields(){
  const d=draft,mode=d.share?.mode||'parts';
  if(d.recipe){
    return `<div class="portionGrid">${quantityField('parts','Nombre de parts',d.parts)}${quantityField('fullWeight','Poids fini (facultatif)',d.totalWeight,'g')}</div>`;
  }
  const tabs=tabsFor('shareMode',[['parts','Parts'],['grams','Grammes'],['fraction','Fraction']],mode,'Calcul de ma portion');
  if(mode==='fraction')return tabs+`<div class="fractions" role="group" aria-label="Fraction du plat">${fractions.map(([a,b,label],i)=>{
    const selected=d.share.amount===a&&d.share.total===b;
    return button('shareFraction',`<i aria-hidden="true" style="--sector:${100*a/b}%"></i>${label}`,selected?'on':'',i,'aria-pressed="'+selected+'"');
  }).join('')}</div>`;
  if(mode==='grams')return tabs+`<div class="portionGrid">${quantityField('fullWeight','Plat fini',d.totalWeight,'g')}${quantityField('servedWeight','Ma portion',d.share.amount,'g')}</div>`;
  return tabs+`<div class="portionGrid">${quantityField('parts','Parts du plat',d.parts)}${quantityField('served','Parts mangées',d.servings)}</div>`;
}
function selectShare(mode){
  const d=draft,previous=d.share;
  if(mode===(previous?.mode||'parts'))return;
  if(!validParts(d.parts))d.parts=1;
  if(!validWeight(d.totalWeight))d.totalWeight=null;
  if(previous?.mode==='grams')d.lastGrams=previous.amount;
  if(previous?.mode==='fraction')d.lastFraction=previous;
  d.share=mode==='grams'?{mode,total:d.totalWeight,amount:d.lastGrams??null}:
    mode==='fraction'?d.lastFraction||{mode,amount:1,total:2}:null;
  if(mode==='parts'&&!(d.servings>0&&d.servings<=d.parts))d.servings=1;
  draft.changed=true;refreshShare();
}
function refreshShare(){
  $('#shareFields').innerHTML=shareFields();updateReview();
}
function changeQuantity(t){
  const n=number(t.value);draft.changed=true;
  if(t.id==='parts'){
    draft.parts=n;
    if(validParts(n)&&draft.servings>n){
      draft.servings=n;if($('#served'))$('#served').value=decimalText(n);
    }
  }else if(t.id==='served')draft.servings=n;
  else if(t.id==='fullWeight'){
    draft.totalWeight=t.value.trim()===''?null:n;
    if(draft.share?.mode==='grams')draft.share.total=draft.totalWeight;
  }else if(t.id==='servedWeight')draft.share.amount=n;
  updateReview();
}
function stepQuantity(id,step){
  const el=$('#'+id),min=id==='parts'?1:.5,max=id==='parts'?1000:draft.parts;
  el.value=decimalText(Math.max(min,Math.min(max||1,round((number(el.value)||0)+step))));
  changeQuantity(el);
}
function updateReview(){
  const d=draft,valid=validDraft(d);
  let error='';
  if(!validParts(d.parts))error='Indique un nombre entier de parts entre 1 et 1 000.';
  else if(d.totalWeight!=null&&!validWeight(d.totalWeight))error='Vérifie le poids du plat fini.';
  else if(!valid&&d.share?.mode==='grams')error=d.share.amount>d.totalWeight&&d.totalWeight?'Ta portion dépasse le poids du plat.':'Indique le poids du plat fini et celui de ta portion.';
  else if(!valid)error='La portion doit être positive et ne pas dépasser le plat entier.';
  $('#portionTotal').innerHTML=valid?
    `<div class="reviewLabel">${d.recipe?'Pour une part':esc(partDescription(d))}</div>${stats(estimate())}`:
    `<p class="reviewError" role="alert">${esc(error)}</p>`;
  sheet.querySelectorAll('[data-go=savePortion],[data-go=insertRecipe],[data-go=completeRecipe]').forEach(b=>b.disabled=!valid);
  const later=$('[data-go=saveLater]',sheet);
  if(later)later.disabled=!validParts(d.parts)||d.totalWeight!=null&&!validWeight(d.totalWeight)||!d.alsoRecipe&&!d.saveIngredients;
  for(const id of ['parts','served']){
    const el=$('#'+id);if(!el)continue;
    $('[data-go=quantityDown][data-v='+id+']').disabled=number(el.value)<=(id==='parts'?1:.5);
    $('[data-go=quantityUp][data-v='+id+']').disabled=number(el.value)>=(id==='parts'?1000:d.parts);
  }
}
function recipeOptions(){
  const d=draft,knownRecipe=d.recipeSource>=0;
  const newCount=newIngredients(clone(d.items)).length;
  if(!newCount)d.saveIngredients=false;
  const ingredientToggle=newCount?`<label class="toggle"><input type="checkbox" id="saveIngredients" ${d.saveIngredients?'checked':''}> Enregistrer ${newCount===1?'le nouvel ingrédient':'les '+newCount+' nouveaux ingrédients'}</label>`:'';
  const save=!d.recipe&&!knownRecipe?`<label class="toggle"><input type="checkbox" id="alsoRecipe" ${d.alsoRecipe?'checked':''}> Enregistrer la recette</label>`:'';
  const importNote=d.imported&&newCount<d.items.length?'<p class="matchNote">Les valeurs collées sont utilisées pour le plat. Les fiches existantes et la corbeille restent intactes.</p>':'';
  return save||ingredientToggle||importNote?`<div class="keepOptions">${save}${ingredientToggle}${importNote}</div>`:'';
}
function recap(){
  const d=draft;
  if(!d.items.length){choose();return}
  const known=d.recipeSource>=0,editing=d.index>=0,editingRecipe=d.recipe&&d.recipeIndex>=0;
  const label=d.nested?(d.previous.draft.recipe?'Ajouter à la recette':'Ajouter au repas'):editing||editingRecipe?'Enregistrer les modifications':d.recipe?'Enregistrer la recette':'Ajouter au journal';
  const title=d.recipe||d.composing?editingRecipe?'Modifier la recette':'Ma recette':known?d.name:editing?'Modifier le repas':'Mon repas';
  const body=d.items.map((it,i)=>known?`<div class="row ingredientRead"><span class="grow"><strong>${esc(it.name)}</strong><span class="sub">${esc(measureText(it))}</span></span><span class="kc">${energy(forItem(it))}</span></div>`:`<div class="row">
      ${button('editItem',`<span class="grow"><strong>${esc(it.name)}</strong><span class="sub">${esc(measureText(it))}</span></span><span class="kc">${energy(forItem(it))}</span>${icon('edit',15)}`,'row grow',i)}
      ${mini('deleteItem','trash','Retirer '+it.name,i,'remove')}</div>`).join('');
  const options=recipeOptions();
  const later=!d.recipe&&!editing&&!known;
  const saveLater=later?button('saveLater','Enregistrer pour plus tard',d.fromKitchen?'primary':'plain full'):'';
  const submit=button(d.nested?'insertRecipe':'savePortion',icon('check',19)+label,d.fromKitchen&&later?'plain full':'primary');
  const sections=`<div class="reviewActions">${d.fromKitchen?saveLater+submit:submit+saveLater}</div>`;
  show('recap',title,`
    ${known?'':`<input id="mealName" maxlength="160" placeholder="${d.recipe?'Nom de la recette':esc(titleFor(d.items))}" aria-label="${d.recipe?'Nom de la recette':'Nom du repas ou de la recette'}" value="${esc(d.name)}">`}
    <div id="shareFields">${shareFields()}</div>
    ${known&&!d.nested?button('completeRecipe',icon('plus',17)+' Compléter avec un autre aliment','secondary full'):''}
    ${options}
    <div class="between basketHead"><h3>${d.items.length>1?'Ingrédients':'Ingrédient'} · plat entier</h3>
      ${d.imported?button('correctPaste',icon('edit',15)+' Texte','plain','','aria-label="Corriger le texte collé"'):''}</div>
    <div class="basket">${body}</div>
    ${known?'':button('choose',icon('plus',17)+' Ajouter un ingrédient','secondary full')}
    ${editingRecipe?button('deleteRecipe',icon('trash',18)+' Supprimer la recette','plain bad full',d.recipeIndex):''}
    ${known&&!d.nested?button('editRecipe',icon('edit',17)+' Modifier la recette','plain full',d.recipeSource):''}
    `,`<div id="portionTotal" aria-live="polite"></div>${sections}`,
    d.imported?'correctPaste':d.previous?'previousChoice':'',d.recipe?'Ma cuisine':dayLabel());
  updateReview();
}
function manualView(){
  const r=draft.manual||draft.old;
  show('manual',draft.index===-1?'Un repas en chiffres':'Modifier les valeurs',`
    <form class="fieldForm" id="manualForm">
      <p>Indique les totaux de ce que tu as mangé.</p>
      <label>Nom du repas<input name="nom" maxlength="300" placeholder="Nom facultatif" value="${esc(r.nom)}"></label>
      ${inputGrid(r)}
    </form>`,`<button form="manualForm" class="primary">${draft.index<0?'Ajouter au journal':'Enregistrer'}</button>`,draft.index<0?'manualMenu':'',dayLabel());
}
