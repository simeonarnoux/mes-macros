'use strict';
// Une ligne porte les macros de la quantité indiquée, jamais celles d'une
// autre base. Les conversions g/ml servent uniquement aux portions futures.
const mealExample='/plat;Tartines;2\nPain de mie;50g;132;4;24;2\nConfiture;20g;50;0;12;0';
const foodPrompt=[
  'Prépare un seul bloc à coller dans Mes Macros V4 pour ce que je vais te décrire.',
  'Commence par /plat;Nom du plat;nombre de parts. Pour un seul repas ou un aliment, utilise 1 part. Si je donne le poids final mesuré après cuisson, ajoute-le en dernier champ, par exemple ;600g. Ne le déduis pas du poids des ingrédients.',
  'Pour chaque ingrédient du plat entier, écris une ligne au format Nom;quantité avec unité;kcal;protéines;glucides;lipides',
  'Donne les valeurs TOTALES pour la quantité écrite sur chaque ligne, en kcal et en grammes de macros. Ne calcule ni le total du plat ni les valeurs par part. Une ligne peut par exemple ressembler à Pain de mie;50g;132;4;24;2',
  'Utilise les quantités réelles (g, ml, cl, kg, L ou 2 tranches, 1 pot, etc.). Si une portion a un poids connu, tu peux préciser son nom après les macros, par exemple Whey;32g;121;23;4,8;1,1;shaker.',
  'Pour une simple liste à conserver, utilise /plat;Ma liste;1. Je choisirai quoi enregistrer dans l’appli.',
  'Distingue cru et cuit. Utilise mes étiquettes en priorité, sinon une source fiable. Précise les hypothèses, les estimations et les sources hors du bloc. Demande-moi les précisions indispensables avant de calculer.',
  'Voici ce que je veux ajouter'
].join('\n')+'\n';
let foodBatch=null;
function foodLines(text){
  return String(text).split(/\r\n?|\n|\u2028/).map((s,i)=>({
    line:i+1,text:s.trim().replace(/^(?:[-*•]\s+)/,'')
  })).filter(x=>x.text&&!/^```(?:\w+)?$/.test(x.text));
}
const isFoodCommand=t=>/^\/aliments\s*$/i.test(t);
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
    if(!unit)fail('Indique 100g ou 100ml juste après le nom. Pour des quantités réelles, commence par « /plat;Nom;1 ».');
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
function readQuantity(raw){
  const m=/^(\d+(?:[.,]\d+)?|[.,]\d+)\s*([^\d;]*)$/u.exec(raw.trim());
  if(!m)throw Error('Indique une quantité, par exemple 130 g, 5 cl ou 2 tranches.');
  const amount=number(m[1]),unit=norm(m[2]);
  if(!validWeight(amount))throw Error('La quantité doit être positive.');
  const scale={g:1,gr:1,gramme:1,grammes:1,kg:1000,ml:1,cl:10,dl:100,l:1000,litre:1000,litres:1000};
  if(Object.hasOwn(scale,unit)){
    const size=round(amount*scale[unit]);
    if(size<=0||size>10000)throw Error('Vérifie le poids ou le volume de la ligne.');
    return {unit:['ml','cl','dl','l','litre','litres'].includes(unit)?'ml':'g',size};
  }
  if(amount>999||m[2].length>45||m[2]&&!unit)throw Error('Vérifie le nombre de portions et leur nom.');
  const label=m[2].trim()||'portion';
  return {unit:'portion',size:amount,label:amount>=2&&!/merguez|noix|pois|riz|jus$/i.test(label)?label.replace(/s$/i,''):label};
}
function parsePlate(raw){
  const rows=foodLines(raw);
  if(!rows.length)throw Error('Colle le texte de ton repas ou de ta recette.');
  if(rows.length>501||raw.length>250000)throw Error('Limite le bloc à 500 ingrédients.');
  const first=rows[0].text;
  if(isFoodCommand(first)||(!first.startsWith('/')&&/^[^;\t]+[;\t]\s*100\s*(g|ml)\s*[;\t]/i.test(first)&&first.split(/[;\t]/).length>=8)){
    return {list:parseFoodList(raw)};
  }
  const header=/^\/(?:plat|repas|recette)(?:[;\s]|$)/i.test(first);
  let name='',parts=1,totalWeight=null;
  if(header){
    const fields=rows.shift().text.replace(/^\/\w+\s*[;\t]?\s*/,'').split(/[;\t]/).map(s=>s.trim());
    if(fields.length>3||fields[0].length>160)throw Error('Commence par /plat;Nom du plat;8 ou /plat;Nom du plat;8;600g.');
    name=fields[0];parts=number((fields[1]||'1').replace(/\s*parts?$/i,''));
    if(!validParts(parts))throw Error('Le nombre de parts doit être un entier entre 1 et 1 000.');
    if(fields[2]){
      const weight=readQuantity(/^[\d.,]+$/.test(fields[2])?fields[2]+'g':fields[2]);
      if(weight.unit!=='g')throw Error('Le poids du plat fini doit être en grammes.');
      totalWeight=weight.size;
    }
  }
  if(!rows.length||rows.length>500)throw Error('Ajoute entre 1 et 500 ingrédients sous le nom du plat.');
  const entries=rows.map(({text,line})=>{
    try{
      const fields=text.replace(/[;\t]$/,'').split(/[;\t]/).map(s=>s.trim());
      const legacy=fields.length===5;
      if(legacy)fields.splice(1,0,'1 portion');
      const [name,quantity,...rest]=fields;
      if(!norm(name)||name.length>(legacy?300:80))throw Error('Vérifie le nom de l’ingrédient.');
      if(rest.length<4||rest.length>5||!rest.slice(0,4).every(s=>/^(?:\d+(?:[.,]\d+)?|[.,]\d+)$/.test(s)))
        throw Error('Sépare le nom, la quantité, les kcal, les protéines, les glucides et les lipides par des points-virgules.');
      const {unit,size,label}=readQuantity(quantity);
      const totals=rest.slice(0,4).map(number),title=rest[4]||label||'portion';
      if(!okValues(totals)||title.length>45)throw Error('Vérifie les valeurs et la portion.');
      const count=unit==='portion';
      const nutrition=count?totals.map(v=>v/size):normalizeFoodNutrition(totals,'portion',size,unit);
      if(!okValues(nutrition))throw Error('Vérifie les valeurs par portion.');
      return {food:{name,unit,nutrition,units:[[title,count?1:size]],category:'Mes aliments',...(!count?{perPortion:true}:{})},qty:count?size:1};
    }catch(e){throw Error('Ligne '+line+' · '+e.message)}
  });
  return {name,parts,totalWeight,entries,header};
}
function foodIndex(){
  const active=new Map();
  for(const f of allFoods())if(!active.has(norm(f.name)))active.set(norm(f.name),f);
  return {active,bin:new Set(allFoods(true).map(f=>norm(f.name)))};
}
// Les chiffres collés décrivent le repas. Une fiche existante, même si sa
// portion ou sa marque diffère, ne doit jamais être écrasée par l'import.
function applyPlate(plate){
  const {active,bin}=foodIndex(),pending=new Map();
  const items=plate.entries.map(({food,qty})=>{
    const key=norm(food.name),known=active.get(key);
    let id=known?.id;
    if(!id&&!bin.has(key)){
      const prior=pending.get(key);
      if(prior&&(prior.unit!==food.unit||prior.nutrition.some((v,i)=>Math.abs(v-food.nutrition[i])>Math.max(.5,v*.04))))
        throw Error('Deux ingrédients différents portent le nom « '+food.name+' ». Précise la marque ou l’état cru ou cuit.');
      if(!prior)pending.set(key,{...food,id:'u-'+idGen()});
      id=pending.get(key).id;
    }
    const [label,weight]=food.units[0];
    return {id:id||'meal-'+idGen(),name:food.name,label,weight,qty,unit:food.unit,nutrition:[...food.nutrition]};
  });
  const creating=draft.recipe||draft.composing;
  if(draft.recipe){draft.recipe=false;draft.composing=true;draft.fromKitchen=page==='kitchen'}
  draft.items=items;draft.pending=[...pending.values()];
  draft.name=plate.name;draft.parts=plate.parts;draft.totalWeight=plate.totalWeight;
  draft.share=null;draft.servings=1;draft.imported=true;draft.changed=false;
  draft.alsoRecipe=(creating||plate.header&&norm(plate.name)!=='ma liste'&&(items.length>1||plate.parts>1))&&!data.recipes.some(r=>norm(r.nom)===norm(plate.name));
  draft.saveIngredients=draft.pending.length>0;
  draft.query='';
}
function newIngredients(items){
  if(!draft.pending?.length)return [];
  const {active,bin}=foodIndex(),used=new Set(items.map(it=>it.id));
  const result=[];
  for(const f of draft.pending){
    if(!used.has(f.id))continue;
    const known=active.get(norm(f.name));
    if(known){
      for(const it of items)if(it.id===f.id)it.id=known.id;
    }else if(!bin.has(norm(f.name)))result.push(f);
  }
  return result;
}
function pasteView(){
  show('paste','Coller depuis ChatGPT',`
    <p>Un seul bloc pour le plat et ses ingrédients. Vérifie ta portion avant d’enregistrer.</p>
    <div class="row between pasteToolbar"><label for="paste">Ton texte</label>
      ${navigator.clipboard?.readText?button('readClipboard',icon('clipboard',17)+' Coller','plain'):''}</div>
    <textarea id="paste" rows="5" spellcheck="false" autocorrect="off" autocapitalize="off" aria-describedby="parseError" placeholder="${esc(mealExample)}">${esc(draft.raw)}</textarea>
    <div id="parseError" role="alert"></div>
    <section class="promptBox"><h3>Besoin du bon format ?</h3>
      <p>Copie la consigne dans ChatGPT, puis ajoute ta recette ou ta liste d’aliments.</p>
      ${button('copyFoodPrompt',icon('copy',17)+' Copier la consigne','secondary full')}
      <textarea id="promptFallback" aria-label="Consigne à copier" rows="5" readonly hidden>${esc(foodPrompt)}</textarea>
    </section>
    <details class="foodFormat"><summary>Voir un exemple</summary>
      <p>Commence par le nom et le nombre de parts. Sur chaque ligne, mets les valeurs de la quantité indiquée, dans l’ordre kcal, protéines, glucides et lipides.</p>
      <pre>${esc(mealExample)}</pre>
      <p>Tu peux préciser le poids du plat fini après le nombre de parts. Les anciens formats de collage fonctionnent aussi.</p>
    </details>`,button('parse','Vérifier '+icon('right',17),'primary'),draft.fromKitchen?'':'choose',draft.fromKitchen?'Ma cuisine':dayLabel());
}
async function pasteClipboard(){
  const input=$('#paste'),before=input.value;
  try{
    const text=await navigator.clipboard.readText();
    if(!input.isConnected||input.value!==before)return;
    if(!text.trim())throw Error();
    input.value=text;draft.raw=text;$('#parseError').textContent='';
  }catch{
    if(input.isConnected){input.focus();$('#parseError').textContent='Appuie longtemps dans le champ et choisis « Coller ».'}
  }
}
function checkPaste(){
  const raw=$('#paste').value;
  draft.raw=raw;
  try{
    const plate=parsePlate(raw);
    if(plate.list){reviewList(plate.list);return}
    applyPlate(plate);recap();
  }catch(e){
    const info=$('#parseError');
    if(!info)throw e;
    info.textContent=e.message;info.scrollIntoView({block:'nearest'});
  }
}
// Compatibilité avec les anciennes listes /aliments, sans changement du journal.
function reviewList(foods){
  const {active,bin}=foodIndex();
  foodBatch=foods.map(food=>{
    const name=norm(food.name),reason=active.has(name)?'Déjà dans Ma cuisine':bin.has(name)?'Dans la corbeille':'';
    return {food,reason,selected:!reason};
  });
  const items=foodBatch.map(({food,reason},i)=>{
    const it=newItem({...food,id:'temp'});
    return `<label class="foodPreview"><input type="checkbox" data-batch="${i}" ${reason?'disabled':'checked'}>
      <span class="grow"><strong>${esc(food.name)}</strong><span class="importPortion">${esc(reason||measureText(it))}</span></span>
      ${reason?'':'<span class="importServing">'+energy(forItem(it))+'</span>'}</label>`;
  }).join('');
  show('foodReview','Enregistrer les aliments',`<p>Les fiches cochées rejoindront Ma cuisine. Le journal reste inchangé.</p>${items}`,
    button('saveList','','primary'),'paste','Ma cuisine');
  updateFoodSelection();
}
function updateFoodSelection(){
  const n=foodBatch.filter(r=>r.selected&&!r.reason).length,save=$('[data-go=saveList]');
  save.disabled=!n;
  save.textContent=n?'Enregistrer '+n+' aliment'+(n>1?'s':''):'Aucun nouvel aliment';
}
async function saveList(){
  const fresh=foodBatch.filter(r=>r.selected&&!r.reason).map(r=>({...r.food,id:'u-'+idGen()}));
  if(!fresh.length||!await commit({custom:[...data.custom,...fresh]}))return;
  closeSheet();kitchenQuery='';goto('kitchen');notice('Aliments enregistrés');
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
