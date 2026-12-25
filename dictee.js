'use strict';
// Analyse locale de la phrase. La capture audio n'est lancée que sur demande.
const vocabulary = {
 '14:1':'riz|riz blanc|riz cuit','14:26':'riz cru|riz sec','14:0':'riz basmati','14:3':'pâtes|spaghettis|coquillettes|penne|macaronis',
 '14:33':'pâtes crues|pâtes sèches','14:13':'pain|tartine|toast','14:7':'tartine de pain complet',
 '13:83':'patate|pomme de terre','13:100':'frites','16:16':'céréales|corn flakes',
 '17:38':'œuf|œuf à la coque','17:51':'œuf au plat','17:43':'poulet|filet de poulet|blanc de poulet|escalope de poulet',
 '17:23':'jambon','17:70':'saumon','17:88':'lardons|lard fumé','17:48':'steak|steak haché',
 skyr:'skyr|skir',skyrf:'skyr fraise|skyr aux fraises|skyr à la fraise','15:1':'lait','15:3':'yaourt|yogourt',
 '15:6':'fromage blanc','15:31':'fromage râpé|gruyère râpé|emmental','15:25':'crème|crème fraîche',
 stm:'saint môret|st môret|saint moret nature',boursin:'boursin',
 '13:1':'salade|salade verte','13:28':'champignon cuit','c16400':'beurre','c17270':'huile',
 '12:24':'pizza','12:35':'quiche','12:1':'soupe','10:15':'moutarde',
 '16:15':'sucre','16:35':'chocolat|chocolat noir','16:32':'nutella|pâte à tartiner',
 c31006:'confiture|confiture de fraises|confiture fraise','11:1':'thé','11:4':'café','11:6':'café au lait',
 endive:'chicon|endive'
};
const numbers={un:1,une:1,deux:2,trois:3,quatre:4,cinq:5,six:6,sept:7,huit:8,neuf:9,dix:10,onze:11,douze:12,treize:13,quatorze:14,quinze:15,seize:16,vingt:20,trente:30,quarante:40,cinquante:50,soixante:60,cent:100,demi:0.5,demie:0.5,moitie:0.5,quart:0.25};
function wordList(text){
  return text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/œ/g,'oe')
    .replace(/½/g,' 0.5 ').replace(/¼/g,' 0.25 ').replace(/¾/g,' 0.75 ')
    .replace(/(\d)\s*\/\s*(\d+)/g,(s,a,b)=>+b?' '+(+a/+b)+' ':' 0 ')
    .replace(/(\d),(\d)/g,'$1.$2').replace(/\b(un|une) (demi[e]?|quart|moitie)\b/g,'$2')
    .replace(/\btrois quarts\b/g,'0.75').replace(/\bcuillere[s]? a soupe\b/g,'cuillere')
    .replace(/\b(cuilleres?|c\.?) a cafe\b/g,'cac')
    .match(/\d+(?:\.\d+)?|[a-z]+|[,;.+\n]/g)?.map(w=>
      w==='morceaux'?'morceau':w==='cerneaux'?'cerneau':w.length>3&&!['gros','plus','sans','dans','frais','trois','pois','pays','mais','nois','couscous','moins'].includes(w)?w.replace(/s$/,''):w)||[];
}
function lexicon(){
  const dict=new Map();
  function add(name,f){
    const words=wordList(name);
    if(!words.length||words.some(t=>/^[.,;+]$/.test(t)))return;
    const key=words.join(' ');
    if(!dict.has(key))dict.set(key,f);
  }
  const foods=allFoods();
  for(const f of foods)add(f.name,f);
  for(const f of foods){
    if((!data.edits[f.id]||f.name===originalFood(f.id)?.name)&&Object.hasOwn(vocabulary,f.id))for(const alias of vocabulary[f.id].split('|'))add(alias,f);
    const short=f.name.replace(/\s+(?:nature|classique|sans sucre|aux? four|blanche?|cru[e]?s?|cuits?|cuites?|frais|fraîches?|séchées?|grillées?|égouttés?|salé|sucré)(?:\s.*)?$/i,'');
    if(short.length>=3&&!/^pomme$/i.test(short))add(short,f);
  }
  return dict;
}
function spokenAmount(words,k){
  const w=words[k],isNumber=t=>t&&/^\d/.test(t);
  let n=isNumber(w)?Number(w):Object.hasOwn(numbers,w)?numbers[w]:null;
  if(n===null)return null;
  let end=k+1;
  if(n>0&&n<10&&words[end]==='cent'){n*=100;end++}
  if(n>=100&&Object.hasOwn(numbers,words[end])&&numbers[words[end]]<100)n+=numbers[words[end++]];
  if(n>=20&&words[end]==='et'&&words[end+1]==='un'){n++;end+=2}
  else if(n>=20&&n%10===0&&numbers[words[end]]<10)n+=numbers[words[end++]];
  if(words[end]==='et'&&['demi','demie'].includes(words[end+1])){n+=0.5;end+=2}
  return {n,end};
}
function parseSpeech(text){
  const words=wordList(text),dict=lexicon(),items=[],errors=[],unused=[];
  const measureMap={g:1,gr:1,gramme:1,kg:1000,kilo:1000,kilogramme:1000,ml:1,millilitre:1,cl:10,centilitre:10,l:1000,litre:1000};
  const filler=new Set('j je ai mange bu pour a le la ce cet cette au du de des d l une en matin midi soir pris aussi avec mon ma me et puis plus il y avait petit dejeuner gouter repas diner environ ajoute ajoutez manger comme'.split(' '));
  const units=new Set(allFoods().flatMap(f=>f.units.map(([name])=>wordList(name).join(' '))).filter(Boolean));
  const lookup=(i,max,has)=>{for(let end=Math.min(words.length,i+max);end>i;end--){
    const key=words.slice(i,end).join(' ');
    if(has(key))return {key,end};
  }};
  let i=0,spread=0;
  while(i<words.length&&items.length<50){
    const start=i,w=words[i];
    if(/^[,;.+\n]$/.test(w)){i++;spread=0;continue}
    const amount=spokenAmount(words,i);
    if(amount)i=amount.end;
    let qty=amount?.n??1,label='',grams=0,explicit=false;
    if(amount&&Object.hasOwn(measureMap,words[i])){
      grams=qty*measureMap[words[i++]];explicit=true;
    }else{
      const unit=lookup(i,4,x=>units.has(x));
      if(unit&&['d','de','du','des'].includes(words[unit.end])){
        label=unit.key;i=unit.end;
      }
    }
    while(['d','de','du','des','le','la','l'].includes(words[i]))i++;
    const token=lookup(i,12,key=>dict.has(key));
    if(!token){
      if(!filler.has(w))unused.push(w);
      i=start+1;continue;
    }
    const f=dict.get(token.key);
    i=token.end;
    if(!explicit){
      const after=spokenAmount(words,i);
      if(after&&Object.hasOwn(measureMap,words[after.end])){
        grams=after.n*measureMap[words[after.end]];explicit=true;i=after.end+1;
      }
    }
    if(['tartine','toast'].includes(token.key)||f.category==='Pain & céréales'&&f.units[0][0]==='tranche'&&!explicit)spread=qty;
    else if(label==='tartine'&&['c16400','c31006','16:32'].includes(f.id)){
      const bread=newItem(getFood('14:13'));bread.qty=qty;items.push(bread);spread=qty;
    }
    else if(['c16400','c31006','16:32'].includes(f.id)&&spread&&!amount&&!label&&!explicit){
      label='tartine';qty=spread;
    }else spread=0;
    if(!label&&['14:14','14:15'].includes(f.id)&&f.units.some(u=>u[0]==='baguette'))label='baguette';
    if(!label&&['12:24','12:29'].includes(f.id)&&f.units.some(u=>u[0]==='pizza'))label='pizza';
    const item=newItem(f);
    if(explicit){
      if(!grams||grams>10000){errors.push('Quantité à vérifier pour '+f.name);continue}
      item.label='portion pesée';item.weight=round(grams);item.qty=1;
    }else{
      if(!(qty>0&&qty<=999)){errors.push('Quantité à vérifier pour '+f.name);continue}
      if(label){
        const match=f.units.find(([name])=>wordList(name).join(' ')===label);
        if(!match){errors.push('Mesure inconnue pour '+f.name+' ('+label+')');continue}
        item.label=match[0];item.weight=data.units[f.id]?.label===match[0]?data.units[f.id].weight:match[1];
      }
      item.qty=qty;
    }
    items.push(item);
  }
  if(i<words.length)errors.push('Phrase trop longue');
  if(unused.length)errors.push('Mots non reconnus · '+unused.join(' '));
  return {items,errors};
}
let listener=null;
function stopSpeech(){
  const old=listener;
  listener=null;
  if(old){old.onresult=old.onerror=old.onend=null;try{old.abort()}catch{}}
}
function voiceView(){
  const webMic=!!(window.SpeechRecognition||window.webkitSpeechRecognition);
  show('voice',draft.recipe?'Dicter les ingrédients':'Dicter mon repas',`<p>Touche le micro du clavier ou écris une phrase. Tu pourras vérifier chaque portion.</p>
    <textarea id="spoken" aria-label="Description du repas" maxlength="850" rows="3" placeholder="Deux tartines avec du beurre, un kiwi et un bol de lait…">${esc(draft.spoken||'')}</textarea>
    ${webMic?button('listen',icon('mic',19)+' Utiliser le micro du navigateur','secondary full browserMic')+'<p class="hint">Ce bouton utilise la reconnaissance vocale du navigateur, qui peut transmettre le son à son fournisseur.</p>':''}
    <p id="voiceInfo" role="status"></p><div id="voiceResult" aria-live="polite"></div>`,
    button('acceptVoice','Vérifier le repas','primary'),'choose',dayLabel());
  voicePreview();
  $('#spoken').focus({preventScroll:true});
}
function voicePreview(){
  draft.spoken=$('#spoken').value;
  const {items,errors}=parseSpeech(draft.spoken);
  const c=$('[data-go=acceptVoice]');
  c.disabled=!items.length||!!listener;
  c.textContent=items.length?`Vérifier ${items.length===1?'l’aliment':'les '+items.length+' aliments'}`:'Vérifier les aliments';
  $('#voiceResult').innerHTML=`${errors.length?`<p class="uncertain">${errors.map(esc).join('<br>')}</p>`:''}
    ${items.map(it=>`<div class="row food">${foodBadge(getFood(it.id))}<span class="grow"><strong>${esc(it.name)}</strong><span class="sub">${esc(measureText(it))}</span></span>
       <span class="kc">≈ ${energy(forItem(it))}</span></div>`).join('')}
    ${!items.length&&draft.spoken.trim()?'<p>Aucun aliment reconnu. Essaie un nom plus simple ou utilise la liste des aliments.</p>':''}
    ${errors.length?'<p class="hint">Seuls les aliments affichés seront repris. Corrige ta phrase ou complète à l’étape suivante.</p>':''}`;
}
function acceptVoice(){
  if(listener)return;
  const {items}=parseSpeech($('#spoken').value);
  if(!items.length)return;
  draft.items.push(...items);draft.spoken='';draft.changed=true;
  recap();
}
function listen(){
  if(listener){stopSpeech();$('.browserMic').innerHTML=icon('mic',19)+' Utiliser le micro du navigateur';voicePreview();$('#voiceInfo').textContent='Micro arrêté.';return}
  const engine=window.SpeechRecognition||window.webkitSpeechRecognition;
  const base=$('#spoken').value.trim(),label=$('#voiceInfo'),mic=$('.browserMic');
  const fallback='Micro indisponible. Touche le champ et utilise le micro du clavier ou tape ton repas.';
  try{
    const voice=new engine();
    listener=voice;voice.lang='fr-FR';voice.interimResults=true;voice.continuous=false;
    const done=message=>{
      if(voice!==listener)return;
      stopSpeech();
      label.textContent=message;
      mic.innerHTML=icon('mic',19)+' Utiliser le micro du navigateur';
      voicePreview();
    };
    voice.onresult=e=>{
      if(voice!==listener)return;
      const phrase=Array.from(e.results,r=>r[0].transcript).join(' ');
      $('#spoken').value=[base,phrase].filter(Boolean).join(', ');
      voicePreview();
    };
    voice.onerror=()=>done(fallback);
    voice.onend=()=>done($('#spoken').value===base?fallback:'Vérifie les aliments et les portions.');
    voice.start();mic.textContent='Arrêter le micro';label.textContent='Je t’écoute…';
    voicePreview();
  }catch{stopSpeech();voicePreview();label.textContent=fallback}
}
