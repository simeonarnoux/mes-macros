'use strict';
// Les lignes du catalogue portent une base explicite pour les distinguer
// des anciennes lignes du journal, déjà calculées pour le repas consommé.
const foodExample='/aliments\nMon pain de mie;100g;279;7,1;50,4;4,4;tranche;20';
const foodPrompt=[
  'Prépare un import pour le catalogue de mon appli Mes Macros. Recherche les valeurs de chaque aliment pour 100 g ou 100 ml. Privilégie l’étiquette ou le fabricant pour les marques, puis la table Ciqual pour les aliments génériques. Distingue cru et cuit. Si une information essentielle manque, demande-la ou signale le produit à part sans inventer de chiffres.',
  'Donne un seul bloc de texte à copier. Première ligne /aliments puis une ligne par aliment au format suivant.',
  'Nom;100g;kcal;protéines;glucides;lipides;portion;taille',
  'Pour une boisson, utilise 100ml. Les trois macros sont en grammes. Écris seulement des nombres dans les champs numériques. Mets la marque et la préparation dans le nom si utiles. Indique une portion pratique au singulier (pot, bol, tranche…) et sa taille en g ou ml, selon la base. Pour plusieurs portions, ajoute des paires ;portion;taille sur la même ligne. Garde les sources et les précisions sur les portions estimées hors du bloc.',
  'Voici mes aliments'
].join('\n')+'\n';
let foodBatch=null;
function foodLines(text){
  return String(text).split(/\r\n?|\n|\u2028/).map((s,i)=>({
    line:i+1,text:s.trim().replace(/^(?:[-*•]\s+)/,'')
  })).filter(x=>x.text&&!/^```(?:\w+)?$/.test(x.text));
}
const isFoodCommand=t=>/^\/aliments\s*$/i.test(t);
function isFoodList(text){
  const first=foodLines(text)[0]?.text;
  return !!first&&(isFoodCommand(first)||/^[^;\t]+[;\t]\s*100\s*(?:g|ml)\s*[;\t]/i.test(first));
}
function parseFoodList(raw){
  const lines=foodLines(raw);
  if(lines.length&&isFoodCommand(lines[0].text))lines.shift();
  if(!lines.length)throw Error('Colle au moins un aliment avec ses valeurs pour 100 g ou 100 ml.');
  if(lines.length>500||raw.length>250000)throw Error('Divise la liste en blocs de 500 lignes maximum.');
  const result=[],names=new Map();
  for(const {text,line} of lines){
    const fail=reason=>{throw Error('Ligne '+line+' · '+reason)};
    const fields=text.split(/[;\t]/).map(s=>s.trim());
    if(fields.at(-1)==='')fields.pop();
    const [name,base,kcal,p,g,l,...rest]=fields;
    const key=norm(name);
    if(!key||name.length>80)fail('Vérifie le nom de l’aliment (80 caractères maximum).');
    const unit=/^100\s*(g|ml)$/i.exec(base)?.[1].toLowerCase();
    if(!unit)fail('Indique 100g ou 100ml juste après le nom. Pour un repas déjà calculé, utilise l’import du journal.');
    const decimal=(s,max,reason)=>{
      if(!/^(?:\d+(?:[.,]\d+)?|[.,]\d+)$/.test(s)||!(number(s)>=0&&number(s)<=max))fail(reason);
      return number(s);
    };
    const nutrition=[kcal,p,g,l].map((s,i)=>decimal(s,i?100:1000,'Vérifie les '+labels[i].toLowerCase()+' pour 100 '+unit+'.'));
    if(rest.length%2)fail('Chaque portion doit avoir une taille. Par exemple, écris bol;180.');
    const units=[],seen=new Set();
    for(let i=0;i<rest.length;i+=2){
      const label=rest[i],labelKey=norm(label);
      if(!labelKey||label.length>45||seen.has(labelKey))fail('Utilise un nom différent pour chaque portion.');
      seen.add(labelKey);
      const size=rest[i+1].replace(new RegExp('\\s*'+unit+'$','i'),'').trim();
      const weight=decimal(size,10000,'Vérifie la taille de la portion en '+unit+'.');
      if(weight<=0)fail('La taille de la portion doit être positive.');
      units.push([label,weight]);
    }
    if(!units.length)units.push(['portion',100]);
    const entry={name,unit,nutrition,units,category:'Mes aliments'};
    if(names.has(key)){
      const previous=names.get(key);
      if(JSON.stringify([previous.unit,previous.nutrition,previous.units])!==JSON.stringify([unit,nutrition,units]))
        fail('Deux fiches différentes portent le nom « '+name+' ». Précise la marque ou corrige la ligne.');
      continue;
    }
    names.set(key,entry);result.push(entry);
  }
  return result;
}
// Une fiche existante ne doit jamais être modifiée par un second collage.
function classifyFoods(foods){
  const active=new Map();
  for(const f of allFoods())if(!active.has(norm(f.name)))active.set(norm(f.name),f);
  const bin=new Set(allFoods(true).map(f=>norm(f.name)));
  return foods.map(food=>{
    const key=norm(food.name),current=active.get(key);
    if(current){
      if(inMyFoods(current))return {food,reason:'Déjà dans les favoris',selected:false};
      // Si la portion demandée existe déjà, la proposer en premier sans
      // toucher aux mesures et aux fiches personnalisées.
      const [label,weight]=food.units[0];
      const preferred=!data.units[current.id]&&!data.edits[current.id]&&
        food.unit===(current.unit||'g')&&current.units.some(([l,w])=>l===label&&w===weight)&&
        current.units[0][0]!==label?{label,weight}:null;
      const serving=preferred||newItem(current);
      const units=[[serving.label,serving.weight],...current.units.filter(u=>u[0]!==serving.label)];
      return {food:{...current,unit:current.unit||'g',units},link:current.id,preferred,reason:'',selected:true};
    }
    const reason=bin.has(key)?'Dans la corbeille':'';
    return {food,reason,selected:!reason};
  });
}
function storeFoodList(foods){
  const fresh=classifyFoods(foods).filter(x=>!x.reason);
  if(!fresh.length)return 0;
  const custom=data.custom.slice(),savedFoods=data.savedFoods.slice(),units={...data.units};
  for(const {food,link,preferred} of fresh){
    if(link&&link.startsWith('u-')){
      const i=custom.findIndex(f=>f.id===link);
      custom[i]={...custom[i],favorite:true};
    }
    else if(link)savedFoods.push(link);
    else custom.push({...food,id:'u-'+idGen()});
    if(preferred)units[link]=preferred;
  }
  return commit({custom,savedFoods,units})?fresh.length:0;
}
function startFoodImport(source='settings'){
  if(source==='manage')foodScroll=$('.sheetBody').scrollTop;
  const raw=source==='journal'?$('#paste').value:'';
  foodBatch={source,raw,rows:[]};
  if(source==='journal'&&isFoodList(raw))checkFoodList(raw);
  else foodPasteView();
}
function backFromFoodImport(){
  const {source,raw}=foodBatch;
  foodBatch=null;
  if(source==='manage')manage();
  else if(source==='journal'){draft.raw=raw;pasteView()}
  else closeSheet();
}
function foodPasteView(error=''){
  show('foodPaste','Importer une liste',`
    <p class="importIntro">Ces aliments rejoindront tes favoris. Ton journal reste inchangé.</p>
    <div class="row between pasteToolbar"><label for="foodPaste">Ta liste</label>
      ${navigator.clipboard?.readText?button('readFoodClipboard',icon('clipboard',17)+' Coller','plain'):''}</div>
    <textarea id="foodPaste" rows="6" aria-describedby="foodError" placeholder="${esc(foodExample)}" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false">${esc(foodBatch.raw)}</textarea>
    <p id="foodError" role="alert">${esc(error)}</p>
    <section class="promptBox">
      <h3>Pour ta prochaine liste</h3>
      <p>Copie la consigne dans ChatGPT et ajoute les noms de tes aliments à la suite.</p>
      ${button('copyFoodPrompt',icon('copy',17)+' Copier la consigne','secondary full')}
      <textarea id="promptFallback" aria-label="Consigne à copier" rows="5" readonly hidden>${esc(foodPrompt)}</textarea>
    </section>
    <details class="foodFormat"><summary>Format et exemple</summary>
      <p>Une ligne par aliment. Les quatre valeurs sont données pour 100 g ou 100 ml. La taille d’une portion est en g ou en ml.</p>
      <pre>Nom;100g;kcal;protéines;glucides;lipides;portion;taille</pre>
      <p>Exemple avec une tranche de 20 g</p>
      <pre>${esc(foodExample)}</pre>
      <p>Tu peux ajouter une deuxième portion à la fin de la ligne avec <code>;grande tranche;35</code>.</p>
    </details>`,button('checkFoodList','Vérifier la liste '+icon('right',17),'primary'),'backFromFoodImport','Favoris');
}
async function pasteFoodClipboard(){
  const input=$('#foodPaste'),before=input.value;
  try{
    const text=await navigator.clipboard.readText();
    if(!input.isConnected||input.value!==before)return;
    if(!text.trim())throw Error();
    input.value=text;foodBatch.raw=text;$('#foodError').textContent='';
  }catch{
    if(input.isConnected){input.focus();$('#foodError').textContent='Appuie longtemps dans le champ et choisis « Coller ».'}
  }
}
async function copyFoodPrompt(){
  const field=$('#promptFallback');
  try{
    await navigator.clipboard.writeText(foodPrompt);
    if(field.isConnected)notice('Consigne copiée');
  }catch{
    if(field.isConnected){
      field.hidden=false;field.focus();field.select();
      field.setSelectionRange(0,field.value.length);
      notice('Utilise « Copier » sur le texte sélectionné.');
    }
  }
}
function checkFoodList(raw){
  foodBatch.raw=raw;
  try{foodBatch.rows=classifyFoods(parseFoodList(raw))}
  catch(e){
    if(modal!=='foodPaste')foodPasteView(e.message);
    else{
      const info=$('#foodError');info.textContent=e.message;
      info.scrollIntoView({block:'nearest'});
    }
    return;
  }
  foodReview();
}
function foodReview(){
  const rows=foodBatch.rows,available=rows.filter(x=>!x.reason),skipped=rows.filter(x=>x.reason);
  const items=available.map(({food:f,selected,link},i)=>{
    const [portion,size]=f.units[0];
    const preview=forItem({weight:size,qty:1,unit:f.unit,nutrition:f.nutrition});
    const label=isByCount(f)?portionName(portion):portionName(portion)+' · '+fmt(size,3)+' '+f.unit;
    const others=f.units.slice(1).map(([name,weight])=>esc(name)+' · '+fmt(weight,2)+' '+f.unit);
    return `<label class="foodPreview">
      <input type="checkbox" data-batch="${i}" aria-label="Ajouter ${esc(f.name)}" ${selected?'checked':''}>
      <span class="grow"><strong>${esc(f.name)}</strong>
        <span class="importPortion">${esc(label)}</span>
        ${chips(preview)}
        ${others.length?`<span class="importPortion">${others.join(' / ')}</span>`:''}
        ${link?'<span class="linkedFood">Fiche du catalogue conservée</span>':''}
      </span>
      <span class="importServing">${energy(preview)}</span>
    </label>`;
  }).join('');
  const skippedText=skipped.length?`<section class="importSkipped">
    <h3>${skipped.length===1?'Une fiche ignorée':skipped.length+' fiches ignorées'}</h3>
    <p>Les fiches existantes restent intactes. Tu peux préciser une marque pour créer une autre fiche.</p>
    ${skipped.map(x=>`<div><strong>${esc(x.food.name)}</strong><span>${x.reason}</span></div>`).join('')}
  </section>`:'';
  show('foodReview','Vérifie tes aliments',`
    ${available.length?'<p>Les aliments cochés rejoindront tes favoris. Les calories et les macros correspondent à la première portion de chaque fiche.</p>':''}
    ${items}${skippedText}
    ${available.length?button('backFoodPaste',icon('edit',16)+' Corriger la liste','plain full'):''}`,
    available.length?button('saveFoodList','','primary'):button('backFoodPaste','Modifier la liste','primary'),
    'backFoodPaste','Favoris');
  updateFoodSelection();
}
function updateFoodSelection(){
  const save=$('[data-go="saveFoodList"]');if(!save)return;
  const n=foodBatch.rows.filter(x=>x.selected&&!x.reason).length;
  save.disabled=!n;
  save.textContent=n?'Ajouter '+n+' aliment'+(n>1?'s':''):'Sélectionne un aliment';
}
function saveFoodList(){
  if(!foodBatch||modal!=='foodReview')return;
  const foods=foodBatch.rows.filter(r=>r.selected&&!r.reason).map(r=>r.food);
  if(!foods.length)return;
  const count=storeFoodList(foods);
  if(!count)return;
  const source=foodBatch.source;
  foodBatch=null;
  if(source==='journal'){
    draft.raw='';draft.filter='Favoris';draft.query='';savedScroll=0;
    render();choose();
  }else{
    closeSheet();showFavorites();
  }
  notice(count===1?'Aliment enregistré':count+' aliments enregistrés');
}
