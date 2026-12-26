'use strict';
// Une fiche se saisit soit à la portion, soit à partir de la colonne de
// l'étiquette. Un poids inconnu reste inconnu et ne devient jamais « 100 g ».
let editFoodId='',foodOrigin='',foodBasisMode='portion';
const decimalText=n=>String(n).replace('.',',');
const isByCount=f=>f.unit==='portion';
const portionName=label=>'1 '+unitName(label.trim()||'portion');
function foodUnitRow([label,weight]){
  return `<div class="foodUnit"><input type="text" name="label" maxlength="45" placeholder="Ex. tranche" value="${esc(label)}">
    <input type="text" name="size" inputmode="decimal" placeholder="Ex. 25" value="${esc(decimalText(weight))}">
    ${mini('dropUnit','trash','Retirer la portion','','remove')}</div>`;
}
function unitLabels(){
  const rows=document.querySelectorAll('.foodUnit');
  rows.forEach((row,i)=>{
    const rm=$('button',row);rm.disabled=rows.length===1;rm.hidden=rm.disabled;rm.dataset.v=i;
    $('input[name=label]',row).setAttribute('aria-label','Nom de la portion '+(i+1));
    $('input[name=size]',row).setAttribute('aria-label',($('#foodBasis').value==='g'?'Poids en grammes':'Volume en millilitres')+' de la portion '+(i+1));
    rm.setAttribute('aria-label','Retirer la portion '+(i+1));
  });
  updateFoodPreview();
}
function editFood(id,source=modal==='manage'?'manage':'favorites'){
  if(source==='manage'&&modal==='manage')foodScroll=$('.sheetBody').scrollTop;
  if(source==='choose')savedScroll=$('.sheetBody').scrollTop;
  else draft=null;
  editFoodId=id;foodOrigin=source;
  const f=getFood(id),unit=f?.unit==='ml'?'ml':'g',special=data.units[id];
  const units=f?clone(f.units):[['','']];
  if(f&&isByCount(f))units[0][1]='';
  else if(special){
    const i=units.findIndex(u=>u[0]===special.label);
    if(i>=0){units.splice(i,1);units.unshift([special.label,special.weight])}
  }
  foodBasisMode=f&&!isByCount(f)&&!f.perPortion?'label':'portion';
  const values=f?Object.fromEntries(keys.map((k,i)=>[k,decimalText(f.nutrition[i])])):{};
  const reset=!!originalFood(id)&&(!!data.edits[id]||!!special);
  const cta=f?'Enregistrer les modifications':source==='choose'?'Créer et choisir la quantité':'Enregistrer dans les favoris';
  show('editFood',f?'Modifier l’aliment':'Créer un aliment',`<form id="foodForm">
    <div class="foodIdentity">
      <label>Nom de l’aliment<input required name="foodName" maxlength="80" placeholder="Ex. Pain de mie" value="${esc(f?.name||'')}"></label>
      <label>Unité<select name="unit" id="foodBasis"><option value="g" ${unit==='g'?'selected':''}>g</option><option value="ml" ${unit==='ml'?'selected':''}>ml</option></select></label>
    </div>
    <div id="matchingFood" hidden></div>
    <div><h3 id="foodSourceTitle">Tu connais les valeurs pour…</h3>
      <div class="tabs foodSource" role="group" aria-labelledby="foodSourceTitle">
        ${button('foodSource','Ma portion','','portion')}${button('foodSource','100 '+unit,'','label')}
      </div>
    </div>
    <section id="foodMeasures">
      <div class="portionLabels"><span>Nom de la portion</span><span id="basisTitle"></span></div>
      <div id="foodUnits">${units.map(foodUnitRow).join('')}</div>
      <div class="measureTools"><p id="unitHint"></p>${button('moreUnit',icon('plus',15)+' Portion','plain','','aria-label="Ajouter une portion"')}</div>
    </section>
    <section id="foodMacros" aria-labelledby="nutrientTitle">
      <h3 id="nutrientTitle"></h3>${inputGrid(values,true)}
    </section>
    <div id="foodPreview" aria-live="polite"></div>
    <p id="editError" role="alert"></p>
    ${f?'<p class="hint">Les repas déjà enregistrés gardent leurs valeurs.</p>':''}
    ${reset?button('undoFood','Rétablir la fiche d’origine','plain full'):''}
    ${f?button('trashFood',icon('trash',18)+' Supprimer du catalogue','plain bad full',f.id):''}
  </form>`,`<button form="foodForm" class="primary">${cta}</button>`,'foodBack',f?'Catalogue':'Favoris');
  if(f&&foodBasisMode==='portion'&&!isByCount(f)){
    const portion=forItem(newItem(f));
    keys.forEach(k=>setNutrient($('#foodForm').elements[k],portion[k]));
  }
  arrangeFoodForm();
  unitLabels();
}
// Proposer la fiche existante avant de demander une deuxième saisie.
function showFoodMatch(name){
  const box=$('#matchingFood'),q=norm(name);
  const f=!editFoodId&&q&&allFoods().find(x=>norm(x.name)===q);
  box.hidden=!f;
  if(!f){box.replaceChildren();return}
  const saved=inMyFoods(f),item=newItem(f),values=forItem(item);
  const label=foodOrigin==='choose'?(saved?'Choisir la quantité':'Ajouter aux favoris et continuer'):
    saved?'Voir dans les favoris':'Ajouter cette fiche aux favoris';
  box.innerHTML=`<strong>${esc(f.name)} · ${saved?'déjà dans les favoris':'dans le catalogue'}</strong>
    <p>${esc(measureText(item))} · ${fmt(values.calories,0)} kcal</p>${chips(values)}
    ${button('reuseFood',icon('star',17)+label,'secondary full',f.id)}
    <p>Pour créer une autre fiche, précise la marque dans le nom.</p>`;
}
function reuseFood(id){
  const f=getFood(id);
  if(!f||editFoodId||modal!=='editFood')return;
  const saved=inMyFoods(f);
  if(!saved&&!commit(pinPatch(f,true)))return;
  if(foodOrigin==='choose'){
    draft.query='';draft.filter='Favoris';savedScroll=0;openPortion(id);return;
  }
  closeSheet();showFavorites(f.name);
  if(!saved)notice('Ajouté aux favoris');
}
function backFromFood(){
  if(foodOrigin==='manage')manage();
  else if(foodOrigin==='choose')choose();
  else closeSheet();
}
function arrangeFoodForm(){
  const labels=foodBasisMode==='label';
  document.querySelectorAll('.foodSource button').forEach(b=>{
    const active=b.dataset.v===foodBasisMode;
    b.setAttribute('aria-pressed',String(active));b.classList.toggle('selected',active);
  });
  const a=$('#foodMeasures'),b=$('#foodMacros');
  if(labels)a.before(b);else b.before(a);
}
function defaultMeasure(){
  const first=$('.foodUnit');
  return {label:$('[name=label]',first).value.trim()||'portion',weight:number($('[name=size]',first).value)};
}
function formNutrition(){
  return keys.map(k=>{
    const input=$('#foodForm').elements[k];
    return number(input.dataset.exact??input.value);
  });
}
function setNutrient(input,value){
  // Garder la précision du calcul même si l'affichage a été arrondi.
  input.dataset.exact=String(value);
  input.value=decimalText(Number(value.toFixed(5)));
}
function switchFoodSource(next){
  if(foodBasisMode===next)return;
  const {weight}=defaultMeasure(),values=formNutrition();
  const inputs=keys.map(k=>$('#foodForm').elements[k]);
  const hasInput=inputs.some(el=>el.value.trim());
  if(hasInput&&!(weight>0&&weight<=10000)){
    const label=$('#foodBasis').value==='g'?'le poids':'le volume';
    $('.foodUnit [name=size]').focus();
    notice('Indique '+label+' d’une portion pour convertir les valeurs.');return;
  }
  if(inputs.some((el,i)=>el.value.trim()&&(!Number.isFinite(values[i])||values[i]<0))){
    notice('Vérifie les valeurs avant de les convertir.');return;
  }
  // Ne jamais réinterpréter silencieusement les chiffres déjà saisis.
  if(hasInput){
    const scale=next==='label'?100/weight:weight/100;
    inputs.forEach((el,i)=>{
      if(el.value.trim())setNutrient(el,values[i]*scale);
    });
  }
  foodBasisMode=next;arrangeFoodForm();updateFoodPreview(hasInput);
}
function updateFoodPreview(converted=false){
  const {weight,label}=defaultMeasure(),unit=$('#foodBasis').value;
  const byLabel=foodBasisMode==='label',known=weight>0&&weight<=10000;
  const optional=!byLabel&&document.querySelectorAll('.foodUnit').length===1;
  const title=portionName(label)+(known?' · '+fmt(weight,3)+' '+unit:'');
  $('#editError').textContent='';
  $('.foodSource [data-v=label]').textContent='100 '+unit;
  $('#basisTitle').textContent=(unit==='g'?'Poids':'Volume')+' ('+unit+')';
  $('#unitHint').textContent=optional?(unit==='g'?'Poids facultatif':'Volume facultatif'):
    byLabel?'La première portion est celle proposée au journal.':'Les valeurs saisies concernent la première portion.';
  $('#nutrientTitle').textContent=(converted?'Valeurs converties pour ':'Valeurs pour ')+(byLabel?'100 '+unit:title);
  const box=$('#foodPreview'),values=formNutrition();
  box.hidden=false;
  if(byLabel&&!known){
    box.textContent='Indique '+(unit==='g'?'le poids':'le volume')+' de ta portion pour voir ses macros.';return;
  }
  if(!okValues(values)){
    if(byLabel)box.textContent='L’appli calculera les macros de ta portion à partir de l’étiquette.';
    else box.textContent='Saisis directement les calories et les macros d’une seule portion.';
    return;
  }
  const portion=Object.fromEntries(keys.map((k,i)=>[k,values[i]*(byLabel?weight/100:1)]));
  box.innerHTML=`<div class="between"><strong>${esc(title)}</strong><span class="kc">${energy(portion)}</span></div>${chips(portion)}`;
}
function normalizeFoodNutrition(values,mode,weight,unit){
  if(!okValues(values))throw Error('Vérifie les quatre valeurs nutritionnelles.');
  if(unit==='portion')return values;
  if(!(weight>0&&weight<=10000))throw Error('Précise la taille d’une portion.');
  const result=mode==='label'?values:values.map(v=>Number((v*100/weight).toFixed(10)));
  if(result[0]>1000+1e-8||result.slice(1).some(n=>n>100+1e-8)){
    throw Error(mode==='label'?'Vérifie les valeurs de l’étiquette pour 100 '+unit+'.':
      'Ces valeurs dépassent la taille de ta portion. Si tu as recopié l’étiquette, choisis « 100 '+unit+' » avant de saisir les valeurs.');
  }
  return result;
}
function saveFood(form){
  const name=form.elements.foodName.value.trim();
  if(!name)throw Error('Indique le nom de l’aliment.');
  const old=getFood(editFoodId);
  if((!old||norm(name)!==norm(old.name))&&allFoods().some(f=>norm(f.name)===norm(name)))
    throw Error('Cet aliment existe déjà. Tu peux le retrouver dans le catalogue ou préciser sa marque.');
  const rows=[...form.querySelectorAll('.foodUnit')];
  const byCount=foodBasisMode==='portion'&&rows.length===1&&!$('[name=size]',rows[0]).value.trim();
  const unit=byCount?'portion':form.elements.unit.value;
  const units=rows.map(row=>[$('[name=label]',row).value.trim()||(rows.length===1?'portion':''),byCount?1:number($('[name=size]',row).value)]);
  if(rows.length===1&&!(units[0][1]>0&&units[0][1]<=10000))
    throw Error('Indique '+(unit==='g'?'le poids en grammes':'le volume en millilitres')+' d’une seule portion.');
  if(!units.length||units.some(([text,n])=>!text||!(n>0&&n<=10000))||new Set(units.map(([label])=>norm(label))).size!==units.length)
    throw Error('Vérifie les portions. Indique un nom distinct et une taille positive pour chacune.');
  const nutrition=normalizeFoodNutrition(formNutrition(),foodBasisMode,units[0][1],unit);
  const id=editFoodId||'u-'+idGen(),base=originalFood(id),changes={units:{...data.units}};
  delete changes.units[id];
  const f={...base,id,name,unit,nutrition,units,category:base?.category||'Mes aliments'};
  if(foodBasisMode==='portion'&&!byCount)f.perPortion=true;
  if(base)changes.edits={...data.edits,[id]:f};
  else{
    if(old?.favorite===false)f.favorite=false;
    changes.custom=[...data.custom.filter(c=>c.id!==id),f];
  }
  if(!commit(changes))return;
  if(page==='favorites')render();
  if(foodOrigin==='choose'){
    draft.query='';draft.filter='Favoris';savedScroll=0;openPortion(id);return;
  }
  if(!editFoodId){closeSheet();showFavorites()}
  else backFromFood();
  notice(editFoodId?'Aliment modifié':'Ajouté aux favoris');
}
