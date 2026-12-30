'use strict';
// Le tableau de chaque journée est une copie indépendante de la liste de la saison.
const firstCast = ['Estaing','Vergnaud','Rions','Pentievre','Lequinio'];
const roleKey = name => name.trim().replace(/\s+/g,' ').toLocaleLowerCase('fr');
const activeCast = names => names.map(name=>({name,n:0}));
function validCast(names) {
  return Array.isArray(names) && names.length>0 &&
    names.every(n=>typeof n==='string' && n.trim() && n.length<=48) &&
    new Set(names.map(roleKey)).size===names.length;
}
function validRoles(obj) {
  return !!obj && validCast(obj.names) && obj.days && typeof obj.days==='object' &&
    !Array.isArray(obj.days) && Object.entries(obj.days).every(([d,list])=>
      validDay(d) && Array.isArray(list) && list.every(r=>r && Number.isSafeInteger(r.n) && r.n>=0) &&
      validCast(list.map(r=>r.name)));
}
function castOn(d,roles=data.roles) {
  const saved=roles.days[d]||[];
  if(saved.length && d!==today())return saved;
  const counts=new Map(saved.map(r=>[roleKey(r.name),r.n]));
  const updated=roles.names.map(name=>({name,n:counts.get(roleKey(name))||0}));
  const active=new Set(roles.names.map(roleKey));
  // Un changement en cours de journée ne peut ni effacer ni réattribuer un passage.
  return updated.concat(saved.filter(r=>r.n>0&&!active.has(roleKey(r.name))));
}
const totalRoles = list => list.reduce((t,r)=>t+r.n,0);
function changedRole(roles,d,index,delta){
  const list=castOn(d,roles).map(r=>({...r}));
  const r=list[index];
  if(!r||![-1,1].includes(delta)||r.n+delta<0||!Number.isSafeInteger(r.n+delta))return;
  r.n+=delta;
  const days={...roles.days,[d]:list};
  if(d===today()&&totalRoles(list)===0)delete days[d];
  return {names:roles.names,days};
}
function seasonChange(names){
  const roles={names,days:{...data.roles.days}};
  const d=today();
  if(roles.days[d])roles.days[d]=castOn(d,roles);
  return roles;
}
function stageArt(){
  return `<svg class="stageArt" viewBox="0 0 202 156" fill="none" aria-hidden="true">
   <defs>
    <linearGradient id="glassMask" x1=".2" y1="0" x2=".8" y2="1"><stop stop-color="#cc90ff" stop-opacity=".5"/><stop offset=".45" stop-color="#573595"/><stop offset="1" stop-color="#1c1034"/></linearGradient>
    <linearGradient id="maskEdge" x1="0" y1="0" x2="1" y2=".8"><stop stop-color="#efcdff"/><stop offset="1" stop-color="#a668ff"/></linearGradient>
    <linearGradient id="violetMask" x1="0" y1="1" x2=".7" y2=".1"><stop stop-color="#341548"/><stop offset="1" stop-color="#7e479c"/></linearGradient>
   </defs>
   <g transform="translate(104 79)" stroke="#a870f8">
    <circle r="63" opacity=".21"/><circle r="70" stroke-dasharray="1 5" opacity=".58"/>
    <path d="M-65 -18A67 67 0 0 1 -27 -61M8 66A67 67 0 0 0 60 30" opacity=".73" stroke-width="2"/>
    <path d="M-98 0h52M48 0h47M0 -77v17M0 62v14" opacity=".3"/>
    <circle cx="-89" r="2" fill="#e8c1ff"/><circle cx="79" r="2" fill="#e8c1ff"/>
   </g>
   <g stroke-linejoin="round" stroke-width="2.1">
    <g transform="translate(89 32) rotate(17 33 37)" stroke="#ef9fff">
      <path fill="url(#violetMask)" d="M0 0Q31 14 64 0L62 30Q60 60 32 76Q4 60 2 30Z"/>
      <path d="M11 23q8 6 14 1q-2 12-14-1M53 23q-8 6-14 1q2 12 14-1" fill="#181427"/>
      <path d="M20 55q12-17 24 0q-10-6-24 0" fill="#1b1929"/>
    </g>
    <g transform="translate(53 51) rotate(-17 31 36)" stroke="url(#maskEdge)">
     <path fill="url(#glassMask)" d="M0 0Q32 15 65 0L63 30Q61 63 33 78Q4 64 2 30Z"/>
     <path d="M11 28q8-11 15-1q-8 6-15 1M54 28q-8-11-15-1q8 6 15 1M16 45q16 8 33 0q-15 28-33 0" fill="#110c1e"/>
     <path d="M6 9q20 10 54 0M6 16l2 18" opacity=".64" stroke-width="1"/>
    </g>
   </g></svg>`;
}
const counted = n => n<=1?'rôle effectué':'rôles effectués';
function rolePage(){
  const list=castOn(day),total=totalRoles(list);
  return `<section class="narrow rolesPage">
    <div class="row between roleHeading"><h1>Mes rôles</h1>
    ${day===today()?'<span>'+esc(dateFormat(day,{weekday:'long',day:'numeric',month:'long'}))+'</span>':button('now','Aujourd’hui','plain')}</div>
    <div class="stage">
      <div class="totalRead" aria-live="polite" aria-atomic="true">
        <span class="eyebrow">${day===today()?'Aujourd’hui':esc(dateFormat(day,{day:'numeric',month:'short',year:'numeric'}))}</span>
        <strong id="roleSum">${total}</strong><span id="roleUnit">${counted(total)}</span>
      </div>${stageArt()}
    </div>
    <div class="roleLines">${list.map(({name,n},i)=>`<div class="roleLine${n?' used':''}" data-index="${i}">
       <strong>${esc(name)}</strong>
       ${button('roleMinus',icon('minus',22),'roleKey dec',i,`aria-label="Retirer un rôle pour ${esc(name)}" ${n===0?'disabled':''}`)}
       <span class="roleValue" aria-live="polite">${n}</span>
       ${button('rolePlus',icon('plus',22),'roleKey inc',i,`aria-label="Ajouter un rôle pour ${esc(name)}"`)}
     </div>`).join('')}</div>
    </section>`;
}
async function stepRole(i,delta){
  if(page!=='roles')return;
  if(today()!==lastDay){onNewDay();notice('Date mise à jour. Vérifie le jour avant de compter.');return}
  const roles=changedRole(data.roles,day,i,delta);
  if(!roles||!await commit({roles}))return;
  const list=castOn(day),value=list[i]?.n||0,total=totalRoles(list);
  if(list.length!==document.querySelectorAll('.roleLine').length){render();return}
  const line=$('.roleLine[data-index="'+i+'"]');
  line.classList.toggle('used',value>0);
  $('.dec',line).disabled=!value;
  $('.roleValue',line).textContent=value;
  $('#roleSum').textContent=total;$('#roleUnit').textContent=counted(total);
  touchFeedback();
  if(motionEnabled()){
    $('.roleValue',line).animate?.([{transform:'scale(1.23)',color:'#cea7fe'},{transform:'scale(1)'}],{duration:210});
    $('#roleSum').animate?.([{textShadow:'0 0 26px #be8cfe'},{textShadow:'0 0 12px #be8cfe26'}],{duration:330});
  }
}
function roleSettings(){
  return `<div class="box roleSettings"><div class="row">${badge('stage',0)}
    <div class="grow"><h2>Mes rôles</h2></div>${button('editCast','Modifier','plain','','aria-label="Modifier mes rôles"')}</div>
    <p>${esc(data.roles.names.join(' · '))}</p></div>`;
}
function castField(name){
  return `<div class="row castField"><input required type="text" autocomplete="off" maxlength="48" placeholder="Nom du rôle" value="${esc(name)}">
    ${mini('dropCast','trash','Retirer ce rôle','','remove')}</div>`;
}
function castLabels(){
  const list=document.querySelectorAll('.castField');
  list.forEach((line,i)=>{
    const el=$('input',line);
    el.setAttribute('aria-label','Rôle '+(i+1));
    $('button',line).disabled=list.length<=1;
    $('button',line).setAttribute('aria-label','Retirer '+(el.value||'le rôle '+(i+1)));
    $('button',line).dataset.v=i;
  });
}
function editCast(){
  draft=null;
  show('cast','Mes rôles',`<p>Les journées passées gardent leurs noms. Un rôle déjà compté aujourd’hui reste visible avec son total.</p>
    <form id="castForm"><div id="castInputs">${data.roles.names.map(castField).join('')}</div>
    ${button('moreCast',icon('plus',17)+' Ajouter un rôle','plain full')}</form>`,
    '<button class="primary" form="castForm">Enregistrer les rôles</button>','','Réglages');
  castLabels();
}
async function saveCast(form){
  const names=[...form.querySelectorAll('input')].map(el=>el.value.trim().replace(/\s+/g,' '));
  if(!validCast(names))throw Error('Choisis un nom différent et non vide pour chaque rôle.');
  if(await commit({roles:seasonChange(names)})){
    closeSheet();
    $('.roleSettings p').textContent=names.join(' · ');
    notice('Rôles enregistrés');
  }
}

