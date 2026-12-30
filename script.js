
'use strict';

// Les clés de la version 2.1.1 restent inchangées.
const $ = (s, root=document) => root.querySelector(s);
const LEGACY_KEYS = {days:'mesMacros-historique', goals:'mesMacros-objectifs', stars:'mesMacros-favoris',
    motion:'mesMacros-animations', units:'mesMacros-portions', custom:'mesMacros-aliments', wins:'mesMacros-celebrations',
    roles:'mesMacros-roles', recipes:'mesMacros-recettes', suggestions:'mesMacros-suggestions', edits:'mesMacros-modifications',
    removed:'mesMacros-corbeille',savedFoods:'mesMacros-ma-liste'};
const KEYS=Object.fromEntries(Object.entries(LEGACY_KEYS).map(([k,v])=>[k,'mesMacrosV5-preview:'+v]));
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
const formats=new Map();
function fmt(x,places=1){
  if(!formats.has(places))formats.set(places,new Intl.NumberFormat('fr-FR',{maximumFractionDigits:places}));
  return formats.get(places).format(Number(x));
}
const round=x=>Math.round(x*1000)/1000;
const clone=x=>JSON.parse(JSON.stringify(x));
const sum=(list,parts=1)=>Object.fromEntries(keys.map(k=>[k,round(list.reduce((n,r)=>n+Number(r[k]||0),0)/parts)]));
const okValues=v=>v.every(n=>Number.isFinite(n)&&n>=0&&n<1e8);
const idGen=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
let data={}, readOnly=false, memoryOnly=false, mmCloud=null, mmModel=null, liveCloud=false, saving=false, appReady=false;
let day=today(), lastDay=day, page='today', period=7, toastTimer, lastFocus;
const sheet=$('#sheet'), root=$('#root');
const warning=msg=>{$('#warning').hidden=false;$('#warning').textContent=msg};
function loadData(){
  try{localStorage.getItem(KEYS.days)}catch{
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
  if(!readOnly){
    try{data=mergeOldMeals(data)}catch{readOnly=true}
  }
  if(readOnly) warning('Une ancienne donnée est illisible. Par précaution, le journal est en lecture seule. Exporte ta sauvegarde dans Réglages.');
}
function commitPreview(patch){
  if(readOnly){notice('Lecture seule. Consulte les réglages.');return false}
  if(patch.recipes&&!Object.hasOwn(patch,'stars'))patch={...patch,stars:[]};
  const old=[];
  try{
    if(!memoryOnly) for(const [k,v] of Object.entries(patch)){
      const previous=localStorage.getItem(KEYS[k]);
      localStorage.setItem(KEYS[k],JSON.stringify(v));
      old.push([KEYS[k],previous]);
    }
    Object.assign(data,patch);
    return true;
  }catch{
    for(const [id,s] of old.reverse()){
      try{s===null?localStorage.removeItem(id):localStorage.setItem(id,s)}catch{}
    }
    notice('Impossible d’enregistrer. Vérifie l’espace libre sur ton appareil.');
    return false;
  }
}
async function commit(patch){
  if(!appReady||readOnly||saving){notice('Enregistrement indisponible. Réessaie dans un instant.');return false}
  saving=true;document.body.classList.add('saving');
  try{
    if(patch.recipes&&!Object.hasOwn(patch,'stars'))patch={...patch,stars:[]};
    const normalized=mmModel.normalizeState({...data,...patch});
    if(liveCloud){data=await mmCloud.commit(data,normalized);return true}
    const updated=Object.fromEntries(Object.keys(patch).map(k=>[k,normalized[k]]));
    return commitPreview(updated);
  }catch(e){notice(e.message||'Enregistrement impossible. Les données précédentes sont conservées.');return false}
  finally{saving=false;document.body.classList.remove('saving')}
}

let undoAction=null;
function clearNotice(){
  clearTimeout(toastTimer);undoAction=null;
  const n=$('#toast');n.hidden=true;n.classList.remove('canUndo','goalNote');n.replaceChildren();
}
function notice(msg,undo=null){
  const n=$('#toast'); clearNotice();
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
    const i=j+1, pct=100*t[k]/data.goals[k],reached=t[k]>=data.goals[k];
    return `<div class="gauge" data-meter="${k}" style="--tone:${colors[i]}"><div>${icon(symbols[i],17)} ${labels[i]}</div>
      <strong>${fmt(t[k])}<small> g</small></strong><div class="track"><i style="width:${Math.min(100,pct)}%"></i></div>
      <small class="goalLimit">sur ${fmt(data.goals[k])} g${reached?`<span class="meterCheck" role="img" aria-label="Objectif atteint">${icon('check',13)}</span>`:''}</small></div>`;
  }).join('')}</div>`;
}


function recordTrash(r,d,i){
  return mini('trashRecord','trash','Supprimer '+r.nom+' du journal',d+'|'+i,'remove');
}
function rowCard(r,i){
  const first=r.items?.length===1?getFood(r.items[0].id):null;
  const scaled=r.share||r.servings||r.parts>1;
  const desc=r.items?.length?(scaled?partDescription(r):r.items.length===1?measureText(r.items[0]):r.items.length+' ingrédients'):'';
  const sub=[r.heure,desc].filter(Boolean).join(' · ');
  const info=`${first?foodBadge(first):badge('meal')}
    <span class="grow">${sub?`<span class="meta">${esc(sub)}</span>`:''}<strong>${esc(r.nom)}</strong>${chips(r)}</span>
    <span class="kc">${energy(r)}</span>`;
  return `<div class="card"><div class="recordLine">${button('detail',info,'row meal',i)}${recordTrash(r,day,i)}</div></div>`;
}
function journal(){
  const meals=lines(),totals=sum(meals);
  return `<div class="dashboard${meals.length?'':' emptyDay'}">
    ${desktopSummary(totals)}
    <section class="summary" aria-label="Bilan nutritionnel">${dial(totals.calories,data.goals.calories)}${meters(totals)}</section>
    <section class="meals">
      <div class="row heading"><div class="grow"><span class="eyebrow">${esc(dateFormat(day,day>=shift(today(),-1)?{weekday:'long',day:'numeric',month:'long'}:{weekday:'long',year:'numeric'}))}</span>
      <h1>${esc(dateTitle(day))}</h1></div>
      ${day===today()?`<span class="count">${meals.length} repas</span>`:button('now','Aujourd’hui','plain')}</div>
      ${button('new',icon('plus',22)+' Ajouter','primary mainAdd')}
      ${meals.length?`<div class="stack">${meals.map((r,i)=>rowCard(r,i)).join('')}</div>`:
        `<div class="startJournal">${icon('bowl',24)}<span>Ajoute un aliment, une recette ou un repas depuis ChatGPT.</span></div>`}
    </section>
    ${desktopWeek()}
  </div>`;
}
let statsTab='meals';
function statsPage(){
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
    ${cloudSettings()}
    ${roleSettings()}
    <form class="box" id="goals"><h2>Mes objectifs quotidiens</h2>${inputGrid(data.goals,true)}
    <label class="toggle"><input id="animations" type="checkbox" ${data.motion?'checked':''}> Animer le cadran et les célébrations</label>
    ${goalSamples()}
    <button class="primary">Enregistrer</button></form>
    <section class="box"><h2>Mes données</h2>
      <p>${liveCloud?'Tes données sont conservées localement puis synchronisées. Exporte une copie avant tout changement important.':'Aperçu local V5 indépendant de la V4 et du Cloud. Exporte tes essais si tu souhaites les conserver.'}</p>
      ${button('export',icon('save',18)+' Exporter ma sauvegarde','secondary full')}
      ${liveCloud?'<label class="fileBtn">Restaurer une sauvegarde V5<input type="file" id="restore" accept="application/json,.json"></label><p class="sub">En ligne uniquement, un aperçu des changements précède toute restauration.</p>':'<label class="fileBtn">Restaurer une sauvegarde d’essai<input type="file" id="restore" accept="application/json,.json"></label>'}
      ${Object.keys(data.units).length?button('resetUnits','Réinitialiser mes mesures personnalisées','plain full'):''}
    </section>
    <details class="box notes"><summary>Comment sont calculées les portions ?</summary>
      <p>Une portion est un repère modifiable. La taille d’un bol, d’une tranche ou d’une part varie selon le produit, la cuisson et ton récipient. Les valeurs sont des estimations pour la partie consommée. « C. à soupe » désigne une cuillère à soupe.</p>
      <p>Si tu connais les macros d’une portion, choisis « Ma portion ». Pour une étiquette, choisis « 100 g » ou « 100 ml » et précise la taille d’une portion. Dans le journal, choisis ensuite le nombre de portions mangées. Pour un plat partagé, indique ta part en nombre de parts, en fraction ou en grammes par rapport au poids du plat terminé.</p>
      <p>Choisis bien l’état cru ou cuit. Pense à ajouter une éventuelle huile de cuisson ou une sauce séparée. Pour un produit différent, tu peux saisir son étiquette dans Ma cuisine.</p>
      <p>Données de l’<a href="https://doi.org/10.57745/RDMHWY" rel="noopener" target="_blank">Anses, Table de composition nutritionnelle des aliments Ciqual 2025</a>, Licence Ouverte Etalab 2.0. Sélection arrondie d’après <a href="https://calories-par-aliment.fr/donnees/" target="_blank" rel="noopener">calories-par-aliment.fr</a> (12 décembre 2026) et <a href="https://lynxfood.com/guides/tableau-des-calories-par-aliment/" target="_blank" rel="noopener">Lynx</a>. Les traces sont comptées comme nulles, les valeurs inférieures à un seuil comme la moitié du seuil.</p>
      <p>Repères en partie inspirés des <a href="https://cso.chu-montpellier.fr/fileadmin/Minisites/CSO/Obesite-mieux-comprendre/enfant-et-adolescent/documents-utiles/POIDS-USUELS.pdf" target="_blank" rel="noopener">poids usuels du CHU de Montpellier</a>. Les autres mesures, dont les bols, sont des hypothèses pratiques à ajuster.</p>
      <p>Exemples d’étiquettes consultées en décembre 2026 pour les produits spécifiques.</p>
      <ul>${Object.entries(brandSources).map(([id,[label,url]])=>`<li><a href="${url}" target="_blank" rel="noopener">${label}</a></li>`).join('')}</ul>
    </details>
    <footer>MES MACROS &nbsp; / &nbsp; 5.0 &nbsp; · &nbsp; <span id="foodCount">${allFoods().length}</span> aliments</footer>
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
const navigation=[['today','journal','Journal'],['kitchen','book','Ma cuisine'],['roles','stage','Rôles'],['history','chart','Stats'],['settings','gear','Réglages']];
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
  if($('#toast').classList.contains('goalNote'))clearNotice();
  document.body.classList.toggle('still',!data.motion);
  document.body.dataset.page=page;
  $('#dayControls').hidden=!(page==='today'||page==='roles'||(page==='history'&&statsTab==='meals'));
  $('#status').hidden=true;
  updateCloudBadge();
  $('#day').value=day;$('#day').max=today();$('.next').disabled=day>=today();
  $('.prev').innerHTML=icon('left',17);$('.next').innerHTML=icon('right',17);
  $('#dayText').innerHTML=icon('calendar',16)+esc(dateFormat(day,{day:'numeric',month:'short'}));
  renderNavigation();
  root.innerHTML=({today:journal,kitchen,history:statsPage,roles:rolePage,settings})[page]();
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
let draft, editor, modal='', savedScroll=0, confirmAction, viewIndex=-1;
const unitName=u=>u==='cuillère'?'c. à soupe':u;
function measureText(item){
  if(item.label==='portion pesée')return fmt(item.qty*item.weight,2)+' '+item.unit;
  let name=unitName(item.label);
  const variants={'merguez':'merguez','quart de pot':'quarts de pot','pot entier':'pots entiers','demi-pot':'demi-pots','portion pesée':'portions pesées','grande tranche':'grandes tranches','tranche fine':'tranches fines','tranche épaisse':'tranches épaisses','petite portion':'petites portions','grand pot':'grands pots','grand pavé':'grands pavés','grand steak':'grands steaks','petite boîte':'petites boîtes','petit pot':'petits pots','petit œuf':'petits œufs','gros œuf':'gros œufs','petite brioche':'petites brioches','petite part':'petites parts','petit verre':'petits verres','grand carré':'grands carrés','petit paquet':'petits paquets','noix':'noix','cerneau':'cerneaux','morceau':'morceaux','pavé':'pavés','c. à soupe':'c. à soupe','c. à café':'c. à café','gros':'gros'};
  if(item.qty>=2)name=(Object.hasOwn(variants,name)?variants[name]:null)||(/^[23] œufs|^lot de/.test(name)?name:name+'s');
  const label=/^[23] œufs|^lot de/.test(name)?fmt(item.qty,2)+' × '+name:fmt(item.qty,2)+' '+name;
  return isByCount(item)?label:label+' · '+fmt(item.qty*item.weight,2)+' '+item.unit;
}
function titleFor(list){
  return list.length<=2?list.map(i=>i.name).join(' + '):`${list[0].name} + ${list.length-1} aliments`;
}
function closeSheet(){
  if(sheet.contains($('#toast')))document.body.append($('#toast'));
  if(sheet.open)sheet.close();
  document.body.classList.remove('locked');
  sheet.replaceChildren();modal='';editor=null;foodBatch=null;draft=null;
  if(lastFocus?.isConnected)lastFocus.focus({preventScroll:true});
  onNewDay();
  mmCloud?.flushView().catch(()=>{});
}
function dismiss(){
  if(modal==='confirm'){if(confirmAction?.back)confirmAction.back();else closeSheet();return}
  if(modal==='editFood'&&foodOrigin==='choose'&&draft?.items.length){choose();return}
  if(draft&&['choose','manualMenu','portion','recap','manual','paste','foodReview'].includes(modal)&&
     (draft.raw||draft.changed)){
    const old=modal;
    confirmDialog('Fermer la saisie ?','Les modifications en cours seront perdues.','Quitter',closeSheet,()=>returnTo(old));return;
  }
  closeSheet();
}
function returnTo(m){
  if(m==='portion'&&editor)portionView();
  else if(m==='choose')choose();
  else if(m==='manual')manualView();
  else if(m==='manualMenu')manualMenu();
  else if(m==='paste')pasteView();
  else if(m==='foodReview')reviewList(parsePlate(draft.raw).list);
  else recap();
}

function show(m,title,body,actions='',back='',subtitle=''){
  openSheet(m,`<div class="sheetHead">${back?mini(back,'back','Retour'):''}<div class="grow">
    ${subtitle?`<span class="eyebrow">${esc(subtitle)}</span>`:''}<h2 tabindex="-1" id="sheetTitle">${esc(title)}</h2></div>
    ${mini('close','close','Fermer')}</div>
    <div class="sheetBody">${body}</div>${actions?`<div class="sheetFoot">${actions}</div>`:''}`);
}
function openSheet(m,markup){
  if(!sheet.open)lastFocus=document.activeElement;
  modal=m;
  if(sheet.contains($('#toast')))document.body.append($('#toast'));
  clearNotice();
  sheet.dataset.view=m;
  sheet.innerHTML=markup;
  document.body.classList.add('locked');
  if(!sheet.open)sheet.showModal();
  $('#sheetTitle').focus({preventScroll:true});
  sheet.scrollTop=0;$('.sheetBody').scrollTop=0;
}
function confirmDialog(title,msg,yes,fn,back){
  confirmAction={fn,back};
  show('confirm',title,`<p>${esc(msg)}</p>`,button('no','Annuler')+button('yes',esc(yes),'danger'));
}
function dayLabel(){return draft.d===today()?'Aujourd’hui':dateFormat(draft.d,{day:'numeric',month:'long',year:'numeric'})}
function newItem(food,idx=0){
  const special=data.units[food.id];
  const chosen=special&&idx===0?special.label:food.units[idx][0];
  const unit=food.units.find(([n])=>n===chosen)||food.units[0];
  const weight=special?.label===unit[0]?special.weight:unit[1];
  return {id:food.id,name:food.name,label:unit[0],qty:1,weight,unit:food.unit||'g',nutrition:[...food.nutrition]};
}
function forItem(item){
  return Object.fromEntries(keys.map((k,i)=>[k,isByCount(item)?item.qty*item.nutrition[i]:item.qty*item.weight*item.nutrition[i]/100]));
}
// Toutes les entrées du journal sont des instantanés, indépendants de Ma cuisine.
async function replaceRecord(d,index,replacement,feedback,refresh){
  const before=lines(d);
  if(!before[index])return;
  const after=before.slice();
  if(replacement)after[index]={...replacement,_mmid:before[index]._mmid,_mmorder:before[index]._mmorder};else after.splice(index,1);
  const save=list=>commit({days:{...data.days,[d]:list}});
  if(!await save(after))return;
  refresh();
  notice(feedback,async()=>{
    if(JSON.stringify(lines(d))!==JSON.stringify(after)){notice('La liste a changé.');return}
    if(!await save(before))return;
    if(page!=='settings')render();
    if(modal==='detail'&&day===d)detail(index);
    notice('Suppression annulée');
  });
}
async function trashRecord(ref){
  const [d,n]=ref.split('|'),index=Number(n),r=lines(d)[index];
  if(!r)return;
  const fromDetail=modal==='detail';
  const remove=()=>replaceRecord(d,index,null,'Entrée supprimée',()=>{if(sheet.open)closeSheet();render()});
  if(r.items?.length>1){
    confirmDialog('Supprimer le repas entier ?',`« ${r.nom} » contient ${r.items.length} ingrédients. Les totaux du jour seront recalculés.`,
      'Supprimer',remove,()=>fromDetail?detail(index):closeSheet());
  }else await remove();
}
async function removeIngredient(i){
  const index=viewIndex,r=lines()[index];
  if(!r?.items?.[i]||r.items.length<2)return;
  const items=r.items.filter((_,k)=>k!==i);
  const nom=r.nom===titleFor(r.items)?titleFor(items):r.nom;
  const updated={...r,items,nom,...nutritionFor(items,mealRatio(r))};
  await replaceRecord(day,index,updated,'Aliment retiré',()=>{render();detail(index)});
}
function detail(index){
  viewIndex=index;draft=null;
  const r=lines()[index];if(!r)return;
  const ratio=mealRatio(r),shared=ratio!==1;
  show('detail',r.nom,`
    ${stats(r,!!r.items?.length)}
    ${r.items?.length?`<div class="detailList"><h3>${shared?'Ma portion · '+partDescription(r):'Composition'}</h3>
      ${r.items.map((it,i)=>`<div class="row"><span class="grow">${esc(it.name)}<span class="sub">${esc(measureText({...it,qty:it.qty*ratio}))}</span></span>
        <span>${energy(nutritionFor([it],ratio))}</span>${r.items.length>1?mini('removeIngredient','trash','Retirer '+it.name+' du repas',i,'remove'):''}</div>`).join('')}</div>`:''}
    ${button('edit',icon('edit',18)+' Modifier le repas','secondary full')}
    ${button('mealToRecipe',icon('book',18)+' Créer une recette','plain full')}
    ${button('remove',icon('trash',18)+(r.items?.length>1?' Supprimer le repas entier':' Supprimer du journal'),'plain bad full')}`,
    button('copyMeal',icon('plus',18)+' Reprendre aujourd’hui','primary'),'',[dateTitle(day),r.heure].filter(Boolean).join(' · '));
}

function exportData(){
  const raw={};
  if(readOnly&&!liveCloud){
    for(const [k,id] of Object.entries(KEYS))raw[k]=localStorage.getItem(id);
  }
  const link=document.createElement('a');
  const obj=readOnly&&!liveCloud?{app:'MesMacros',version:'recovery',raw}:{app:'MesMacros',version:liveCloud?5:4,data,...(liveCloud?{exportedAt:new Date().toISOString(),sync:{pending:cloudDetails.pending,conflicts:cloudDetails.conflicts}}:{})};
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
  const unit=x=>x==='g'||x==='ml'||x==='portion';
  const measure=x=>obj(x)&&str(x.label)&&range(x.weight,10000);
  const item=x=>measure(x)&&id(x.id)&&str(x.name)&&range(x.qty,999)&&unit(x.unit)&&(x.unit!=='portion'||x.weight===1)&&array(x.nutrition);
  const weight=x=>x==null||validWeight(x);
  const rec=x=>obj(x)&&str(x.nom)&&okValues(keys.map(k=>x[k]))&&(x.heure==null||str(x.heure))&&
    weight(x.totalWeight)&&(x.share==null||validShare(x.share))&&(x.servings==null||range(x.servings,x.parts))&&
    (x.items==null||(Array.isArray(x.items)&&x.items.every(item)&&validParts(x.parts)));
  const records=a=>Array.isArray(a)&&a.every(rec);
  const food=f=>obj(f)&&id(f.id)&&str(f.name)&&unit(f.unit)&&array(f.nutrition)&&Array.isArray(f.units)&&f.units.length>0&&
    f.units.every(u=>Array.isArray(u)&&str(u[0])&&range(u[1],10000))&&
    (f.unit!=='portion'||(f.units.length===1&&f.units[0][1]===1))&&
    (!Object.hasOwn(f,'favorite')||typeof f.favorite==='boolean')&&
    (!Object.hasOwn(f,'perPortion')||typeof f.perPortion==='boolean');
  const recipe=r=>obj(r)&&str(r.nom)&&Array.isArray(r.items)&&r.items.length>0&&r.items.every(item)&&validParts(r.parts)&&weight(r.totalWeight)&&(r.defaultServings==null||range(r.defaultServings,r.parts));
  const d=o?.data;
  return o?.app==='MesMacros'&&[3,4].includes(o.version)&&obj(d)&&obj(d.days)&&obj(d.goals)&&obj(d.units)&&obj(d.wins)&&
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
  if(liveCloud){
    try{
      if(file.size>15e6)throw Error('Fichier trop volumineux.');
      const obj=JSON.parse(await file.text());
      if(obj?.version!==5||obj?.sync?.pending||obj?.sync?.conflicts||!validBackup({...obj,version:4}))throw Error('Choisis une sauvegarde V5 sans changements en attente ni conflits.');
      const target=clone({...DEFAULT,...obj.data});
      const plan=await mmCloud.prepareRestore(target);
      if(!plan.changes){notice('Cette sauvegarde correspond déjà au Cloud.');return}
      confirmDialog('Restaurer le Cloud ?','La sauvegarde entraînera '+plan.puts+' ajout(s) ou modification(s) et '+plan.deletes+' suppression(s). Le Cloud actuel sera remplacé sur les éléments concernés. Exporte d’abord ta sauvegarde actuelle. Toute modification concurrente annule la restauration entière.','Confirmer la restauration',async()=>{
        saving=true;document.body.classList.add('saving');
        try{await mmCloud.applyRestore(plan);closeSheet();day=today();goto('today');notice('Sauvegarde restaurée et synchronisée.')}
        catch(e){notice(e.message||'Restauration non confirmée. Synchronise avant de réessayer.')}
        finally{saving=false;document.body.classList.remove('saving')}
      });
    }catch(e){notice(e.message||'Sauvegarde invalide.')}
    return
  }
  try{
    if(file.size>15e6)throw Error();
    const obj=JSON.parse(await file.text());
    if(!validBackup(obj?.version===5?{...obj,version:4}:obj))throw Error();
    const extras=[obj.data.roles?'les rôles':'',obj.data.recipes?'les recettes':'',obj.data.edits?'les fiches modifiées':''].filter(Boolean);
    confirmDialog('Restaurer la sauvegarde ?',`Cette copie contient ${Object.keys(obj.data.days).length} jours de journal. Elle remplacera le journal, les aliments personnels et les réglages${extras.length?', ainsi que '+extras.join(', '):''} sur cet appareil.`,'Restaurer',async()=>{
      if(await commit(mergeOldMeals({removed:[],savedFoods:[],...obj.data}))){closeSheet();day=today();goto('today');notice('Sauvegarde restaurée')}
    });
  }catch{notice('Sélectionne une sauvegarde JSON exportée par Mes Macros 3 ou 4.')}
}
function readInputs(form,blank=false){
  const values=keys.map(k=>{
    const v=form.querySelector(`[name="${k}"]`).value.trim();return !v&&blank?0:number(v);
  });
  if(!okValues(values)||!values.some(x=>x>0))throw Error('Vérifie les quatre valeurs. Renseigne au moins une valeur positive.');
  return Object.fromEntries(keys.map((k,i)=>[k,values[i]]));
}
async function sendManual(){
  const form=$('#manualForm'),nom=form.elements.nom.value.trim();
  await saveRows([{nom:nom||'Repas '+(lines(draft.d).length+1),...readInputs(form,true)}]);
}
async function submitForm(f){
  if(f.id==='castForm')await saveCast(f);
  if(f.id==='foodForm'){
    try{await saveFood(f)}
    catch(e){const error=$('#editError');if(!error)throw e;error.textContent=e.message;error.scrollIntoView({block:'nearest'})}
    return;
  }
  if(f.id==='goals'){
    const goals=readInputs(f);
    if(!keys.every(k=>goals[k]>0&&goals[k]<=1e6))throw Error('Chaque objectif doit être supérieur à zéro.');
    if(await commit({goals,motion:$('#animations').checked})){render();notice('Réglages enregistrés')}
  }
  if(f.id==='manualForm')await sendManual();
}
async function action(go,v){
  const i=Number(v);
  switch(go){
    case 'today':day=today();goto(go);break;
    case 'roles':day=today();goto('roles');break;
    case 'roleMinus':case 'rolePlus':await stepRole(i,go==='rolePlus'?1:-1);break;
    case 'editCast':editCast();break;
    case 'moreCast':{
      $('#castInputs').insertAdjacentHTML('beforeend',castField(''));castLabels();
      $('.castField:last-child input').focus();break;
    }
    case 'dropCast':if(document.querySelectorAll('.castField').length>1){document.querySelectorAll('.castField')[i].remove();castLabels()}break;
    case 'kitchen':showKitchen();break;
    case 'kitchenFood':startDraft();openPortion(v,-1,'');break;
    case 'kitchenRecipe':loadRecipe(i);break;
    case 'kitchenPaste':startDraft();draft.fromKitchen=true;pasteView();break;
    case 'createRecipe':startRecipe();break;
    case 'composeRecipe':draft.composing=true;draft.alsoRecipe=true;choose();break;
    case 'editRecipe':startRecipe(data.recipes[i],i);break;
    case 'deleteRecipe':removeRecipe(i);break;
    case 'mealToRecipe':editMealAsRecipe();break;
    case 'bin':showBin();break;

    case 'settings':goto(go);break;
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
    case 'choose':choose();break;
    case 'manualMenu':manualMenu();break;
    case 'pickRecipe':pickRecipe(i);break;
    case 'previousChoice':{
      const previous=draft.previous;draft=previous.draft;savedScroll=previous.scroll;choose();break;
    }
    case 'fastFood':case 'lessFood':fastPick(v,go==='fastFood'?1:-1);break;
    case 'insertRecipe':insertRecipe();break;
    case 'completeRecipe':insertRecipe(true);break;
    case 'portion':openPortion(v);break;
    case 'portionMode':{
      const exact=v==='mass';
      if(editor.exact===exact)break;
      editor.exact=exact;
      if(!Number.isFinite(editor.item.qty*editor.item.weight)){
        editor.item.qty=1;editor.item.weight=editor.opts.find(([label])=>label===editor.item.label)?.[1]||1;
      }
      portionView();if(exact){$('#mass').focus();$('#mass').select()}break;
    }
    case 'setUnit':{
      const ed=editor,[label,weight]=ed.opts[i];
      ed.item.label=label;ed.item.weight=data.units[ed.item.id]?.label===label?data.units[ed.item.id].weight:weight;
      if(!Number.isFinite(ed.item.qty))ed.item.qty=1;
      ed.keep=false;portionView();break;
    }
    case 'setQty':case 'reduce':case 'increase':{
      const n=number($('#amount').value)||0;
      const qty=go==='setQty'?i:go==='reduce'?Math.max(.5,n-1):Math.min(999,n+1);
      $('#amount').value=decimalText(round(qty));updatePortion();break;
    }
    case 'weightToggle':$('#adjust').hidden=!$('#adjust').hidden;
      if(!$('#adjust').hidden){$('#weight').focus();$('#weight').select()}break;
    case 'logItem':await addItem(true);break;
    case 'addItem':await addItem();break;
    case 'recap':recap();break;
    case 'editItem':openPortion(draft.items[i].id,i,'recap');break;
    case 'deleteItem':draft.changed=true;draft.items.splice(i,1);recap();break;
    case 'quantityDown':case 'quantityUp':stepQuantity(v,go==='quantityUp'?1:-1);break;
    case 'shareMode':selectShare(v);break;
    case 'shareFraction':{
      const [amount,total]=fractions[i];draft.share={mode:'fraction',amount,total};
      draft.changed=true;refreshShare();break;
    }
    case 'savePortion':await savePortion();break;
    case 'saveLater':await savePortion(true);break;
    case 'custom':editFood('','choose');break;
    case 'saveList':await saveList();break;
    case 'readClipboard':pasteClipboard();break;
    case 'copyFoodPrompt':copyFoodPrompt();break;
    case 'foodBack':backFromFood();break;
    case 'reuseFood':reuseFood(v);break;
    case 'foodSource':switchFoodSource(v);break;
    case 'editFood':editFood(v);break;
    case 'createFood':editFood('');break;

    case 'moreUnit':{
      $('#foodUnits').insertAdjacentHTML('beforeend',foodUnitRow(['','']));unitLabels();
      $('.foodUnit:last-child input').focus();break;
    }
    case 'dropUnit':if(document.querySelectorAll('.foodUnit').length>1){document.querySelectorAll('.foodUnit')[i].remove();unitLabels()}break;
    case 'undoFood':resetFood();break;
    case 'trashFood':await moveFood(v,true);break;
    case 'restoreFood':await moveFood(v,false);break;
    case 'purgeFood':purgeFood(v);break;
    case 'cancelDelete':{const undo=undoAction;clearNotice();await undo?.();break}
    case 'trashRecord':await trashRecord(v);break;
    case 'removeIngredient':await removeIngredient(i);break;
    case 'manual':manualView();break;
    case 'paste':pasteView();break;
    case 'correctPaste':
      if(draft.changed)confirmDialog('Revenir au texte collé ?','Les modifications de la portion et des ingrédients seront réinitialisées.','Revenir au texte',pasteView,recap);
      else pasteView();
      break;
    case 'parse':checkPaste();break;
    case 'detail':detail(i);break;
    case 'edit':case 'copyMeal':{
      const r=lines()[viewIndex];startDraft(r,go==='edit'?viewIndex:-1);
      if(go==='copyMeal')draft.d=today();
      if(r.items?.length)recap();else manualView();
      break;
    }
    case 'remove':await trashRecord(day+'|'+viewIndex);break;

    case 'yes':await confirmAction?.fn();break;
    case 'no':if(confirmAction?.back)confirmAction.back();else closeSheet();break;
    case 'export':exportData();break;
    case 'resetUnits':confirmDialog('Réinitialiser les mesures ?','Les mesures futures reprendront leurs tailles d’origine. Ton historique sera conservé.','Réinitialiser',async()=>{
      if(await commit({units:{}})){closeSheet();render()}
    });break;
    case 'demoGoal':previewGoal(v);break;
    case 'close':dismiss();break;
  }
}
function handleError(e){console.error(e);notice(e.message||'Vérifie les valeurs saisies.')}
document.addEventListener('click',async e=>{
  const b=e.target.closest('button[data-go]');
  if(b&&!b.disabled&&!saving&&appReady)try{await action(b.dataset.go,b.dataset.v)}catch(err){handleError(err)}
});
document.addEventListener('submit',async e=>{e.preventDefault();if(!appReady||saving)return;try{await submitForm(e.target)}catch(err){notice(err.message)}});
document.addEventListener('input',e=>{
  const t=e.target;
  if(t.form?.id==='foodForm'){
    delete t.dataset.exact;
    if(t.name==='foodName')showFoodMatch(t.value);
    if(t.id==='foodBasis')unitLabels();else updateFoodPreview();
  }
  if(t.id==='kitchenSearch'){
    kitchenQuery=t.value;$('#kitchenList').innerHTML=resultList(kitchenQuery,false);
    if($('#pageScroll').scrollTop>t.parentNode.parentNode.offsetTop)$('#pageScroll').scrollTop=t.parentNode.parentNode.offsetTop;
  }
  if(t.id==='foodSearch'){draft.query=t.value;refreshFoods()}
  if(t.id==='paste'){draft.raw=t.value;$('#parseError').textContent=''}
  if(['amount','weight','mass'].includes(t.id))updatePortion();
  if(['parts','served','fullWeight','servedWeight'].includes(t.id))changeQuantity(t);
  if(t.id==='mealName'){draft.name=t.value;draft.changed=true}

  if(t.form?.id==='manualForm'){draft.manual=Object.fromEntries(new FormData(t.form));draft.changed=true}
});
document.addEventListener('change',e=>{
  const t=e.target;
  if(t.hasAttribute('data-batch')&&foodBatch){
    const row=foodBatch[Number(t.dataset.batch)];
    if(row)row.selected=t.checked;
    updateFoodSelection();
  }
  if(t.id==='day'){
    if(validDay(t.value)&&t.value<=today())day=t.value;
    render();
  }
  if(t.id==='remember')editor.keep=t.checked;
  if(t.id==='alsoRecipe'||t.id==='saveIngredients'){draft[t.id]=t.checked;draft.changed=true;updateReview()}
  if(t.id==='foodBasis')unitLabels();
  if(t.id==='restore'){restore(t.files[0]);t.value=''}
});
sheet.addEventListener('cancel',e=>{e.preventDefault();if(!saving)dismiss()});
sheet.addEventListener('click',e=>{if(saving||e.target!==sheet)return;const b=sheet.getBoundingClientRect();if(e.clientY<b.top||e.clientY>b.bottom||e.clientX<b.left||e.clientX>b.right)dismiss()});
window.addEventListener('storage',e=>{
  if(liveCloud||!Object.values(KEYS).includes(e.key))return;
  clearNotice();
  if(sheet.open){closeSheet();notice('Journal modifié dans une autre fenêtre. Données actualisées.')}
  loadData();data=mmModel.normalizeState(data);render();
});
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&appReady)onNewDay()});
setInterval(()=>{if(appReady)onNewDay()},60000);
startV5();
window.addEventListener('hashchange',()=>{if(appReady)openGoalPreview()});
if('serviceWorker' in navigator&&/^https?:$/.test(location.protocol)){
  window.addEventListener('load',()=>{
    navigator.serviceWorker.register('./service-worker.js',{updateViaCache:'none'}).catch(()=>warning('Cache hors ligne indisponible. Connecte-toi puis recharge la page.'));
  });
}

