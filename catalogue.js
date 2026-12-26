'use strict';
// Le catalogue de référence n'est jamais réécrit. Les substitutions sont locales.
function allFoods(inBin=false){
  const removed=new Set(data.removed);
  return [...data.custom,...ALIMENTS.map(f=>data.edits[f.id]||f)].filter(f=>removed.has(f.id)===inBin);
}
function originalFood(id){return ALIMENTS.find(f=>f.id===id)}
let foodPage='all',foodQuery='',foodScroll=0;
function manage(reset=false){
  if(reset){foodQuery='';foodPage='all';foodScroll=0}
  draft=null;
  const pages=[['all','Catalogue'],['modified','Modifiés'],['journal','Journal'],['bin','Corbeille']];
  show('manage','Catalogue',`<div class="searchArea"><label class="search">${icon('search')}<input type="search" id="manageSearch" aria-label="Rechercher dans le catalogue" placeholder="Rechercher…" value="${esc(foodQuery)}"></label>
    <div class="filters">${pages.map(([id,label])=>button('foodPage',label,id===foodPage?'chosen':'',id)).join('')}</div></div>
    <div id="manageList"></div>`,button('startFoodImport',icon('clipboard',17)+' Importer','secondary','manage')+
      button('createFood',icon('plus',17)+' Créer un aliment','primary'),page==='favorites'?'catalogBack':'','Ma cuisine');
  managerList();
  const chosen=$('.filters .chosen');
  $('.filters').scrollLeft=Math.max(0,chosen.offsetLeft-120);
  $('.sheetBody').scrollTop=foodScroll;
}
function managerList(){
  const q=norm(foodQuery);
  let rows=[],caption='';
  if(foodPage==='journal'){
    caption='Repas du journal';
    for(const d of Object.keys(data.days).sort().reverse()){
      lines(d).forEach((r,i)=>{
        if(q&&!norm([r.nom,...(r.items||[]).map(it=>it.name)].join(' ')).includes(q))return;
        const sub=dateFormat(d,{day:'numeric',month:'short',year:'numeric'})+' '+(r.heure||'');
        rows.push(`<div class="managed">${button('editRecord',`<span class="grow"><strong>${esc(r.nom)}</strong><span class="sub">${esc(sub)}</span></span><span class="kc">${energy(r)}</span>${icon('edit',17)}`,'row food',d+'|'+i)}${recordTrash(r,d,i)}</div>`);
      });
    }
  }else{
    const bin=foodPage==='bin';
    const list=allFoods(bin).filter(f=>(!q||matchesFood(f,q)||norm(f.name).includes(q))&&
      (bin||foodPage==='all'||data.edits[f.id]||data.units[f.id]));
    list.sort((a,b)=>a.name.localeCompare(b.name,'fr'));
    caption=`${list.length} aliment${list.length>1?'s':''}`;
    rows=list.map(f=>{
      const item=newItem(f);
      const info=`${foodBadge(f)}<span class="grow"><strong>${esc(f.name)}</strong>
      <span class="sub">${esc(measureText(item))} · ${fmt(forItem(item).calories,0)} kcal</span></span>`;
      if(bin)return `<div class="managed"><div class="row food">${info}</div>
        ${button('restoreFood','Restaurer','plain',f.id,'aria-label="Restaurer '+esc(f.name)+'"')}
        ${f.id.startsWith('u-')?mini('purgeFood','trash','Supprimer définitivement '+f.name,f.id,'remove'):''}</div>`;
      const remove=mini('trashFood','trash','Supprimer '+f.name+' du catalogue',f.id,'remove');
      return `<div class="managed">${button('editFood',info+icon('edit',17),'row food',f.id)}${starControl(f,true)}${remove}</div>`;
    });
  }
  const empty=foodPage==='bin'&&!q?'La corbeille est vide.':'Aucun élément ici.';
  $('#manageList').innerHTML=`<div class="eyebrow resultsTitle">${esc(caption)}</div>${rows.join('')||'<p class="noResults">'+empty+'</p>'}`;
  updateFoodCount();
}
function updateFoodCount(){
  const count=$('#foodCount');
  if(count)count.textContent=allFoods().length;
}
// Les fiches retirées sont exclues des prochains ajouts. Les entrées du
// journal, les recettes et les favoris conservent leurs propres valeurs.
function moveFood(id,remove){
  const f=allFoods(!remove).find(x=>x.id===id);
  if(!f)return;
  const removed=remove?[...data.removed,id]:data.removed.filter(x=>x!==id);
  if(!commit({removed}))return;
  if(page==='favorites')render();
  if(modal==='manage')managerList();
  else if(modal==='editFood')backFromFood();
  else if(modal==='portion'&&editor.back==='') { closeSheet();render() }
  else if(modal==='portion'||modal==='choose'){
    draft.filter='Suggestions';draft.query='';savedScroll=0;
    render();choose();
  }else if(page==='settings')updateFoodCount();
  else if(page!=='favorites')render();
  if(remove)notice(f.name+' retiré du catalogue',()=>moveFood(id,false));
  else notice('Aliment restauré');
}
function purgeFood(id){
  const f=data.custom.find(x=>x.id===id);
  if(!f||!data.removed.includes(id))return;
  foodScroll=$('.sheetBody').scrollTop;
  confirmDialog('Supprimer définitivement ?',`La fiche « ${f.name} » sera effacée. Les repas, favoris et recettes déjà enregistrés garderont leurs valeurs.`,'Supprimer',()=>{
    const units={...data.units};delete units[id];
    if(commit({units,custom:data.custom.filter(x=>x.id!==id),removed:data.removed.filter(x=>x!==id)})){
      if(page==='favorites')render();manage();notice('Fiche supprimée définitivement');
    }
  },()=>manage());
}
function resetFood(){
  const id=editFoodId;
  if(!originalFood(id))return;
  confirmDialog('Rétablir la fiche d’origine ?','Les repas, favoris et recettes déjà enregistrés resteront inchangés.','Rétablir',()=>{
    const units={...data.units},edits={...data.edits};
    delete units[id];delete edits[id];
    if(commit({units,edits})){
      if(page==='favorites')render();backFromFood();notice('Fiche d’origine rétablie');
    }
  },()=>editFood(id,foodOrigin));
}
function editRecord(ref){
  const [d,i]=ref.split('|');
  const r=lines(d)[Number(i)];
  if(!r)return;
  foodScroll=$('.sheetBody').scrollTop;
  startDraft(r,Number(i));
  draft.d=d;
  draft.fromManager=true;
  if(draft.items.length)recap();else manualView();
}
