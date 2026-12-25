'use strict';
// Le catalogue de référence n'est jamais réécrit. Les substitutions sont locales.
function allFoods(){
  return [...data.custom,...ALIMENTS.map(f=>data.edits[f.id]||f)];
}
function originalFood(id){return ALIMENTS.find(f=>f.id===id)}
let foodPage='all',foodQuery='',foodScroll=0,editFoodId='';
function manage(reset=false){
  if(reset){foodQuery='';foodPage='all';foodScroll=0}
  draft=null;
  const pages=[['all','Catalogue'],['mine','Personnels'],['modified','Modifiés'],['journal','Journal'],['stars','Favoris']];
  show('manage','Mes aliments',`<div class="searchArea"><label class="search">${icon('search')}<input type="search" id="manageSearch" aria-label="Rechercher dans mes aliments" placeholder="Rechercher…" value="${esc(foodQuery)}"></label>
    <div class="filters">${pages.map(([id,label])=>button('foodPage',label,id===foodPage?'chosen':'',id)).join('')}</div></div>
    <div id="manageList"></div>`,button('createFood',icon('plus',17)+' Créer un aliment','primary'),'','Réglages');
  managerList();
  const chosen=$('.filters .chosen');
  $('.filters').scrollLeft=Math.max(0,chosen.offsetLeft-120);
  $('.sheetBody').scrollTop=foodScroll;
}
function managerList(){
  const q=norm(foodQuery);
  let rows=[],caption='';
  if(['stars','journal'].includes(foodPage)){
    const star=foodPage==='stars';
    caption=star?'Modifier un favori':'Modifier uniquement le repas choisi';
    const list=star?['star']:Object.keys(data.days).sort().reverse();
    for(const d of list){
      (star?data.stars:lines(d)).forEach((r,i)=>{
        if(q&&!norm([r.nom,...(r.items||[]).map(it=>it.name)].join(' ')).includes(q))return;
        const sub=star?'Favori':dateFormat(d,{day:'numeric',month:'short',year:'numeric'})+' '+(r.heure||'');
        rows.push(button('editRecord',`<span class="grow"><strong>${esc(r.nom)}</strong><span class="sub">${esc(sub)}</span></span><span class="kc">${energy(r)}</span>${icon('edit',17)}`,'row food',d+'|'+i));
      });
    }
  }else{
    const list=allFoods().filter(f=>(!q||matchesFood(f,q)||norm(f.name).includes(q))&&
      (foodPage==='all'||(foodPage==='mine'?f.id.startsWith('u-'):data.edits[f.id]||data.units[f.id])));
    list.sort((a,b)=>a.name.localeCompare(b.name,'fr'));
    caption=`${list.length} aliment${list.length>1?'s':''}`;
    rows=list.map(f=>{
      const tag=f.id.startsWith('u-')?'Personnel':data.edits[f.id]||data.units[f.id]?'Personnalisé':'';
      return button('editFood',`${foodBadge(f)}<span class="grow"><strong>${esc(f.name)}</strong>
      <span class="sub">${tag?tag+' · ':''}${fmt(f.nutrition[0],1)} kcal / 100 ${f.unit||'g'}</span></span>${icon('edit',18)}`,'row food',f.id);
    });
  }
  $('#manageList').innerHTML=`<div class="eyebrow resultsTitle">${esc(caption)}</div>${rows.join('')||'<p class="noResults">Aucun élément ici.</p>'}`;
}
function foodUnitRow([label,weight]){
  return `<div class="row foodUnit"><input required type="text" name="label" aria-label="Nom de la portion" maxlength="45" placeholder="Ex. bol" value="${esc(label)}">
    <input required type="text" name="size" inputmode="decimal" aria-label="Poids ou volume" placeholder="Ex. 150" value="${esc(String(weight).replace('.',','))}">
    ${mini('dropUnit','trash','Retirer la portion','','remove')}</div>`;
}
function unitLabels(){
  const all=document.querySelectorAll('.foodUnit');
  all.forEach((row,i)=>{
    const rm=$('button',row);rm.disabled=all.length===1;rm.dataset.v=i;
    $('input[name=label]',row).setAttribute('aria-label','Nom de la portion '+(i+1));
    $('input[name=size]',row).setAttribute('aria-label','Poids ou volume de la portion '+(i+1));
    rm.setAttribute('aria-label','Retirer la portion '+(i+1));
  });
}
function editFood(id){
  foodScroll=$('.sheetBody').scrollTop;editFoodId=id;
  const f=getFood(id),unit=f?.unit||'g',special=data.units[id];
  const units=f?clone(f.units):[['','']];
  if(special){
    const i=units.findIndex(u=>u[0]===special.label);
    if(i>=0){units.splice(i,1);units.unshift([special.label,special.weight])}
  }
  const values=f?Object.fromEntries(keys.map((k,i)=>[k,String(f.nutrition[i]).replace('.',',')])):{};
  const reset=!!originalFood(id)&&(!!data.edits[id]||!!special);
  show('editFood',f?'Modifier l’aliment':'Nouvel aliment',`<form class="fieldForm" id="foodForm">
    <label>Nom de l’aliment<input required name="foodName" maxlength="80" placeholder="Nom" value="${esc(f?.name||'')}"></label>
    <label>Valeurs nutritionnelles<select name="unit" id="foodBasis"><option value="g" ${unit==='g'?'selected':''}>Pour 100 g</option><option value="ml" ${unit==='ml'?'selected':''}>Pour 100 ml</option></select></label>
    ${inputGrid(values,true)}
    <div><h3>Mes portions</h3><span class="sub">La première sera proposée par défaut.</span></div>
    <div><div class="portionLabels"><span>Portion</span><span id="basisTitle">Quantité (${unit})</span></div>
      <div id="foodUnits">${units.map(foodUnitRow).join('')}</div>${button('moreUnit',icon('plus',18)+' Ajouter une portion','plain full')}</div>
    <p>Cette fiche servira aux prochains ajouts. Les repas, favoris et recettes déjà enregistrés gardent leurs valeurs.</p>
    ${reset?button('undoFood','Rétablir la fiche d’origine','plain full'):''}
    ${id?.startsWith('u-')?button('removeFood',icon('trash',18)+' Supprimer cet aliment','plain bad full'):''}
    </form>`,'<button form="foodForm" class="primary">Enregistrer l’aliment</button>','manageBack','Mes aliments');
  unitLabels();
}
function saveFood(form){
  const name=form.elements.foodName.value.trim(),unit=form.elements.unit.value;
  if(!name)throw Error('Indique le nom de l’aliment.');
  const nutrition=keys.map(k=>number(form.elements[k].value));
  if(!okValues(nutrition)||nutrition[0]>1000||nutrition.slice(1).some(n=>n>100))
    throw Error('Vérifie les valeurs pour 100 '+unit+'.');
  const units=[...form.querySelectorAll('.foodUnit')].map(row=>[$('input[name=label]',row).value.trim(),number($('input[name=size]',row).value)]);
  if(!units.length||units.some(([text,n])=>!text||!(n>0&&n<=10000))||new Set(units.map(([label])=>norm(label))).size!==units.length)
    throw Error('Chaque portion doit avoir un nom différent et une quantité positive.');
  const id=editFoodId||'u-'+idGen(),base=originalFood(id),changes={units:{...data.units}};
  delete changes.units[id];
  const f={...base,id,name,unit,nutrition,units,category:base?.category||'Mes aliments'};
  if(base)changes.edits={...data.edits,[id]:f};
  else changes.custom=[...data.custom.filter(c=>c.id!==id),f];
  if(commit(changes)){
    if(!editFoodId){foodPage='mine';foodQuery='';foodScroll=0}
    manage();notice('Aliment enregistré');
  }
}
function eraseFood(){
  const id=editFoodId,base=originalFood(id);
  confirmDialog(base?'Rétablir la fiche d’origine ?':'Supprimer l’aliment ?','Les repas, favoris et recettes déjà enregistrés resteront inchangés.',base?'Rétablir':'Supprimer',()=>{
    const units={...data.units},edits={...data.edits};
    delete units[id];delete edits[id];
    if(commit({units,edits,custom:data.custom.filter(f=>f.id!==id)})){
      manage();notice(base?'Fiche d’origine rétablie':'Aliment supprimé');
    }
  },()=>editFood(id));
}
function editRecord(ref){
  const [d,i]=ref.split('|'),star=d==='star';
  const r=(star?data.stars:lines(d))[Number(i)];
  if(!r)return;
  foodScroll=$('.sheetBody').scrollTop;
  startDraft(r,Number(i),star);
  if(!star)draft.d=d;
  draft.fromManager=true;
  if(draft.items.length)recap();else manualView();
}
