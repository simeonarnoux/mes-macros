'use strict';
// Les franchissements se calculent avant l'écriture du repas. Leur trace est
// sauvegardée avec le journal, jamais pendant un rendu ou un aperçu.
function goalEvent(date,before,after,goals,previous){
  const from=sum(before),total=sum(after);
  const seen=previous?.date===date?previous:{};
  if(seen.all)return null;
  const prior=Array.isArray(seen.macros)?seen.macros:[];
  const crossed=keys.slice(1).filter(k=>from[k]<goals[k]&&total[k]>=goals[k]&&!prior.includes(k));
  const complete=keys.every(k=>total[k]>=goals[k]);
  const wasComplete=keys.every(k=>from[k]>=goals[k]);
  const macros=keys.slice(1).filter(k=>prior.includes(k)||from[k]>=goals[k]||total[k]>=goals[k]);
  const all=complete&&!wasComplete;
  if(!complete&&!wasComplete&&macros.every(k=>prior.includes(k)))return null;
  return {all,crossed,total,stamp:{date,macros,all:complete||wasComplete}};
}

function goalSamples(){
  return `<details class="goalSamples">
    <summary>${icon('spark',17)} Tester les animations ${icon('down',16)}</summary>
    <div>${keys.slice(1).map((k,n)=>button('demoGoal',icon(symbols[n+1],18)+labels[n+1],'',k,
    'style="--tone:'+colors[n+1]+'"')).join('')}
    ${button('demoGoal',icon('star',18)+' Journée complète','','all')}</div>
    <p>Les aperçus ne modifient pas ton journal.</p>
  </details>`;
}

function previewGoal(key){
  if(page!=='settings')return;
  if(key==='all')showDailyWin(data.goals,true);
  else if(keys.slice(1).includes(key))showMacroWin([key],true);
}

// Une demande d'aperçu par lien ne doit pas se rejouer au prochain lancement.
function openGoalPreview(){
  if(location.hash!=='#apercu-animations'||sheet.open)return;
  try{window.history.replaceState(window.history.state,'',location.pathname+location.search)}catch{}
  if(page!=='settings')goto('settings');
  const options=$('.goalSamples');
  options.open=true;
  options.scrollIntoView({block:'center'});
  $('[data-v="all"]',options).focus({preventScroll:true});
  previewGoal('all');
}

function celebrate(event){
  if(!event||(!event.all&&!event.crossed.length))return false;
  if(!motionEnabled()){
    const names=event.crossed.map(k=>labels[keys.indexOf(k)]).join(' · ');
    notice(event.all?'4 objectifs atteints':names+' · '+(event.crossed.length>1?'Objectifs atteints':'Objectif atteint'));
  }else if(event.all)showDailyWin(event.total);
  else showMacroWin(event.crossed);
  return true;
}

function goalOrbit(i,index){
  return `<span class="goalOrbit" aria-hidden="true" style="--tone:${colors[i]};--wait:${index*110}ms">
    <svg viewBox="0 0 48 48" fill="none">
      <circle cx="24" cy="24" r="20" stroke="currentColor" opacity=".17" stroke-width="2.4"/>
      <circle class="orbitCharge" cx="24" cy="24" r="20" stroke="currentColor" stroke-width="2.4" pathLength="100" stroke-dasharray="100" stroke-linecap="round" transform="rotate(-90 24 24)"/>
      <circle class="orbitTicks" cx="24" cy="24" r="23" stroke="currentColor" stroke-dasharray="1 3.01"/>
    </svg>${icon(symbols[i],23)}
  </span>`;
}

