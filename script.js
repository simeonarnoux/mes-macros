
'use strict';

// Les clés de la version 2.1.1 restent inchangées.
const $ = (s, root=document) => root.querySelector(s);
const KEYS = {days:'mesMacros-historique', goals:'mesMacros-objectifs', stars:'mesMacros-favoris',
    motion:'mesMacros-animations', units:'mesMacros-portions', custom:'mesMacros-aliments', wins:'mesMacros-celebrations',
    roles:'mesMacros-roles', recipes:'mesMacros-recettes', suggestions:'mesMacros-suggestions', edits:'mesMacros-modifications',
    removed:'mesMacros-corbeille',savedFoods:'mesMacros-ma-liste'};
const DEFAULT = {days:{},goals:{calories:2600,proteines:105,glucides:365,lipides:80},
    stars:[],motion:true,units:{},custom:[],wins:{},roles:{names:firstCast,days:{}},recipes:[],suggestions:true,edits:{},removed:[],savedFoods:[]};
const keys = Object.keys(DEFAULT.goals);
const labels = ['Calories','Protéines','Glucides','Lipides'];
const colors = ['#c8a9ff','#f598d4','#46ebbf','#ffb46f'];
const symbols = ['energy','molecule','grain','drop'];
const today = () => ymd(new Date());
function ymd(d) {return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`}
const at = d => new Date(d+'T12:00:00');
function shift(d,n){const v=at(d); v.setDate(v.getDate()+n);return ymd(v)}
const dateFormat=(d,opt={day:'numeric',month:'long'})=>at(d).toLocaleDateString('fr-FR',opt);
const dateTitle=d=>d===today()?'Aujourd’hui':d===shift(today(),-1)?'Hier':dateFormat(d,{day:'numeric',month:'long'});
const validDay=d=>/^\d{4}-\d\d-\d\d$/.test(d) && ymd(at(d))===d;
const time=()=>new Date().toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'});
const norm=s=>String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/œ/g,'oe').replace(/[^a-z0-9]+/g,' ').trim();
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const number=v=>String(v??'').trim()===''?NaN:Number(String(v).trim().replace(/[\u202f\u00a0 ]/g,'').replace(',','.'));
const fmt=(x,places=1)=>Number(x).toLocaleString('fr-FR',{maximumFractionDigits:places});
const round=x=>Math.round(x*1000)/1000;
const clone=x=>JSON.parse(JSON.stringify(x));
const sum=(list,parts=1)=>Object.fromEntries(keys.map(k=>[k,round(list.reduce((n,r)=>n+Number(r[k]||0),0)/parts)]));
const okValues=v=>v.every(n=>Number.isFinite(n)&&n>=0&&n<1e8);
const idGen=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
let data={}, readOnly=false, memoryOnly=false;
let day=today(), lastDay=day, page='today', period=7, favQuery='', toastTimer, lastFocus;
const sheet=$('#sheet'), root=$('#root');
const warning=msg=>{$('#warning').hidden=false;$('#warning').textContent=msg};
function loadData(){
  try{localStorage.getItem('mesMacros-historique')}catch{
    memoryOnly=true;warning('Stockage indisponible sur cet appareil. Cette session est temporaire.');
  }
  for(const [k,id] of Object.entries(KEYS)){
    try{
      const s=memoryOnly?null:localStorage.getItem(id);
      data[k]=s===null?clone(DEFAULT[k]):JSON.parse(s);
      if(data[k]===null || Array.isArray(DEFAULT[k])!==Array.isArray(data[k]) || typeof data[k]!==typeof DEFAULT[k]) throw Error();
    }catch{data[k]=clone(DEFAULT[k]);readOnly=true}
  }
  data.goals={...DEFAULT.goals,...data.goals};
  if(!validRoles(data.roles)){data.roles=clone(DEFAULT.roles);readOnly=true}
  if(readOnly) warning('Une ancienne donnée est illisible. Par précaution, le journal est en lecture seule. Exporte ta sauvegarde dans Réglages.');
}
function commit(patch){
  if(readOnly){notice('Lecture seule. Consulte les réglages.');return false}
  const old=[];
  try{
    if(!memoryOnly) for(const [k,v] of Object.entries(patch)){
      old.push([KEYS[k],localStorage.getItem(KEYS[k])]);
      localStorage.setItem(KEYS[k],JSON.stringify(v));
    }
    Object.assign(data,patch);
    return true;
  }catch{
    try{ for(const [id,s] of old.reverse()) s===null?localStorage.removeItem(id):localStorage.setItem(id,s) }catch{}
    notice('Impossible d’enregistrer. Vérifie l’espace libre sur ton appareil.');
    return false;
  }
}
let undoAction=null;
function clearNotice(){
  clearTimeout(toastTimer);undoAction=null;
  const n=$('#toast');n.hidden=true;n.classList.remove('canUndo');n.replaceChildren();
}
function notice(msg,undo=null){
  const n=$('#toast'); clearTimeout(toastTimer);
  if(sheet.open)sheet.append(n);else document.body.append(n);
  undoAction=undo;
  n.classList.toggle('canUndo',!!undo);
  if(undo)n.innerHTML=`<span>${esc(msg)}</span>${button('cancelDelete','Annuler','plain')}`;
  else n.textContent=msg;
  n.hidden=false;toastTimer=setTimeout(clearNotice,undo?8000:2900);
}
const paths={
  clipboard:'M9 5H6a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-3M9 3h6v4H9zM8 12h8M8 16h6',
  copy:'M9 8h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2V10a2 2 0 0 1 2-2ZM16 5V4a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v11a2 2 0 0 0 1 2',
  journal:'M3 9.5 12 2l9 7.5v10a1.5 1.5 0 0 1-1.5 1.5H15v-7H9v7H4.5A1.5 1.5 0 0 1 3 19.5Z',
  star:'m12 2 3.08 6.27 6.92 1-5 4.9 1.17 6.88L12 17.8l-6.17 3.25L7 14.17l-5-4.9 6.92-1Z',
  chart:'M3 20V4m0 16h18M8 16v-6m5 6V5m5 11v-4',
  gear:'M10 3h4l.6 2.3 2.2 1.2 2.3-.6 2.1 3.6-1.7 1.7v2l1.7 1.7-2.1 3.6-2.3-.6-2.2 1.2L14 21h-4l-.6-2.3-2.2-1.2-2.3.6-2.1-3.6 1.7-1.7v-2L2.8 9.1l2.1-3.6 2.3.6 2.2-1.2ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',
  calendar:'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2Zm3-3v5m8-5v5M3 10h18m-13 5h2m4 0h2',
  left:'m14.5 6-6 6 6 6',right:'m9.5 6 6 6-6 6',back:'M20 12H4m7-7-7 7 7 7',close:'M6 6l12 12M6 18 18 6',
  plus:'M4 12h16M12 4v16',minus:'M5 12h14',check:'m4 12 5 5 11-11',down:'m6 9 6 6 6-6',
  energy:'M14 2 4.5 13.5h6L9.5 22 20 9.5h-7Z',
  molecule:'m12 2 8.5 5v10L12 22l-8.5-5V7ZM4 7l8 5 8-5m-8 5v10',
  grain:'M4 20 19 5M14 9c-1-4 3-6 7-6 0 4-2 8-7 6Zm-4 4c-4-1-5-5-3-9 4 2 5 6 3 9Zm1 1c1 4 5 5 9 3-2-4-6-5-9-3Zm-5 3c-3-1-4-4-3-7m4 8c1 3 4 4 7 3',
  drop:'M12 2c-2 4-7 8-7 13a7 7 0 0 0 14 0c0-5-5-9-7-13Zm-3.5 13a3.5 3.5 0 0 0 3.5 3.5',
  search:'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0ZM16 16l5 5',
  bowl:'M2 11h20a10 10 0 0 1-20 0Zm6 10h8M8 7c-2-2 2-3 0-5m5 5c-2-2 2-3 0-5m5 5c-2-2 2-3 0-5',
  bread:'M5 19v-8c-5-1-3-7 2-7h10c5 0 7 6 2 7v8q0 2-2 2H7q-2 0-2-2Zm3-6h.1m3-4h.1m4 5h.1',
  egg:'M12 2C7 2 4 10 4 14a8 8 0 0 0 16 0c0-4-3-12-8-12Zm-4 12q0 4 4 4',
  milk:'M4 8h16l-2 13H6Zm1 0q1-3 5-3c3 0 4-5 7-2q2 1 2 5M8 13h8m-7 3h6',
  fruit:'M12 8C1 1 1 17 7 21c2 1 3-1 5-1s3 2 5 1C23 17 23 1 12 8Zm0 0c0-4-1-5-3-6m4 3q1-4 6-3-1 4-6 3',
  leaf:'M4 18C1 6 14 6 20 3c1 12-4 20-16 15Zm-1 3 12-11',
  cup:'M4 7h13v9q0 4-4 4H8q-4 0-4-4Zm13 2h2a3 3 0 0 1 0 6h-2M7 4V2m5 2V2',
  meal:'M5 2v7M2 2v5q0 3 3 3t3-3V2M5 10v12M20 2q-6 2-6 11h6m0-11v20',
  edit:'M13 5 19 11M4 20l5-1L22 6l-5-5L4 14Z',trash:'M3 6h18M9 6V3h6v3m-10 0 1.5 15h11L19 6M10 10v7m4-7v7',
  clock:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM12 7v5l3 2',save:'M12 2v13m-5-5 5 5 5-5M4 15v6h16v-6',
  trophy:'M6 3h12v5a6 6 0 1 1-12 0ZM6 5H2q0 6 5 6m11-6h4q0 6-5 6m-5 3v6m-6 1h12',
  shield:'m12 2 8 3v7c0 5-5 9-8 10-3-1-8-5-8-10V5Z M8.5 12l2.5 2.5 5-5',
  info:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-9 4v-5m0-3h.1',
  stage:'M3 9q5 1.6 10-1v6q0 5-5 7-5-2-5-7ZM5.8 12.5h.7m3-.2h.7M6 16q2 2 4-.3M8 6V3q6 2 13 .3v6q0 5-5 7M15 7.5h.6m2.5 0h.6M15 12q1.5-1.6 3 0',
  book:'M12 6Q7 3 2 5v14q5-2 10 1.5Q17 17 22 19V5q-5-2-10 1v14.5M5 9h3m-3 4h3m8-4h3m-3 4h3',
  spark:'m10 3 2.4 6.6L19 12l-6.6 2.4L10 21l-2.4-6.6L1 12l6.6-2.4ZM19 2v5m-2.5-2.5h5'
};
function icon(k,size=21){return `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"><path d="${paths[k]}"/></svg>`}
const button=(go,txt,cls='secondary',v='',attr='')=>`<button type="button" class="${cls}" data-go="${go}" data-v="${esc(v)}" ${attr}>${txt}</button>`;
const mini=(go,sym,label,v='',cls='')=>button(go,icon(sym,20),'square '+cls,v,`aria-label="${esc(label)}"`);
const badge=(sym='bowl',color=0)=>`<span class="badge" style="--tone:${colors[color]}">${icon(sym,22)}</span>`;
const categoryIcon={'Féculents':'bowl','Pain & céréales':'bread','Protéines':'egg','Laitages':'milk','Fruits':'fruit','Légumes':'leaf','Sauces & matières grasses':'drop','Plats':'meal','En-cas':'grain','Boissons':'cup'};
function foodBadge(f){
  return badge(categoryIcon[f.category]||'bowl',({'Protéines':1,Laitages:1,Fruits:2,Légumes:2,'En-cas':3,'Pain & céréales':3,'Sauces & matières grasses':3})[f.category]||0);
}
function getFood(id){
  if(data.removed.includes(id))return;
  return data.custom.find(x=>x.id===id)||(Object.hasOwn(data.edits,id)?data.edits[id]:null)||originalFood(id);
}
function lines(d=day){return data.days[d]||[]}
function panelHead(label,sub=''){return `<div class="pageTitle"><h1>${esc(label)}</h1>${sub?`<p>${esc(sub)}</p>`:''}</div>`}
function chips(row){
  return `<span class="chips">${keys.slice(1).map((k,i)=>`<span style="--tone:${colors[i+1]}"><b>${['P','G','L'][i]}</b> ${fmt(row[k])} g</span>`).join('')}</span>`;
}
function energy(row){return `${row.items?.length?'≈ ':''}${fmt(row.calories,0)} <small>kcal</small>`}
function stats(r,approx=false){
  return `<div class="stats">${keys.map((k,i)=>`<div style="--tone:${colors[i]}"><span>${labels[i]}</span><strong>${approx&&!i?'≈ ':''}${fmt(r[k],i?1:0)}</strong><small>${i?' g':' kcal'}</small></div>`).join('')}</div>`;
}
function dial(total,goal){
  const pct=total/goal, left=Math.round(goal-total);
  const polar=(a,r)=>[Math.round(100*(160+r*Math.sin(a*Math.PI/180)))/100,Math.round(100*(160-r*Math.cos(a*Math.PI/180)))/100];
  const arc=(r,a,b)=>`M${polar(a,r)} A${r} ${r} 0 ${b-a>180?1:0} 1 ${polar(b,r)}`;
  const path=(r,a,b,c,w,attr='')=>`<path d="${arc(r,a,b)}" stroke="${c}" stroke-width="${w}" ${attr}/>`;
  const ticks=Array.from({length:121},(_,i)=>{
    const a= -144+i*2.4, major=i%10===0,mid=i%5===0;
    return `<path d="M${polar(a,132)}L${polar(a,major?144:mid?140:137)}" stroke="${major?'#d9bbff':mid?'#9972d3':'#412b6c'}" stroke-width="${major?2:1.25}"/>`;
  }).join('');
  return `<div class="instruments" style="--power:${Math.max(0,Math.min(pct,1))}">
    <div class="dial">
      <svg class="meter" viewBox="0 0 320 320" fill="none" aria-hidden="true">
        <defs>
          <linearGradient id="turbo" x1="0" x2="1" y1=".9" y2=".1"><stop stop-color="#8142ff"/><stop offset=".47" stop-color="#b67aff"/><stop offset="1" stop-color="#f1ceff"/></linearGradient>
          <radialGradient id="glow"><stop offset=".36" stop-color="#100b21"/><stop offset=".86" stop-color="#22163c"/><stop offset="1" stop-color="#342052"/></radialGradient>
        </defs>
        <circle cx="160" cy="160" r="106" fill="url(#glow)" stroke="#2e1c53"/>
        <circle class="spin" cx="160" cy="160" r="99" stroke="#412e66" stroke-dasharray="1 5.2" stroke-width="2"/>
        <g class="orbit" stroke-linecap="round">
          ${path(95,-34,3,'#c293fe',1.6)}${path(95,5,11,'#a36ef2',1.6)}
          ${path(95,149,188,'#8956e1',1.4)}${path(95,193,201,'#d7b5fe',1.4)}
        </g>
        <circle class="corePulse" cx="160" cy="160" r="86" stroke="#a066ef" stroke-width=".8" />
        ${[-1,1].map(s=>[[-147,-110],[-106,-79],[-75,-40],[-36,-9]].map(([a,b],i)=>path(149,s===1?a:-b,s===1?b:-a,i%2?'#36225f':'#462c77',i%2?1:2)).join('')).join('')}
        ${ticks}
        ${path(119,-144,144,'#321f5a',12)}
        ${path(119,-144,144,'#221a38',9)}
        ${path(119,-144,144,'url(#turbo)',10,`class="lit" pathLength="100" stroke-dasharray="100" stroke-dashoffset="${100-Math.min(100,pct*100)}"`)}
        ${path(119,-144,144,'#0d0618',13,'pathLength="60" stroke-dasharray=".1 .9"')}
        ${path(110,-144,144,'#5d3c99',.9)}
        ${path(154,-104,-76,'#c889ff',3.2,'class="lit"')}${path(154,76,104,'#c889ff',3.2,'class="lit"')}
        ${path(101,-97,-70,'#b47cfe',1.8)}${path(101,70,97,'#b47cfe',1.8)}
        <path d="M155 8h10l-5 7ZM3 155v10l6-5ZM317 155v10l-6-5Z" fill="#c193fe"/>
        <g transform="rotate(${-144+288*Math.min(1,pct)} 160 160)" class="lit"><path d="M160 33v16" stroke="#e7d5ff" stroke-width="2.8"/></g>
        <path d="M85 269l11 8h23m82 0h23l11-8" stroke="#5f3e9b" stroke-width="1.4"/>
        <circle cx="96" cy="277" r="2" fill="#ad73fe"/><circle cx="224" cy="277" r="2" fill="#ad73fe"/>
      </svg>
      <div class="center">
        <span class="gaugeTitle">${icon('energy',16)} CALORIES</span>
        <strong class="${total>=10000?'bigNum':''}">${fmt(total,0)}</strong>
        <div class="limit">sur ${fmt(goal,0)} kcal</div>
      </div>
      <div class="dialPct">${fmt(pct*100,0)}<small> %</small></div>
    </div>
    <div class="remaining">${left===0?'Objectif atteint':`<b>${fmt(Math.abs(left),0)} kcal</b> ${left>0?'restantes':'au-dessus du repère'}`}</div>
  </div>`;
}
function meters(t){
  return `<div class="meters">${keys.slice(1).map((k,j)=>{
    const i=j+1, pct=100*t[k]/data.goals[k];
    return `<div class="gauge" style="--tone:${colors[i]}"><div>${icon(symbols[i],17)} ${labels[i]}</div>
      <strong>${fmt(t[k])}<small> g</small></strong><div class="track"><i style="width:${Math.min(100,pct)}%"></i></div>
      <small>sur ${fmt(data.goals[k])} g</small></div>`;
  }).join('')}</div>`;
}


const usual=['skyr','14:13','13:68','17:38','14:1','17:23','14:3','15:1','16:16','17:43','16:9','17:61','stm','13:62','c17270','16:6'];
function recent(){
  const ids=new Set();
  for(const d of Object.keys(data.days).sort().reverse().slice(0,35)){
    for(const r of [...lines(d)].reverse())for(const item of r.items||[]) if(getFood(item.id))ids.add(item.id);
    if(ids.size>=12)break;
  }
  return [...ids].slice(0,12);
}
function recordTrash(r,d,i){
  const label=d==='star'?'Retirer '+r.nom+' des favoris':'Supprimer '+r.nom+' du journal';
  return mini('trashRecord','trash',label,d+'|'+i,'remove');
}
function rowCard(r,i,mode='meal'){
  const first=r.items?.length===1?getFood(r.items[0].id):null;
  const desc=r.items?.length ? (r.items.length===1 ? measureText(r.items[0]) : `${r.items.length} aliments`)+(r.parts>1||r.servings?` · ${fmt(r.servings||1)}/${r.parts}`:''):'';
  const sub=[mode==='meal'?r.heure:'',desc].filter(Boolean).join(' · ');
  const info=`${first?foodBadge(first):badge(mode==='star'?'star':'meal',mode==='star'?3:0)}
    <span class="grow">${sub?`<span class="meta">${esc(sub)}</span>`:''}<strong>${esc(r.nom)}</strong>${chips(r)}</span>
    <span class="kc">${energy(r)}</span>`;
  return `<div class="card"><div class="recordLine">${button(mode==='meal'?'detail':'fav-detail',info,'row meal',i)}
    ${recordTrash(r,mode==='star'?'star':day,i)}</div>
    ${mode==='star'?button('fav-add',icon('plus',18)+' Ajouter '+(day===today()?'aujourd’hui':'le '+dateFormat(day)),'plain favAdd',i):''}</div>`;
}
function journal(){
  const meals=lines(), totals=sum(meals), habits=learnHabits(), quick=[...new Set([...habits.ids,...recent()])];
  const picks=[...new Set([...quick,...usual])].filter(id=>getFood(id)).slice(0,meals.length?3:6);
  return `<div class="dashboard${!meals.length&&!habits.meal?' emptyDay':''}">
    <section class="summary" aria-label="Bilan nutritionnel">${dial(totals.calories,data.goals.calories)}${meters(totals)}</section>
    <section class="meals">
      <div class="row heading"><div class="grow"><span class="eyebrow">${esc(dateFormat(day,day>=shift(today(),-1)?{weekday:'long',day:'numeric',month:'long'}:{weekday:'long',year:'numeric'}))}</span>
      <h1>${esc(dateTitle(day))}</h1></div>
      ${day===today()?`<span class="count">${meals.length} repas</span>`:button('now','Aujourd’hui','plain')}</div>
      ${button('new',icon('plus',22)+' Ajouter un repas','primary mainAdd')}
      ${habitCard(habits.meal)}
      ${meals.length?`<div class="stack">${meals.map((r,i)=>rowCard(r,i)).join('')}</div>`:''}
      <div class="shortcuts ${meals.length?'withMeals':''}" ${picks.length?'':'hidden'}><h2>${habits.ids.length?'Tes habitudes':quick.length?'Aliments récents':'Ajout rapide'}</h2><div class="quick">${picks.map(id=>{
        const f=getFood(id),portion=habits.portions.get(id);
        return button('quick',`${foodBadge(f)}<strong>${esc(f.name)}</strong>${portion?`<small>${esc(measureText(portion).split(' · ')[0])}</small>`:''}`,'quickItem',id);
      }).join('')}</div></div>
    </section>
  </div>`;
}
let shelf='stars';
function favorites(){
  const header=`<div class="narrow">${panelHead('Ma cuisine')}
    <div class="tabs shelf">${button('shelf',icon('star',17)+' Favoris',shelf==='stars'?'selected':'','stars')}
      ${button('shelf',icon('book',17)+' Recettes',shelf==='recipes'?'selected':'','recipes')}</div>`;
  if(shelf==='recipes')return header+recipeList()+'</div>';
  return `${header}
    ${data.stars.length?`<label class="search">${icon('search')}<input type="search" id="favSearch" aria-label="Chercher dans les favoris" placeholder="Rechercher un favori" value="${esc(favQuery)}"></label><div class="stack" id="favList">${favList()}</div>`:
    `<div class="box empty">${badge('star',3)}<h2>Aucun favori</h2><p>Ouvre un repas dans ton journal et touche « Ajouter aux favoris » pour le retrouver ici.</p>${button('today','Voir mon journal')}</div>`}
  </div>`;
}
function favList(){
  return data.stars.map((r,i)=>norm(r.nom).includes(norm(favQuery))?rowCard(r,i,'star'):'').join('') || '<p>Aucun favori trouvé.</p>';
}
let statsTab='meals';
function history(){
  const annual=statsTab==='roles';
  const header=`<section class="narrow historyPage">
    <div class="pageTitle between"><h1>Statistiques</h1>${annual?roleYearControls():''}</div>
    <div class="tabs shelf" role="group" aria-label="Statistiques">
      ${button('statsTab',icon('bowl',18)+' Repas',annual?'':'selected','meals',`aria-pressed="${!annual}" aria-label="Historique des repas"`)}
      ${button('statsTab',icon('stage',18)+' Rôles',annual?'selected':'','roles',`aria-pressed="${annual}" aria-label="Statistiques des rôles"`)}
    </div>`;
  if(annual)return header+roleStats()+'</section>';
  const list=Array.from({length:period},(_,i)=>shift(today(),1-period+i));
  const statsDay=sum(lines()), dates=list.filter(d=>d!==today()&&lines(d).length);
  const max=Math.max(data.goals.calories,...list.map(d=>sum(lines(d)).calories));
  const start=shift(day,-((at(day).getDay()+6)%7));
  const week=Array.from({length:7},(_,i)=>shift(start,i));
  return `${header}
    <div class="box"><div class="row between"><h2>${esc(dateFormat(day,{day:'numeric',month:'long',year:'numeric'}))}</h2>${button('now','Aujourd’hui','plain')}</div>
    <div class="week">${week.map(d=>button('selectDay',`<small>${dateFormat(d,{weekday:'short'}).slice(0,3)}</small>${at(d).getDate()}<i class="${lines(d).length?'dot':''}"></i>`,'dateBtn '+(day===d?'selected':''),d,d>today()?'disabled':'')).join('')}</div>
    ${stats(statsDay)}
    ${lines().length?`<div class="stack compact">${lines().map((r,i)=>rowCard(r,i)).join('')}</div>`:'<p>Aucun repas enregistré ce jour-là.</p>'}
    ${button('new',icon('plus',18)+' Ajouter un repas ce jour-là','secondary full')}</div>
    <div class="box"><div class="row between"><h2>Calories</h2><div class="tabs smallTabs">${[7,30].map(n=>button('period',n+' j',n===period?'selected':'',n)).join('')}</div></div>
    <p>Les ${period} derniers jours, en kcal</p>
    <div id="chart" class="${period===30?'long':''}"><div>${list.map(d=>{
      const v=sum(lines(d)).calories;
      return button('selectDay',`<small>${lines(d).length?fmt(v,0):'–'}</small><i style="height:${Math.max(1,Math.round(v/max*102))}px"></i>${period===30?d.slice(-2):dateFormat(d,{weekday:'short'}).slice(0,3)}`,d===day?'focused':'',d,`aria-label="${esc(dateFormat(d))}, ${fmt(v,0)} kcal"`);
    }).join('')}</div></div>
    <h2>Moyennes par jour</h2>${dates.length?`${stats(sum(dates.map(d=>sum(lines(d))),dates.length))}<p>Sur ${dates.length} jour${dates.length===1?'':'s'} avec des repas, hors journée en cours.</p>`:'<p>Les moyennes apparaîtront après ta première journée enregistrée.</p>'}</div>
    </section>`;
}
function numInput(k,v='',required=false){
  return `<label>${labels[keys.indexOf(k)]} (${k==='calories'?'kcal':'g'})<input name="${k}" type="text" inputmode="decimal" placeholder="0" ${required?'required':''} value="${esc(v)}"></label>`;
}
const inputGrid=(rec={},required=false)=>`<div class="inputGrid">${keys.map(k=>numInput(k,rec[k],required)).join('')}</div>`;
function settings(){
  return `<section class="narrow">
    ${panelHead('Réglages')}
    ${roleSettings()}
    <div class="box roleSettings"><div class="row">${badge('bowl',2)}
      <div class="grow"><h2>Mes aliments</h2></div>${button('manage','Gérer','plain','','aria-label="Gérer mes aliments"')}</div>
      <p>Modifier, supprimer ou restaurer un aliment du catalogue</p>
      ${button('startFoodImport',icon('clipboard',18)+' Importer une liste','secondary full','settings')}</div>
    <form class="box" id="goals"><h2>Mes objectifs quotidiens</h2>${inputGrid(data.goals,true)}
    <label class="toggle"><input id="animations" type="checkbox" ${data.motion?'checked':''}> Animer le cadran et les célébrations</label>
    <label class="toggle"><input id="suggestions" type="checkbox" ${data.suggestions?'checked':''}> Proposer mes repas et portions habituels selon l’heure</label>
    <button class="primary">Enregistrer</button></form>
    <section class="box"><h2>Mes données</h2>
      <p>Ton journal, tes favoris, tes recettes et tes rôles restent sur cet appareil. Exporte une copie avant de changer de téléphone ou d’effacer les données du navigateur.</p>
      ${button('export',icon('save',18)+' Exporter ma sauvegarde','secondary full')}
      <label class="fileBtn">Restaurer une sauvegarde<input type="file" id="restore" accept="application/json,.json"></label>
      ${Object.keys(data.units).length?button('resetUnits','Réinitialiser mes mesures personnalisées','plain full'):''}
    </section>
    <details class="box notes"><summary>Comment sont calculées les portions ?</summary>
      <p>Une portion est un repère modifiable. La taille d’un bol, d’une tranche ou d’une part varie selon le produit, la cuisson et ton récipient. Les valeurs sont des estimations pour la partie consommée. « C. à soupe » désigne une cuillère à soupe.</p>
      <p>Les valeurs pour 100 g sont multipliées par la quantité, puis divisées par 100. Pour un plat partagé, on divise ensuite par le nombre de parts égales. Les boissons sont estimées à 1 g par ml. Le calcul conserve plus de décimales que l’affichage.</p>
      <p>Choisis bien l’état cru ou cuit. Pense à ajouter une éventuelle huile de cuisson ou une sauce séparée. Pour un produit différent, tu peux saisir son étiquette une seule fois dans « Portions ».</p>
      <p>Données de l’<a href="https://doi.org/10.57745/RDMHWY" rel="noopener" target="_blank">Anses, Table de composition nutritionnelle des aliments Ciqual 2025</a>, Licence Ouverte Etalab 2.0. Sélection arrondie d’après <a href="https://calories-par-aliment.fr/donnees/" target="_blank" rel="noopener">calories-par-aliment.fr</a> (12 décembre 2026) et <a href="https://lynxfood.com/guides/tableau-des-calories-par-aliment/" target="_blank" rel="noopener">Lynx</a>. Les traces sont comptées comme nulles, les valeurs inférieures à un seuil comme la moitié du seuil.</p>
      <p>Repères en partie inspirés des <a href="https://cso.chu-montpellier.fr/fileadmin/Minisites/CSO/Obesite-mieux-comprendre/enfant-et-adolescent/documents-utiles/POIDS-USUELS.pdf" target="_blank" rel="noopener">poids usuels du CHU de Montpellier</a>. Les autres mesures, dont les bols, sont des hypothèses pratiques à ajuster.</p>
      <p>Exemples d’étiquettes consultées en décembre 2026 pour les produits spécifiques.</p>
      <ul>${Object.entries(brandSources).map(([id,[label,url]])=>`<li><a href="${url}" target="_blank" rel="noopener">${label}</a></li>`).join('')}</ul>
    </details>
    <footer>MES MACROS &nbsp; / &nbsp; 3.3 &nbsp; · &nbsp; <span id="foodCount">${allFoods().length}</span> aliments</footer>
  </section>`;
}
const brandSources={
  skyr:['Skyr nature Yoplait','https://yoplait.fr/nos-marques/skyr/yoplait-skyr-100gx4/'],
  skyrf:['Skyr fraise Danone','https://courses.monoprix.fr/products/danone-skyr-fraise-0-m-g-2x140g/MPX_6624474'],
  stm:['St Môret nature','https://www.quiveutdufromage.com/p-saint-moret-nature-barquette-225g'],
  boursin:['Boursin ail et fines herbes','https://courses.monoprix.fr/products/boursin-ail-et-fines-herbes-70-de-mg-150g/MPX_5426220'],
  veg:['Aiguillettes végétales HappyVore','https://happyvore.com/products/aiguillettes-vegetales'],
  rav:['Ravioli jambon fromage Lustucru','https://www.lustucru-selection.fr/produit/ravioli-jambon-fromage/']
};
const navigation=[['today','journal','Journal'],['favorites','star','Favoris'],['roles','stage','Rôles'],['history','chart','Statistiques'],['settings','gear','Réglages']];
// Les cinq commandes conservent leurs éléments et leur position entre les vues.
function renderNavigation(){
  const nav=$('#nav');
  if(!nav.childElementCount){
    nav.innerHTML=navigation.map(([go,sym,name])=>button(go,icon(sym,22)+name,'')).join('');
  }
  for(const tab of nav.children){
    const active=tab.dataset.go===page;
    tab.classList.toggle('active',active);
    if(active)tab.setAttribute('aria-current','page');
    else tab.removeAttribute('aria-current');
  }
}
function render(){
  document.body.classList.toggle('still',!data.motion);
  document.body.dataset.page=page;
  $('#dayControls').hidden=!(page==='today'||page==='roles'||(page==='history'&&statsTab==='meals'));
  $('#status').hidden=!$('#dayControls').hidden;
  $('#status').innerHTML=icon('shield',16)+(memoryOnly?'Session temporaire':'Sur cet appareil');
  $('#day').value=day;$('#day').max=today();$('.next').disabled=day>=today();
  $('.prev').innerHTML=icon('left',17);$('.next').innerHTML=icon('right',17);
  $('#dayText').innerHTML=icon('calendar',16)+esc(dateFormat(day,{day:'numeric',month:'short'}));
  renderNavigation();
  root.innerHTML=({today:journal,favorites,history,roles:rolePage,settings})[page]();
  if($('#chart')){
    $('#chart').scrollLeft=$('#chart').scrollWidth;
    $('#chart').parentElement.classList.add('chartReveal');
  }
}
function goto(p){
  page=p;
  render();
  $('#pageScroll').scrollTop=0;
  if(matchMedia('(min-width: 900px)').matches)window.scrollTo(0,0);
}
function onNewDay(){
  const now=today();
  if(now===lastDay||sheet.open)return;
  if(now.slice(0,4)!==lastDay.slice(0,4)&&selectedRoleYear===null)selectedRoleMonth=null;
  if(day===lastDay||day>now)day=now;
  lastDay=now;render();
}


// Composition d’un repas. Le brouillon ne modifie le journal qu’à la validation.
let draft, editor, importRows=[], modal='', savedScroll=0, confirmAction, viewIndex=-1;
const unitName=u=>u==='cuillère'?'c. à soupe':u;
function measureText(item){
  let name=unitName(item.label);
  const variants={'merguez':'merguez','quart de pot':'quarts de pot','pot entier':'pots entiers','demi-pot':'demi-pots','portion pesée':'portions pesées','grande tranche':'grandes tranches','tranche fine':'tranches fines','tranche épaisse':'tranches épaisses','petite portion':'petites portions','grand pot':'grands pots','grand pavé':'grands pavés','grand steak':'grands steaks','petite boîte':'petites boîtes','petit pot':'petits pots','petit œuf':'petits œufs','gros œuf':'gros œufs','petite brioche':'petites brioches','petite part':'petites parts','petit verre':'petits verres','grand carré':'grands carrés','petit paquet':'petits paquets','noix':'noix','cerneau':'cerneaux','morceau':'morceaux','pavé':'pavés','c. à soupe':'c. à soupe','c. à café':'c. à café','gros':'gros'};
  if(item.qty>=2)name=(Object.hasOwn(variants,name)?variants[name]:null)||(/^[23] œufs|^lot de/.test(name)?name:name+'s');
  const label=/^[23] œufs|^lot de/.test(name)?fmt(item.qty,2)+' × '+name:fmt(item.qty,2)+' '+name;
  return label+' · '+fmt(item.qty*item.weight,2)+' '+item.unit;
}
function titleFor(list){
  return list.length<=2?list.map(i=>i.name).join(' + '):`${list[0].name} + ${list.length-1} aliments`;
}
function startDraft(old=null, index=-1, star=false){
  draft={d:day,index,star,old:clone(old||{}),name:old?.nom||'',items:clone(old?.items||[]),parts:old?.parts||1,query:'',filter:'Suggestions',alsoStar:false};
  draft.servings=old?.servings||null;
  if(draft.items.length&&draft.name===titleFor(draft.items))draft.name='';
  importRows=[];savedScroll=0;
}
function closeSheet(){
  if(sheet.contains($('#toast')))document.body.append($('#toast'));
  if(sheet.open)sheet.close();
  document.body.classList.remove('locked');
  sheet.replaceChildren();modal='';editor=null;foodBatch=null;
  if(lastFocus?.isConnected)lastFocus.focus({preventScroll:true});
  onNewDay();
}
function dismiss(){
  if(['session','won'].includes(modal)){closeSheet();return}
  if(modal==='confirm'){if(confirmAction?.back)confirmAction.back();else closeSheet();return}
  if(['foodPaste','foodReview'].includes(modal)&&foodBatch?.raw.trim()){
    const previous=modal;
    confirmDialog('Quitter l’import ?','La liste en cours ne sera pas enregistrée.','Quitter',closeSheet,
      ()=>previous==='foodReview'?foodReview():foodPasteView());
    return;
  }
  if(draft && ['choose','portion','recap','custom','manual','paste','importRows'].includes(modal) &&
     (draft.items.length||draft.raw||draft.manual?.nom||draft.changed)){
    const old=modal;
    confirmDialog('Fermer la saisie ?','Les modifications de ce repas en cours seront perdues.','Quitter',closeSheet,()=>returnTo(old));return;
  }
  closeSheet();
}
function returnTo(m){
  if(m==='portion'&&editor)portionView();
  else if(m==='choose')choose();
  else if(m==='custom')customView();
  else if(m==='manual')manualView();
  else if(m==='paste')pasteView();
  else if(m==='importRows')importView();
  else recap();
}
function show(m,title,body,actions='',back='',subtitle=''){
  if(!sheet.open)lastFocus=document.activeElement;
  modal=m;
  if(sheet.contains($('#toast')))document.body.append($('#toast'));
  clearNotice();
  sheet.dataset.view=m;
  sheet.innerHTML=`<div class="sheetHead">${back?mini(back,'back','Retour'):''}<div class="grow">
    ${subtitle?`<span class="eyebrow">${esc(subtitle)}</span>`:''}<h2 tabindex="-1" id="sheetTitle">${esc(title)}</h2></div>
    ${mini('close','close','Fermer')}</div>
    <div class="sheetBody">${body}</div>${actions?`<div class="sheetFoot">${actions}</div>`:''}`;
  document.body.classList.add('locked');
  if(!sheet.open)sheet.showModal();
  $('#sheetTitle').focus({preventScroll:true});
  sheet.scrollTop=0;$('.sheetBody').scrollTop=0;
}
function confirmDialog(title,msg,yes,fn,back){
  confirmAction={fn,back};
  show('confirm',title,`<p>${esc(msg)}</p>`,button('no','Annuler')+button('yes',esc(yes),'danger'));
}
function tabButtons(active){
  return `<div class="tabs">${[['choose','Portions'],['manual','Manuel'],['paste','Import']].map(([go,txt])=>button(go,txt,go===active?'selected':'')).join('')}</div>`;
}
function dayLabel(){
  return draft.star?'Favori':draft.d===today()?'Aujourd’hui':dateFormat(draft.d,{day:'numeric',month:'long',year:'numeric'});
}
function newItem(food,idx=0){
  const special=data.units[food.id];
  const chosen=special&&idx===0?special.label:food.units[idx][0];
  const unit=food.units.find(([n])=>n===chosen)||food.units[0];
  const weight=special?.label===unit[0]?special.weight:unit[1];
  return {id:food.id,name:food.name,label:unit[0],qty:1,weight,unit:food.unit||'g',nutrition:[...food.nutrition]};
}
function forItem(item){
  return Object.fromEntries(keys.map((k,i)=>[k,item.qty*item.weight*item.nutrition[i]/100]));
}
function estimate(){return sum(draft.items.map(forItem),draft.parts/(draft.servings||1))}
function portionEntry(food){
  const item=newItem(food);
  return button('portion',`${foodBadge(food)}<span class="grow"><strong>${esc(food.name)}</strong>
   <span class="sub">${esc(unitName(item.label))} · ≈ ${fmt(item.weight,2)} ${item.unit}</span></span>
   <span class="kc">${energy(forItem(item))}</span>${icon('right',16)}`,'row food',food.id);
}
function choose(){
  const foods=allFoods();
  const categories=['Suggestions',...(foods.some(inMyFoods)?['Ma liste']:[]),'Tous',...new Set(foods.filter(f=>!f.id.startsWith('u-')).map(f=>f.category))];
  const picking=draft.items.length||draft.index>=0||draft.recipe;
  show('choose',draft.recipe?'Ingrédients':picking?'Ajouter un aliment':'Ajouter un repas',
    `${picking?'':tabButtons('choose')}<div class="searchArea"><label class="search">${icon('search')}<input id="foodSearch" type="search" autocapitalize="off" autocomplete="off" spellcheck="false" aria-label="Rechercher un aliment" placeholder="Riz, œufs, pain de mie…" value="${esc(draft.query)}"></label>
    <div class="filters" id="cats">${categories.map(c=>button('filter',esc(c),draft.filter===c?'chosen':'',c)).join('')}</div></div>
    <div id="results"></div>`,
    draft.items.length?button('recap',`Voir ${draft.recipe?'la recette':'le repas'} (${draft.items.length}) ${icon('right',19)}`,'primary'):button('custom',icon('plus',17)+' Créer un aliment','plain full')+(picking?'':button('recipes',icon('book',17)+' Recettes','plain full')),
    draft.items.length?'recap':'',draft.recipe?'Recette · plat entier':dayLabel());
  refreshFoods(false);
  if($('#cats .chosen'))$('#cats').scrollLeft=Math.max(0,$('#cats .chosen').offsetLeft-50);
  $('.sheetBody').scrollTop=savedScroll;
}
function matchesFood(food,q){
  const words=q.split(' ').filter(w=>!['de','du','des','d','un','une','la','le','au','a'].includes(w)||q.length<4)
    .map(w=>w.length>3?w.replace(/s$/,''):w);
  const tokens=norm(food.name+' '+(food.tags||'')).split(' ');
  return words.length>0&&words.every(w=>tokens.some(token=>token.startsWith(w)));
}
function refreshFoods(reset=true){
  const q=norm(draft.query), cat=draft.filter, rec=recent(), all=allFoods();
  let out=[],title='';
  if(q){
    out=all.filter(f=>matchesFood(f,q))
      .sort((a,b)=>Number(norm(b.name).startsWith(q))-Number(norm(a.name).startsWith(q)));
    title=out.length?`${out.length} résultat${out.length>1?'s':''}`:'Aucun aliment trouvé';
  } else if(cat==='Suggestions'){
    const frequent=learnHabits().ids;
    out=[...new Set([...frequent,...rec,...all.filter(f=>f.id.startsWith('u-')).slice(-3).map(f=>f.id),...usual])].map(getFood).filter(Boolean);
    if(!out.length)out=all.slice(0,12);
    title=frequent.length?'Habitudes et suggestions':rec.length?'Récents et suggestions':'Aliments courants';
  } else{
    out=cat==='Tous'||cat==='Ma liste'?all.filter(f=>cat==='Tous'||inMyFoods(f)).sort((a,b)=>a.name.localeCompare(b.name,'fr')):all.filter(f=>f.category===cat);
    title=cat;
  }
  $('#cats').hidden=!!q;
  $('#results').innerHTML=`<div class="eyebrow resultsTitle">${esc(title)}</div>${out.map(portionEntry).join('')}${!out.length||draft.items.length?button('custom',icon('plus',18)+' Créer un aliment','plain full'):''}`;
  if(reset){$('.sheetBody').scrollTop=0;savedScroll=0}
}
function openPortion(id,index=-1,back='choose',preset=null){
  let food=getFood(id);
  if(!food&&index<0){notice('Cet aliment a été retiré du catalogue.');return}
  const item=index<0?(preset||newItem(food)):clone(draft.items[index]);
  if(food&&(food.unit||'g')!==item.unit)food=null;
  if(modal==='choose')savedScroll=$('.sheetBody').scrollTop;
  editor={food,item,index,back,keep:false};
  portionView();
}
function portionView(){
  const {food,item,index,back}=editor;
  const opts=[...(food?.units||[])];
  if(!opts.some(([label])=>label===item.label))opts.push([item.label,item.weight]);
  editor.opts=opts;
  const brand=Object.hasOwn(brandSources,item.id)&&!data.edits[item.id]?brandSources[item.id][0]:'';
  const portionCode=item.name;
  show('portion',portionCode,`
    <div class="pickUnits">${opts.map(([u,w],i)=>button('setUnit',`<strong>${esc(unitName(u))}</strong><small>≈ ${fmt(u===item.label?item.weight:data.units[item.id]?.label===u?data.units[item.id].weight:w,2)} ${item.unit}</small>`,u===item.label?'chosen':'',i)).join('')}</div>
    <div class="stepper">${mini('reduce','minus','Retirer une portion')}<label>Quantité<input id="amount" inputmode="decimal" autocomplete="off" value="${String(item.qty).replace('.',',')}" aria-label="Nombre de portions"></label>${mini('increase','plus','Ajouter une portion')}</div>
    <div id="amounts">${[.5,1,1.5,2,3].map((n,i)=>button('setQty',['½','1','1 ½','2','3'][i],item.qty===n?'chosen':'',n)).join('')}</div>
    <div class="estBlock"><div class="row between"><strong id="totalWeight"></strong>${button('weightToggle','Ajuster','plain')}</div>
    <div id="adjust" hidden>
      <label id="perLabel">Taille de la mesure (${item.unit})<input id="weight" value="${String(item.weight).replace('.',',')}" autocomplete="off" inputmode="decimal"></label>
      ${food?.units.some(([name])=>name===item.label)?`<label class="toggle"><input id="remember" type="checkbox" ${editor.keep?'checked':''}> Garder cette mesure par défaut pour cet aliment</label>`:''}
    </div><div id="nutrition"></div></div>
    <p class="hint">Estimation selon la portion, la marque et la préparation.${brand?' Selon l’étiquette de '+esc(brand)+'.':''}</p>
    ${food&&index<0?button('trashFood',icon('trash',17)+' Supprimer du catalogue','plain bad full',item.id):''}`,
    button('addItem',icon('check')+(index<0?draft.recipe?'Ajouter à la recette':'Ajouter au repas':'Valider la modification'),'primary'),back,'Taille de la portion');
  updatePortion();
}
function updatePortion(){
  const {item}=editor;
  item.qty=number($('#amount').value);item.weight=number($('#weight').value);
  const ok=item.qty>0&&item.qty<=999&&item.weight>0&&item.weight<=10000&&Number.isFinite(item.qty*item.weight)&&item.qty*item.weight<=100000;
  $('#totalWeight').textContent=ok?`≈ ${fmt(item.qty*item.weight,2)} ${item.unit} au total`:'Vérifie la quantité';
  $('#nutrition').innerHTML=ok?stats(forItem(item)):'<p>Utilise un nombre supérieur à zéro.</p>';
  $('[data-go=addItem]').disabled=!ok;
  $('[data-go=reduce]').disabled=item.qty<=.5;
  document.querySelectorAll('#amounts button').forEach(b=>b.classList.toggle('chosen',Number(b.dataset.v)===item.qty));
  const tag=$('.pickUnits .chosen small');if(tag&&ok)tag.textContent=`≈ ${fmt(item.weight,2)} ${item.unit}`;
}
function addItem(){
  if($('[data-go=addItem]').disabled)return;
  const {item,index,keep}=editor;
  if(keep&&!commit({units:{...data.units,[item.id]:{label:item.label,weight:item.weight}}}))return;
  if(index<0)draft.items.push(clone(item));else draft.items[index]=clone(item);
  editor=null;draft.query='';draft.filter='Suggestions';savedScroll=0;recap();
}
function recap(){
  if(!draft.items.length){choose();return}
  const submitText=draft.recipe?'Enregistrer la recette':draft.star?'Modifier le favori':draft.index>=0?'Enregistrer les modifications':'Enregistrer le repas';
  show('recap',draft.recipe?'Ma recette':draft.star?'Mon favori':'Mon repas',`
    <input id="mealName" maxlength="160" placeholder="${draft.recipe?'Nom de la recette':esc(titleFor(draft.items))}" aria-label="${draft.recipe?'Nom de la recette':'Nom du repas, facultatif'}" value="${esc(draft.name)}">
    <div class="basket">${draft.items.map((it,i)=>`<div class="row">
      ${button('editItem',`<span class="grow"><strong>${esc(it.name)}</strong><span class="sub">${esc(measureText(it))}</span></span>
        ${icon('edit',16)}`,'row grow',i)}${mini('deleteItem','trash','Retirer '+it.name,i,'remove')}</div>`).join('')}
    </div>
    ${button('choose',icon('plus',17)+(draft.recipe?' Ajouter un ingrédient':' Ajouter un aliment'),'secondary full')}
    ${portionFields()}
    ${draft.star||draft.recipe?'':`<label class="toggle"><input type="checkbox" id="alsoStar" ${draft.alsoStar?'checked':''}> Garder ce repas en favori</label>`}
    ${draft.star||draft.recipe?'':`<label class="toggle"><input type="checkbox" id="alsoRecipe" ${draft.alsoRecipe?'checked':''}> Garder aussi comme recette</label>`}`,
    `<div id="portionTotal">${stats(estimate(),true)}</div>${button('savePortion',icon('check')+submitText,'primary')}`,'',draft.recipe?'Valeurs par part':dayLabel());
}
function customView(){
  show('custom','Créer un aliment',`
    <p>Recopie l’étiquette une seule fois. La prochaine fois, tu pourras choisir cet aliment dans « Ma liste ».</p>
    <form class="fieldForm" id="customForm">
    <label>Aliment<input name="name" required maxlength="80" placeholder="Ex. Mon granola"></label>
    <div class="inputGrid"><label>Mesure<input name="measure" required maxlength="24" placeholder="Ex. bol"></label><label>Poids ou volume<input name="weight" inputmode="decimal" required placeholder="Ex. 45"></label></div>
    <label>Valeurs de l’étiquette<select name="unit"><option value="g">Pour 100 g</option><option value="ml">Pour 100 ml</option></select></label>
    ${inputGrid({},true)}</form>`,`<button class="primary" form="customForm">Créer et choisir la portion</button>`,'choose');
}
function manualView(){
  const r=draft.manual||draft.old;
  show('manual',draft.index===-1?'Ajouter un repas':'Modifier les valeurs',`
    ${draft.index===-1?tabButtons('manual'):''}
    <form class="fieldForm" id="manualForm">
      <label>Nom du repas<input name="nom" maxlength="300" placeholder="Nom facultatif" value="${esc(r.nom)}"></label>
      ${inputGrid(r)}
      ${draft.star?'':`<label class="toggle"><input id="alsoStar" type="checkbox" ${draft.alsoStar?'checked':''}> Garder ce repas en favori</label>`}
    </form>`,`${draft.index<0?button('starOnly',icon('star',18)+' Favori seul','plain'):''}<button form="manualForm" class="primary">${draft.index<0?'Ajouter':'Enregistrer'}</button>`,'',dayLabel());
}
function pasteView(){
  show('paste','Ajouter un repas',`${tabButtons('paste')}
    <label for="paste" class="pasteLabel">Importer depuis ChatGPT</label>
    <textarea id="paste" rows="5" spellcheck="false" placeholder="Nom; kcal; protéines; glucides; lipides">${esc(draft.raw||'')}</textarea>
    <p>Pour le journal, colle les valeurs des portions mangées. Une ligne par aliment.</p>
    <pre>Œuf dur;67;6,8;0,3;4,3</pre>
    <div id="parseError" role="alert"></div>
    ${button('startFoodImport',icon('clipboard',17)+' Importer dans Mes aliments','secondary full','journal')}`,button('parse','Remplir automatiquement','primary'),'',dayLabel());
  updatePasteAction();
}
function updatePasteAction(){
  const list=isFoodList($('#paste').value);
  $('[data-go=parse]').textContent=list?'Vérifier la liste d’aliments':'Remplir automatiquement';
  $('[data-go=startFoodImport]',sheet).hidden=list;
  $('#parseError').textContent='';
}
function parseImport(txt){
  const a=txt.split(/\r?\n/).map(s=>s.trim()).filter(s=>s&&!s.startsWith('\`\`\`'));
  if(!a.length||a.length>100)throw Error('Colle entre 1 et 100 lignes.');
  return a.map((s,i)=>{
    const [nom,...v]=s.split(';').map(x=>x.trim());
    if(!nom||nom.length>300||v.length!==4||!v.every(x=>/^\d+(?:[.,]\d+)?$/.test(x))||!okValues(v.map(number))||v.every(x=>number(x)===0))throw Error('Vérifie la ligne '+(i+1)+' et les 4 valeurs numériques.');
    return {nom,...Object.fromEntries(keys.map((k,j)=>[k,number(v[j])]))};
  });
}
function importView(){
  show('importRows','Vérifier l’import',`<form id="importForm">${importRows.map((r,i)=>`<fieldset>
    <label>Aliment ${i+1}<input name="nom" value="${esc(r.nom)}" required maxlength="300"></label>
    ${inputGrid(r,true)}</fieldset>`).join('')}</form>`,`<button class="primary" form="importForm">Ajouter les ${importRows.length} aliments</button>`,'paste',dayLabel());
}


// Un repas conserve les valeurs et les mesures de son enregistrement.
function starred(r){
  const copy=clone(r);delete copy.heure;return copy;
}
function saveRows(rows,onlyFavorite=false){
  const patch={}, d=draft.d;
  if(draft.star||onlyFavorite){
    patch.stars=[...data.stars];
    if(draft.index>=0)patch.stars[draft.index]=starred(rows[0]);
    else patch.stars.push(starred(rows[0]));
  }else{
    const list=[...lines(d)];
    if(draft.index>=0)list[draft.index]={...rows[0],heure:draft.old.heure||''};
    else list.push(...rows.map(r=>({...r,heure:d===today()?time():''})));
    patch.days={...data.days,[d]:list};
    if(draft.alsoStar)patch.stars=[...data.stars,starred(rows[0])];
  }
  if(draft.alsoRecipe&&rows[0].items?.length){
    const {nom,items,parts}=rows[0];
    patch.recipes=[{nom,items:clone(items),parts},...data.recipes];
  }
  if(!commit(patch))return;
  const wasStar=draft.star||onlyFavorite;
  if(draft.fromManager){manage();notice(wasStar?'Favori enregistré':'Repas modifié');return}
  closeSheet();day=d;
  if(wasStar){render();notice('Favori enregistré');return}
  if(page==='favorites')goto('today');else render();
  mealFeedback();
  if(!celebrate())notice((draft.index>=0?'Repas modifié':rows.length>1?'Aliments ajoutés':'Repas enregistré')+(day!==today()?' · '+dateFormat(day):''));
}
function savePortion(){
  if(!draft.items.length)return;
  if(draft.recipe){writeRecipe();return}
  saveRows([{nom:draft.name.trim()||titleFor(draft.items),...estimate(),items:clone(draft.items),parts:draft.parts,...(draft.servings?{servings:draft.servings}:{})}]);
}
let viewStar=false;
// Une correction porte sur la liste et la date d'origine, même si on
// change d'onglet pendant les quelques secondes où l'on peut l'annuler.
function replaceRecord(d,index,replacement,feedback,refresh){
  const star=d==='star',before=star?data.stars:lines(d);
  if(!before[index])return;
  const after=before.slice();
  if(replacement)after[index]=replacement;else after.splice(index,1);
  const save=list=>commit(star?{stars:list}:{days:{...data.days,[d]:list}});
  if(!save(after))return;
  refresh();
  notice(feedback,()=>{
    if((star?data.stars:lines(d))!==after){notice('La liste a changé.');return}
    if(!save(before))return;
    if(modal==='manage')managerList();
    else{
      if(page!=='settings')render();
      if(modal==='detail')detail(index,star);
    }
    notice('Suppression annulée');
  });
}
function trashRecord(ref){
  const [d,n]=ref.split('|'),index=Number(n),star=d==='star',r=(star?data.stars:lines(d))[index];
  if(!r)return;
  const manager=modal==='manage',fromDetail=modal==='detail';
  if(manager)foodScroll=$('.sheetBody').scrollTop;
  const refresh=()=>{
    if(manager){if(modal==='manage')managerList();else manage()}
    else{if(sheet.open)closeSheet();render()}
  };
  const remove=()=>replaceRecord(d,index,null,star?'Favori retiré':'Entrée supprimée',refresh);
  if(r.items?.length>1){
    const text=star?'Ton journal restera inchangé.':'Les totaux du jour seront recalculés.';
    confirmDialog(star?'Retirer ce favori ?':'Supprimer le repas entier ?',`« ${r.nom} » contient ${r.items.length} aliments. ${text}`,'Supprimer',remove,()=>{
      if(manager)manage();else if(fromDetail)detail(index,star);else closeSheet();
    });
  }else remove();
}
function removeIngredient(i){
  const star=viewStar,index=viewIndex,r=(star?data.stars:lines())[index];
  if(!r?.items?.[i]||r.items.length<2)return;
  const items=r.items.filter((_,k)=>k!==i);
  const nom=r.nom===titleFor(r.items)?titleFor(items):r.nom;
  const updated={...r,items,nom,...sum(items.map(forItem),r.parts/(r.servings||1))};
  replaceRecord(star?'star':day,index,updated,'Aliment retiré',()=>{
    render();detail(index,star);
  });
}
function detail(index,star=false){
  viewIndex=index;viewStar=star;draft=null;
  const r=(star?data.stars:lines())[index];if(!r)return;
  show('detail',r.nom,`
    ${stats(r,!!r.items?.length)}
    ${r.items?.length?`<div class="detailList"><h3>${r.parts>1||r.servings?'Plat entier · '+partDescription(r):'Composition'}</h3>
      ${r.items.map((it,i)=>`<div class="row"><span class="grow">${esc(it.name)}<span class="sub">${esc(measureText(it))}</span></span>
        <span>${energy(forItem(it))}</span>${r.items.length>1?mini('removeIngredient','trash','Retirer '+it.name+(star?' du favori':' du repas'),i,'remove'):''}</div>`).join('')}</div>`:''}
    ${button('edit',icon('edit',18)+' Modifier '+(star?'le favori':'le repas'),'secondary full')}
    ${star?'':button('starMeal',icon('star',18)+' Ajouter aux favoris','plain full')}
    ${button('remove',icon('trash',18)+(star?' Retirer des favoris':r.items?.length>1?' Supprimer le repas entier':' Supprimer du journal'),'plain bad full')}`,
    star?button('fav-add','Ajouter '+(day===today()?'aujourd’hui':'le '+dateFormat(day)),'primary',index):button('copyMeal',icon('plus',18)+' Reprendre aujourd’hui','primary'),
    '',star?'Favori':[dateTitle(day),r.heure].filter(Boolean).join(' · '));
}
function celebrate(){
  if(day!==today()||!data.motion||matchMedia('(prefers-reduced-motion: reduce)').matches)return false;
  const t=sum(lines());
  if(!keys.every(k=>t[k]>=data.goals[k])||(data.wins.date===day&&data.wins.all))return false;
  commit({wins:{date:day,macros:keys,all:true}});
  show('won','Objectifs atteints',`<div class="empty">${icon('trophy',56)}<p>Tes quatre repères sont atteints pour aujourd’hui.</p></div>`,button('close','Continuer','primary'));
  const layer=$('#confetti');sheet.append(layer);
  layer.innerHTML=Array.from({length:42},(_,i)=>`<i style="left:${Math.random()*100}%;background:${colors[i%4]};animation-delay:${Math.random()*.55}s"></i>`).join('');
  setTimeout(()=>{layer.replaceChildren();document.body.append(layer)},2300);
  return true;
}
function exportData(){
  const raw={};
  if(readOnly){
    for(const [k,id] of Object.entries(KEYS))raw[k]=localStorage.getItem(id);
  }
  const link=document.createElement('a');
  const obj=readOnly?{app:'MesMacros',version:'recovery',raw}:{app:'MesMacros',version:3,data};
  const blob=new Blob([JSON.stringify(obj,null,2)],{type:'application/json'});
  link.href=URL.createObjectURL(blob);link.download='MesMacros-'+today()+'.json';
  document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(link.href),30000);
}
function validBackup(o){
  const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
  const str=x=>typeof x==='string'&&x.length<=1000;
  const id=x=>str(x)&&/^[a-z0-9:-]+$/.test(x)&&!Object.hasOwn(Object.prototype,x);
  const range=(x,max=100000)=>Number.isFinite(x)&&x>0&&x<=max;
  const array=x=>Array.isArray(x)&&x.length===4&&okValues(x);
  const unit=x=>x==='g'||x==='ml';
  const measure=x=>obj(x)&&str(x.label)&&range(x.weight,10000);
  const item=x=>measure(x)&&id(x.id)&&str(x.name)&&range(x.qty,999)&&unit(x.unit)&&array(x.nutrition);
  const rec=x=>obj(x)&&str(x.nom)&&okValues(keys.map(k=>x[k]))&&(x.heure==null||str(x.heure))&&
    (x.servings==null||(range(x.servings,x.parts)&&Number.isInteger(2*x.servings)))&&
    (x.items==null||(Array.isArray(x.items)&&x.items.every(item)&&Number.isInteger(x.parts)&&range(x.parts,16)));
  const records=a=>Array.isArray(a)&&a.every(rec);
  const food=f=>obj(f)&&id(f.id)&&str(f.name)&&unit(f.unit)&&array(f.nutrition)&&Array.isArray(f.units)&&f.units.length>0&&
    f.units.every(u=>Array.isArray(u)&&str(u[0])&&range(u[1],10000));
  const recipe=r=>obj(r)&&str(r.nom)&&Array.isArray(r.items)&&r.items.length>0&&r.items.every(item)&&Number.isInteger(r.parts)&&range(r.parts,16);
  const d=o?.data;
  return o?.app==='MesMacros'&&o.version===3&&obj(d)&&obj(d.days)&&obj(d.goals)&&obj(d.units)&&obj(d.wins)&&
    Object.keys(d).every(k=>Object.hasOwn(KEYS,k))&&Object.entries(d.days).every(([day,list])=>validDay(day)&&records(list))&&
    keys.every(k=>range(d.goals[k],1000000))&&records(d.stars)&&typeof d.motion==='boolean'&&
    Object.entries(d.units).every(([key,v])=>id(key)&&measure(v))&&Array.isArray(d.custom)&&d.custom.every(f=>food(f)&&f.id.startsWith('u-')&&f.category==='Mes aliments')&&
    (!Object.hasOwn(d,'removed')||(Array.isArray(d.removed)&&d.removed.every(k=>id(k)&&(originalFood(k)||d.custom.some(f=>f.id===k)))&&new Set(d.removed).size===d.removed.length))&&
    (!Object.hasOwn(d,'savedFoods')||(Array.isArray(d.savedFoods)&&d.savedFoods.every(k=>id(k)&&originalFood(k))&&new Set(d.savedFoods).size===d.savedFoods.length))&&
    (!Object.hasOwn(d,'roles')||validRoles(d.roles))&&(!Object.hasOwn(d,'suggestions')||typeof d.suggestions==='boolean')&&
    (!Object.hasOwn(d,'recipes')||(Array.isArray(d.recipes)&&d.recipes.every(recipe)))&&
    (!Object.hasOwn(d,'edits')||(obj(d.edits)&&Object.entries(d.edits).every(([key,f])=>food(f)&&key===f.id&&originalFood(key)?.category===f.category&&originalFood(key))));
}
async function restore(file){
  if(!file)return;
  try{
    if(file.size>15e6)throw Error();
    const obj=JSON.parse(await file.text());
    if(!validBackup(obj))throw Error();
    const extras=[obj.data.roles?'les rôles':'',obj.data.recipes?'les recettes':'',obj.data.edits?'les fiches modifiées':''].filter(Boolean);
    confirmDialog('Restaurer la sauvegarde ?',`Cette copie contient ${Object.keys(obj.data.days).length} jours et ${obj.data.stars.length} favoris. Elle remplacera le journal, les favoris, les aliments personnels et les réglages${extras.length?', ainsi que '+extras.join(', '):''} sur cet appareil.`,'Restaurer',()=>{
      if(commit({removed:[],savedFoods:[],...obj.data})){closeSheet();day=today();goto('today');notice('Sauvegarde restaurée')}
    });
  }catch{notice('Sélectionne une sauvegarde JSON exportée par Mes Macros 3.')}
}
function readInputs(form,blank=false){
  const values=keys.map(k=>{
    const v=form.querySelector(`[name="${k}"]`).value.trim();return !v&&blank?0:number(v);
  });
  if(!okValues(values)||!values.some(x=>x>0))throw Error('Vérifie les quatre valeurs. Renseigne au moins une valeur positive.');
  return Object.fromEntries(keys.map((k,i)=>[k,values[i]]));
}
function sendManual(only=false){
  const form=$('#manualForm');
  const nom=form.elements.nom.value.trim();
  if(!nom&&(draft.alsoStar||draft.star||only))throw Error('Donne un nom au favori.');
  saveRows([{nom:nom||'Repas '+(lines(draft.d).length+1),...readInputs(form,true)}],only);
}
function submitForm(f){
  if(f.id==='castForm')saveCast(f);
  if(f.id==='foodForm')saveFood(f);
  if(f.id==='goals'){
    const goals=readInputs(f);
    if(!keys.every(k=>goals[k]>0&&goals[k]<=1e6))throw Error('Chaque objectif doit être supérieur à zéro.');
    if(commit({goals,motion:$('#animations').checked,suggestions:$('#suggestions').checked})){render();notice('Réglages enregistrés')}
  }
  if(f.id==='manualForm')sendManual();
  if(f.id==='customForm'){
    const vals=readInputs(f), e=f.elements, name=e.namedItem('name').value.trim(), label=e.measure.value.trim(), weight=number(e.weight.value);
    if(!name||!label||!(weight>0&&weight<=10000))throw Error('Vérifie le nom, la mesure et le poids pour une portion.');
    const food={name,id:'u-'+idGen(),category:'Mes aliments',unit:e.unit.value,units:[[label,weight]],nutrition:keys.map(k=>vals[k])};
    if(commit({custom:[...data.custom,food]})){draft.query='';draft.filter='Ma liste';openPortion(food.id)}
  }
  if(f.id==='importForm'){
    const rows=[...f.querySelectorAll('fieldset')].map(el=>{
      const nom=$('input[name=nom]',el).value.trim();
      if(!nom)throw Error('Il manque un nom.');
      return {nom,...readInputs(el)};
    });
    saveRows(rows);
  }
}
function action(go,v){
  const i=Number(v);
  switch(go){
    case 'today':day=today();goto(go);break;
    case 'roles':day=today();goto('roles');break;
    case 'roleMinus':case 'rolePlus':stepRole(i,go==='rolePlus'?1:-1);break;
    case 'editCast':editCast();break;
    case 'moreCast':{
      $('#castInputs').insertAdjacentHTML('beforeend',castField(''));castLabels();
      $('.castField:last-child input').focus();break;
    }
    case 'dropCast':if(document.querySelectorAll('.castField').length>1){document.querySelectorAll('.castField')[i].remove();castLabels()}break;
    case 'shelf':shelf=v;render();break;
    case 'recipes':closeSheet();shelf='recipes';goto('favorites');break;
    case 'createRecipe':startRecipe();break;
    case 'recipe':recipeView(i);break;
    case 'editRecipe':startRecipe(data.recipes[i],i);break;
    case 'deleteRecipe':removeRecipe(i);break;
    case 'serveOne':serveRecipe(i,1);break;
    case 'servePicked':serveRecipe(i,Number($('#howMany').value));break;
    case 'habit':repeatHabit();break;
    case 'favorites':case 'settings':goto(go);break;
    case 'history':
      if(page==='roles'){
        statsTab='roles';
        selectRoleYear(Number(day.slice(0,4)));
      }else if(page==='today')statsTab='meals';
      goto('history');break;
    case 'statsTab':
      if(statsTab===v)break;
      statsTab=v;
      render();
      $('.historyPage [data-go="statsTab"][aria-pressed="true"]')?.focus({preventScroll:true});
      break;
    case 'roleYear':moveRoleYear(i);break;
    case 'roleMonth':chooseRoleMonth(i);break;
    case 'prev':case 'next':case 'selectDay':case 'now':{
      const d=go==='now'?today():go==='selectDay'?v:shift(day,go==='prev'?-1:1);
      if(validDay(d)&&d<=today()){day=d;render()}break;
    }
    case 'period':period=i;render();break;
    case 'new':startDraft();choose();break;
    case 'quick':openQuick(v);break;
    case 'choose':choose();break;
    case 'filter':draft.filter=v;document.querySelectorAll('#cats button').forEach(b=>b.classList.toggle('chosen',b.dataset.v===v));refreshFoods();break;
    case 'portion':openPortion(v);break;
    case 'setUnit':{
      const ed=editor, f=ed.food;
      if(f){
        const [label,weight]=ed.opts[i];
        ed.item.label=label;ed.item.weight=data.units[f.id]?.label===label?data.units[f.id].weight:weight;
        if(!Number.isFinite(ed.item.qty))ed.item.qty=1;
        ed.keep=false;portionView();
      }break;
    }
    case 'setQty':case 'reduce':case 'increase':{
      const n=number($('#amount').value)||0;
      const qty=go==='setQty'?i:go==='reduce'?Math.max(.5,n-1):Math.min(999,n+1);
      $('#amount').value=String(round(qty)).replace('.',',');updatePortion();break;
    }
    case 'weightToggle':$('#adjust').hidden=!$('#adjust').hidden;
      if(!$('#adjust').hidden){$('#weight').focus();$('#weight').select()}break;
    case 'addItem':addItem();break;
    case 'recap':recap();break;
    case 'editItem':openPortion(draft.items[i].id,i,'recap');break;
    case 'deleteItem':draft.items.splice(i,1);recap();break;
    case 'savePortion':savePortion();break;
    case 'custom':customView();break;
    case 'manage':manage(true);break;
    case 'startFoodImport':startFoodImport(v);break;
    case 'readFoodClipboard':pasteFoodClipboard();break;
    case 'copyFoodPrompt':copyFoodPrompt();break;
    case 'checkFoodList':checkFoodList($('#foodPaste').value);break;
    case 'backFoodPaste':foodPasteView();break;
    case 'backFromFoodImport':backFromFoodImport();break;
    case 'saveFoodList':saveFoodList();break;
    case 'unlistFood':unlistFood(v);break;
    case 'manageBack':manage();break;
    case 'foodPage':foodPage=v;foodScroll=0;foodQuery='';manage();break;
    case 'editRecord':editRecord(v);break;
    case 'editFood':editFood(v);break;
    case 'createFood':editFood('');break;
    case 'moreUnit':{
      $('#foodUnits').insertAdjacentHTML('beforeend',foodUnitRow(['','']));unitLabels();
      $('.foodUnit:last-child input').focus();break;
    }
    case 'dropUnit':if(document.querySelectorAll('.foodUnit').length>1){document.querySelectorAll('.foodUnit')[i].remove();unitLabels()}break;
    case 'undoFood':resetFood();break;
    case 'trashFood':moveFood(v,true);break;
    case 'restoreFood':moveFood(v,false);break;
    case 'purgeFood':purgeFood(v);break;
    case 'cancelDelete':{const undo=undoAction;clearNotice();undo?.();break}
    case 'trashRecord':trashRecord(v);break;
    case 'removeIngredient':removeIngredient(i);break;
    case 'manual':manualView();break;
    case 'starOnly':sendManual(true);break;
    case 'paste':pasteView();break;
    case 'parse':{
      if(isFoodList($('#paste').value)){startFoodImport('journal');break}
      try{
        importRows=parseImport($('#paste').value);
        if(importRows.length===1){draft.manual=importRows[0];manualView();notice('Vérifie les valeurs puis ajoute le repas.')}
        else importView();
      }catch(e){$('#parseError').textContent=e.message}
      break;
    }
    case 'detail':case 'fav-detail':detail(i,go==='fav-detail');break;
    case 'fav-add':{
      const r=clone(data.stars[i]);startDraft();saveRows([r]);break;
    }
    case 'edit':case 'copyMeal':{
      const r=(viewStar?data.stars:lines())[viewIndex];startDraft(r,go==='edit'?viewIndex:-1,viewStar);
      if(go==='copyMeal')draft.d=today();
      if(r.items?.length)recap();else manualView();
      break;
    }
    case 'starMeal':if(commit({stars:[...data.stars,starred(lines()[viewIndex])]})){closeSheet();notice('Ajouté aux favoris')}break;
    case 'remove':trashRecord((viewStar?'star':day)+'|'+viewIndex);break;
    case 'yes':confirmAction?.fn();break;
    case 'no':if(confirmAction?.back)confirmAction.back();else closeSheet();break;
    case 'export':exportData();break;
    case 'resetUnits':confirmDialog('Réinitialiser les mesures ?','Les mesures futures reprendront leurs tailles d’origine. Ton historique sera conservé.','Réinitialiser',()=>{
      if(commit({units:{}})){closeSheet();render()}
    });break;
    case 'close':dismiss();break;
  }
}
function handleError(e){console.error(e);notice(e.message||'Vérifie les valeurs saisies.')}
document.addEventListener('click',e=>{
  const b=e.target.closest('button[data-go]');
  if(b&&!b.disabled)try{action(b.dataset.go,b.dataset.v)}catch(err){handleError(err)}
});
document.addEventListener('submit',e=>{e.preventDefault();try{submitForm(e.target)}catch(err){notice(err.message)}});
document.addEventListener('input',e=>{
  const t=e.target;
  if(t.id==='manageSearch'){foodQuery=t.value;managerList();$('.sheetBody').scrollTop=0}
  if(t.id==='favSearch'){favQuery=t.value;$('#favList').innerHTML=favList()}
  if(t.id==='foodSearch'){draft.query=t.value;refreshFoods()}
  if(t.id==='paste'){draft.raw=t.value;updatePasteAction()}
  if(t.id==='foodPaste'){foodBatch.raw=t.value;$('#foodError').textContent=''}
  if(t.id==='amount'||t.id==='weight')updatePortion();
  if(t.id==='mealName')draft.name=t.value;
  if(t.form?.id==='manualForm'){draft.manual=Object.fromEntries(new FormData(t.form));draft.changed=true}
});
document.addEventListener('change',e=>{
  const t=e.target;
  if(t.hasAttribute('data-batch')&&foodBatch){
    const row=foodBatch.rows.filter(x=>!x.reason)[Number(t.dataset.batch)];
    if(row)row.selected=t.checked;
    updateFoodSelection();
  }
  if(t.id==='day'){
    if(validDay(t.value)&&t.value<=today())day=t.value;
    render();
  }
  if(t.id==='remember')editor.keep=t.checked;
  if(t.id==='alsoStar')draft.alsoStar=t.checked;
  if(t.id==='alsoRecipe')draft.alsoRecipe=t.checked;
  if(t.id==='foodBasis')$('#basisTitle').textContent='Quantité ('+t.value+')';
  if(t.id==='howMany')$('#servingValues').innerHTML=stats(recipeMeal(data.recipes[Number(t.dataset.i)],Number(t.value)),true);
  if(t.id==='parts'||t.id==='served'){
    if(t.id==='parts'){
      draft.parts=Number(t.value);
      if(draft.servings){draft.servings=Math.min(draft.servings,draft.parts);$('#served').innerHTML=servingOptions(draft.parts,draft.servings)}
    }else draft.servings=Number(t.value);
    $('#portionTotal').innerHTML=stats(estimate(),true);
  }
  if(t.id==='restore'){restore(t.files[0]);t.value=''}
});
sheet.addEventListener('cancel',e=>{e.preventDefault();dismiss()});
sheet.addEventListener('click',e=>{if(e.target!==sheet)return;const b=sheet.getBoundingClientRect();if(e.clientY<b.top||e.clientY>b.bottom||e.clientX<b.left||e.clientX>b.right)dismiss()});
window.addEventListener('storage',e=>{
  if(!Object.values(KEYS).includes(e.key))return;
  clearNotice();
  if(sheet.open){closeSheet();notice('Journal modifié dans une autre fenêtre. Données actualisées.')}
  loadData();render();
});
document.addEventListener('visibilitychange',()=>{if(!document.hidden)onNewDay()});
setInterval(onNewDay,60000);
loadData();render();
if('serviceWorker' in navigator&&/^https?:$/.test(location.protocol)){
  window.addEventListener('load',()=>{
    navigator.serviceWorker.register('./service-worker.js',{updateViaCache:'none'}).catch(()=>warning('Cache hors ligne indisponible. Connecte-toi puis recharge la page.'));
  });
}