// Les statistiques relisent les journées sauvegardées, même après un changement
// de saison. Aucun total dérivé n'est écrit dans la sauvegarde.
const stageMonths=['Janvier','Février','Mars','Avril','Mai','Juin','Juillet','Août','Septembre','Octobre','Novembre','Décembre'];
const stageLabels=['Jan','Fév','Mar','Avr','Mai','Juin','Juil','Août','Sep','Oct','Nov','Déc'];
const roleTones=['#c59bff','#64e4c9','#ffadca','#ffc181','#c6bdff'];
const yearNow=()=>Number(today().slice(0,4));
let selectedRoleYear=null,selectedRoleMonth=null;
const roleYear=()=>Math.min(selectedRoleYear??yearNow(),yearNow());
const stageDays=n=>fmt(n,0)+(n<=1?' jour':' jours');
const stageCount=n=>fmt(n,0)+(n<=1?' rôle':' rôles');

function annualRoles(year,roles=data.roles,through=today()){
  const period=()=>({total:0,days:0,counts:new Map()});
  const summary=period(),months=Array.from({length:12},period);
  const dates=Object.keys(roles.days).filter(d=>d.startsWith(year+'-')&&d<=through).sort();
  for(const d of dates){
    const played=roles.days[d].filter(r=>r.n>0);
    if(!played.length)continue;
    const month=months[Number(d.slice(5,7))-1];
    for(const group of [summary,month]){
      group.days++;
      for(const {name,n} of played){
        const key=roleKey(name),prev=group.counts.get(key);
        group.counts.set(key,{name,n:(prev?.n||0)+n});
        group.total+=n;
      }
    }
  }
  return {...summary,months};
}
function selectRoleYear(year){
  if(!Number.isInteger(year)||year<1000||year>yearNow())return;
  selectedRoleYear=year===yearNow()?null:year;
  selectedRoleMonth=null;
}
function roleYearControls(){
  const year=roleYear();
  return `<div class="roleYears" role="group" aria-label="Année des spectacles">
    ${button('roleYear',icon('left',19),'square',-1,`aria-label="Année précédente" ${year<=1000?'disabled':''}`)}
    <strong aria-live="polite">${year}</strong>
    ${button('roleYear',icon('right',19),'square',1,`aria-label="Année suivante" ${year>=yearNow()?'disabled':''}`)}
  </div>`;
}
function moveRoleYear(step){
  if(![-1,1].includes(step))return;
  selectRoleYear(roleYear()+step);
  render();
  const next=$('.roleYears [data-v="'+step+'"]');
  (next.disabled?$('.roleYears button:not(:disabled)'):next).focus({preventScroll:true});
}
function monthColumns(summary,year){
  const max=Math.max(1,...summary.months.map(m=>m.total));
  const now=today().slice(0,7);
  return summary.months.map(({total,days},i)=>{
    const future=year+'-'+String(i+1).padStart(2,'0')>now;
    const label=stageMonths[i]+' '+year;
    const value=future?'À venir':total?stageCount(total)+' sur '+stageDays(days):'Aucun rôle';
    const attrs=`aria-label="${label}, ${value}" aria-pressed="${selectedRoleMonth===i}" ${future||!summary.total?'disabled':'aria-controls="stageBreakdown"'}`;
    const bar=total?`<span class="stageBar" style="height:${total/max*100}%"><b>${total}</b></span>`:'<i></i>';
    return button('roleMonth',`<span class="stageTrack">${bar}</span><span class="monthName">${stageLabels[i]}</span>`,'stageMonth',i,attrs);
  }).join('');
}
function roleBreakdown(summary,year){
  const i=selectedRoleMonth;
  const group=i===null?summary:summary.months[i];
  const period=i===null?'Année '+year:stageMonths[i]+' '+year;
  const order=[...summary.counts.values()].sort((a,b)=>b.n-a.n||a.name.localeCompare(b.name,'fr'));
  const rows=order.map(({name},index)=>{
    const n=group.counts.get(roleKey(name))?.n||0;
    const share=group.total?n/group.total*100:0;
    return `<li><strong>${esc(name)}</strong><span class="stageRatio" aria-hidden="true"><i style="width:${share}%;--tone:${roleTones[index%roleTones.length]}"></i></span><b>${fmt(n,0)}</b></li>`;
  }).join('');
  return `<div class="stageNote">${i===null?
    '<span>Choisis un mois pour voir le détail.</span>':
    `<strong>${stageMonths[i]} · ${group.total?stageCount(group.total)+' · '+stageDays(group.days):'Aucun rôle'}</strong>
    ${button('roleMonth',icon('back',15)+' Année','plain',-1,'aria-label="Revenir à toute l’année"')}`}</div>
    <div class="stageByRole">
      <div class="between"><h2>Par rôle</h2><span>${period}</span></div>
      <ul>${rows}</ul>
    </div>`;
}
function chooseRoleMonth(index){
  if(!Number.isInteger(index)||index< -1||index>11)return;
  const previous=selectedRoleMonth;
  selectedRoleMonth=index===-1||index===previous?null:index;
  const columns=document.querySelectorAll('.stageMonth');
  columns.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===selectedRoleMonth)));
  $('#stageBreakdown').innerHTML=roleBreakdown(annualRoles(roleYear()),roleYear());
  if(index===-1)columns[previous]?.focus({preventScroll:true});
}
function roleStats(){
  const year=roleYear(),summary=annualRoles(year);
  const detail=summary.total?
    `<div id="stageBreakdown" aria-live="polite" aria-atomic="true">${roleBreakdown(summary,year)}</div>`:
    `<div class="stageEmpty"><p>Aucun rôle enregistré en ${year}.</p>
    ${button('roles',icon('stage',18)+' Ouvrir le compteur','secondary')}</div>`;
  return `<section class="box roleReport" aria-label="Bilan des rôles en ${year}">
    <div class="stageTotals">
      <div><h2><strong>${fmt(summary.total,0)}</strong> ${counted(summary.total)}</h2>
      <p>${icon('calendar',16)} ${stageDays(summary.days)} sur scène</p></div>${stageArt()}
    </div>
    <div class="stagePlot" role="group" aria-label="Rôles par mois en ${year}">${monthColumns(summary,year)}</div>
    ${detail}
  </section>`;
}