function showMacroWin(earned,preview=false){
  const indices=earned.map(k=>keys.indexOf(k)),single=indices.length===1;
  const title=single?labels[indices[0]]:earned.length+' objectifs atteints';
  const subtitle=single?'Objectif de '+fmt(data.goals[earned[0]],3)+' g atteint':indices.map(i=>labels[i]).join(' · ');
  const color=single?colors[indices[0]]:colors[0];
  notice('');
  const box=$('#toast');
  box.classList.add('goalNote');
  box.innerHTML=`<div class="goalRibbon${single?'':' multi'}" style="--tone:${color}">
    <span class="goalIcons">${indices.map(goalOrbit).join('')}</span>
    <span class="grow"><strong>${preview?'Aperçu · ':''}${esc(title)}</strong>
      <span>${esc(subtitle)}</span></span>
    <span class="sealCheck">${icon('check',22)}</span></div>`;
  if(!preview)earned.forEach((k,i)=>{
    const meter=$('[data-meter="'+k+'"]');
    if(!meter)return;
    meter.style.setProperty('--wait',i*110+'ms');
    meter.classList.add('meterWon');
  });
}

let winFromCatalog=false;
function showDailyWin(totals,preview=false){
  winFromCatalog=modal==='manage';
  const stamp=preview?'Aperçu du trophée':dateFormat(today(),{weekday:'long',day:'numeric',month:'long'});
  const recap=keys.map((key,i)=>`<div style="--tone:${colors[i]};--wait:${640+i*85}ms">
    <span>${icon(symbols[i],19)}${labels[i]}</span>
    <strong>${fmt(totals[key],i?1:0)} <small>${i?'g':'kcal'}</small></strong></div>`).join('');
  openSheet('won',`
    ${mini('close','close','Fermer','','winClose')}
    <div class="sheetBody">
      <div class="winDate">${esc(stamp)}</div>
      <div class="winLayout">
        ${trophyScene()}
        <div class="winResult">
          <h2 tabindex="-1" id="sheetTitle">${preview?'<span class="winReader">Aperçu · </span>':''}Objectifs atteints</h2>
          <div class="winStats">${recap}</div>
          ${button('close',(preview?'Fermer l’aperçu':'Continuer')+icon('right',19),'primary full')}
        </div>
      </div>
    </div>`);
}

// Les quatre arcs se verrouillent autour de la coupe, dans l'ordre du journal.
function winRing(){
  const point=(r,a)=>{
    const rad=a*Math.PI/180;
    return [round(r*Math.sin(rad)),round(-r*Math.cos(rad))];
  };
  const arc=(r,a,b)=>`M${point(r,a)} A${r} ${r} 0 ${b-a>180?1:0} 1 ${point(r,b)}`;
  const ticks=Array.from({length:121},(_,i)=>{
    const a=2.5*i-150;
    return 'M'+point(130,a)+'L'+point(i%10===0?141:i%5===0?137:134,a);
  }).join('');
  const bands=colors.map((tone,i)=>{
    const a=i*75-147,b=a+69,d=arc(121,a,b),[x,y]=point(121,b);
    return `<g stroke="${tone}" style="--wait:${120+i*135}ms">
      <path d="${d}" stroke-width="5.5" opacity=".15"/>
      <path class="ringTrace" d="${d}" pathLength="100" stroke-dasharray="100" stroke-width="3.5"/>
      <circle class="ringPoint" cx="${x}" cy="${y}" r="2.7" fill="white"/>
    </g>`;
  }).join('');
  return `<g fill="none">
    <g class="winRotor" stroke="#ab7ff9">
      <path d="${ticks}" stroke-width="1.45" opacity=".74"/>
      <path d="${arc(144,-143,-108)}${arc(144,-72,-40)}${arc(144,40,72)}${arc(144,108,143)}" opacity=".58"/>
      <path d="${arc(145,-103,-77)}${arc(145,77,103)}" stroke="#dcc2ff" stroke-width="2.7"/>
      <path d="${arc(110,-155,155)}" stroke-dasharray="1 4.7" stroke-width="2"/>
    </g>
    <path d="${arc(116,-150,150)}" stroke="#ae86ff" opacity=".47"/>
    <g stroke-linecap="round">${bands}</g>
    <g class="winRotor reverse" stroke="#c598ff" opacity=".74">
      <path d="${arc(101,-97,-26)}${arc(101,26,97)}${arc(101,116,161)}${arc(101,-161,-116)}"/>
      <path d="${arc(101,-22,22)}" stroke-width="2" stroke="#e6c6ff"/>
    </g>
    <g stroke="#c6a4ff" stroke-width="1.35"><path d="M-78 121l14 7h30m68 0h30l14-7"/>
      <circle cx="-64" cy="128" r="2" fill="#edddff"/><circle cx="64" cy="128" r="2" fill="#edddff"/>
    </g>
    <text class="winScore" x="0" y="134" text-anchor="middle" fill="#ead6ff">4 / 4</text>
  </g>`;
}

