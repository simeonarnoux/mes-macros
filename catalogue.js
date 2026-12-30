'use strict';
// Les fiches d'origine ne changent jamais. La corbeille et les remplacements
// n'affectent ni les mesures des recettes ni les repas du journal.
function allFoods(inBin=false){
  const removed=new Set(data.removed);
  return [...data.custom,...ALIMENTS.map(f=>data.edits[f.id]||f)].filter(f=>removed.has(f.id)===inBin);
}
function originalFood(id){return ALIMENTS.find(f=>f.id===id)}
function showBin(){
  const list=allFoods(true).sort((a,b)=>collator.compare(a.name,b.name));
  const rows=list.map(f=>`<div class="managed">
    <strong class="grow">${esc(f.name)}</strong>
    ${button('restoreFood','Restaurer','plain',f.id,'aria-label="Restaurer '+esc(f.name)+'"')}
    ${f.id.startsWith('u-')?mini('purgeFood','trash','Supprimer définitivement '+f.name,f.id,'remove'):''}
    </div>`).join('');
  show('bin','Corbeille',rows||'<p>La corbeille est vide.</p>','','','Ma cuisine');
}
async function moveFood(id,remove){
  const food=allFoods(!remove).find(f=>f.id===id);
  if(!food)return;
  if(!remove&&allFoods().some(f=>norm(f.name)===norm(food.name))){
    notice('Une fiche du même nom existe déjà. Renomme-la avant de restaurer celle-ci.');return;
  }
  const removed=remove?[...data.removed,id]:data.removed.filter(x=>x!==id);
  if(!await commit({removed}))return;
  if(modal==='editFood')closeSheet();
  render();if(modal==='bin')showBin();
  if(remove)notice(food.name+' dans la corbeille',()=>moveFood(id,false));
  else notice('Aliment restauré');
}
function purgeFood(id){
  const f=data.custom.find(x=>x.id===id);
  if(!f||!data.removed.includes(id))return;
  confirmDialog('Supprimer définitivement ?',`La fiche « ${f.name} » sera effacée. Les repas et les recettes conserveront leurs valeurs.`,'Supprimer',async()=>{
    const units={...data.units};delete units[id];
    if(await commit({units,custom:data.custom.filter(x=>x.id!==id),removed:data.removed.filter(x=>x!==id)})){
      render();showBin();notice('Fiche supprimée définitivement');
    }
  },showBin);
}
function resetFood(){
  const id=editFoodId;
  if(!originalFood(id))return;
  confirmDialog('Rétablir la fiche d’origine ?','Les repas et les recettes resteront inchangés.','Rétablir',async()=>{
    const units={...data.units},edits={...data.edits};
    delete units[id];delete edits[id];
    if(await commit({units,edits})){
      render();backFromFood();notice('Fiche d’origine rétablie');
    }
  },()=>editFood(id,foodOrigin));
}