function trophyScene(){
  const handle=`<path d="M47-54H80Q88-54 86-44Q81-1 35 6L41-6Q71-12 74-43H48Z"
    fill="url(#cupEdge)" stroke="#d4afff" stroke-width="1.2"/>
    <path d="M51-52H80Q86-52 84-45L77-41L80-48H52ZM42-5Q66-12 72-33Q71-10 42 1Z" fill="#f3dcff" opacity=".67"/>
    <path d="M74-43L82-48H49L47-43ZM82-30Q74-4 38 6L39 2Q68-3 82-30" fill="#6630bb"/>`;
  const stars=[[-90,-65,4],[-59,-59,8],[-44,32,5],[-86,24,3],[-59,76,3],
    [71,-72,5],[81,-50,3],[57,8,7],[63,66,4],[12,-88,3],[26,55,3],[-18,-83,3],[-118,42,3],[123,4,4]];
  const rays=Array.from({length:22},(_,i)=>`<path d="M0 -95V${-124-(i*17)%47}" transform="rotate(${i*137.5})" style="--wait:${490+(i%6)*53}ms"/>`).join('');
  return `<svg class="winArt" viewBox="-180 -150 360 300" fill="none" aria-hidden="true" focusable="false">
    <defs>
      <radialGradient id="cupHalo">
        <stop stop-color="#dfbbff"/><stop offset=".33" stop-color="#9d50ff" stop-opacity=".85"/>
        <stop offset=".65" stop-color="#8035ff" stop-opacity=".28"/><stop offset="1" stop-color="#7e32fc" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="cupEdge">
        <stop stop-color="#9762ff"/><stop offset=".14" stop-color="#f9eeff"/><stop offset=".34" stop-color="#b076ff"/>
        <stop offset=".54" stop-color="#ffefff"/><stop offset=".77" stop-color="#b282ff"/><stop offset=".92" stop-color="#8250dc"/>
        <stop offset="1" stop-color="#f4cbff"/>
      </linearGradient>
      <linearGradient id="cupGlass" x1=".15" y1="0" x2=".85" y2="1">
        <stop stop-color="#f5dfff"/><stop offset=".23" stop-color="#bf8dff"/><stop offset=".52" stop-color="#8140f0"/>
        <stop offset=".82" stop-color="#4f1caa"/><stop offset="1" stop-color="#c592ff"/>
      </linearGradient>
      <linearGradient id="cupBeam">
        <stop stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".72"/>
        <stop offset=".59" stop-color="#fff" stop-opacity=".92"/><stop offset="1" stop-color="#fff" stop-opacity="0"/>
      </linearGradient>
      <clipPath id="cupFace"><path d="M-56-61H56L48-14L32 10L0 29L-32 10L-48-14Z"/></clipPath>
    </defs>
    <circle class="trophyHalo" r="158" fill="url(#cupHalo)"/>
    <g class="winRays" stroke="#ebccff" stroke-linecap="round">${rays}</g>
    ${winRing()}
    <g class="winCup">
      <ellipse cx="0" cy="85" rx="60" ry="7" fill="url(#cupHalo)"/>
      <g>${handle}</g><g transform="scale(-1 1)">${handle}</g>
      <path d="M-14 17H14L9 28L13 48L29 57H-29L-13 48L-9 28Z" fill="url(#cupEdge)" stroke="#efdaff" stroke-width="1.1"/>
      <path d="M-11 25L3 31L-8 47L-23 55L-11 46L-8 32ZM4 26L12 48L24 54L4 48Z" fill="#6c2abc" opacity=".85"/>
      <path d="M-18 17H18L10 30H-10Z" fill="#6a28d7" stroke="#c596ff"/>
      <path d="M-12 29H12L10 34H-10Z" fill="url(#cupEdge)"/>
      <path d="M-56-61H56L48-14L32 10L0 29L-32 10L-48-14Z" fill="url(#cupGlass)" stroke="#f8eaff" stroke-width="1.8"/>
      <g clip-path="url(#cupFace)">
        <path d="M-57-61L-25-57L-42-21L-31 13L-52-12Z" fill="#f3ceff" opacity=".73"/>
        <path d="M-53-57L-42-21L-48-14L-25-47L-31-59Z" fill="#fff" opacity=".7"/>
        <path d="M-40-58L-17-1L0 29L-31 10L-43-21Z" fill="#bc7eff" opacity=".7"/>
        <path d="M-56-56L-21-46L0-56L26-44L52-56Z" fill="#fff" opacity=".32"/>
        <path d="M57-60L35-55L42-23L29 3L-2 30L34 11L52-18Z" fill="#c590ff"/>
        <path d="M57-59L48-12L42-23Z" fill="#f7eaff"/>
        <path d="M32-59L20-10L0 29L31 8L43-22Z" fill="#5423c5" opacity=".88"/>
        <path d="M-32 10L-17-1L0 12L29 1L0 29Z" fill="#deb1ff" opacity=".48"/>
        <path d="M-45-13L-31 9L0 27L-17 8Z" fill="#f7dcff" opacity=".68"/>
        <path d="M-35-53L-16-3L-3 20M34-53L17-4L4 19" stroke="#eddbff" opacity=".4"/>
        <path d="M-28-12L-17-39L0-21L17-39L28-12H20L14-26L0-10L-14-26L-20-12Z" fill="#441292" opacity=".8" transform="translate(0 2.5)"/>
        <path d="M-28-12L-17-39L0-21L17-39L28-12H20L14-26L0-10L-14-26L-20-12Z" fill="#fff9ff"/>
        <path class="bowlFlash" d="M-40-67H10L-28 33H-78Z" fill="url(#cupBeam)"/>
      </g>
      <path d="M-59-67Q0-73 59-67L57-59Q0-53-57-59Z" fill="url(#cupEdge)" stroke="#f9eaff" stroke-width="1.6"/>
      <ellipse cx="0" cy="-66" rx="57" ry="3.5" fill="#7933c5" stroke="#fff1ff" stroke-width="1.4"/>
      <path d="M-32 54H32L39 76H-39Z" fill="url(#cupGlass)" stroke="#d5aeff" stroke-width="1.4"/>
      <path d="M-32 54H32L25 61H-25Z" fill="url(#cupEdge)"/>
      <path d="M-25 61H25L28 73H-28Z" fill="#431598"/>
      <path d="M-31 56L-25 61L-29 74H-37Z" fill="#ddaaff"/>
      <path d="M-41 74H41L44 80H-44Z" fill="url(#cupEdge)" stroke="#f7e9ff"/>
      <path d="M-4 67L0 63L4 67L0 71Z" fill="#f9eaff"/>
      <path d="M-18 67H-8M8 67H18" stroke="#c198ff"/>
    </g>
    ${stars.map(([x,y,r],i)=>`<g transform="translate(${x} ${y}) scale(${r/8})">
      <path class="winGlimmer" d="M0-11Q.8-.8 9 0Q.8.8 0 11Q-.8.8-9 0Q-.8-.8 0-11" style="--wait:${620+i*74}ms" fill="#fffaff"/>
    </g>`).join('')}
  </svg>`;
}
