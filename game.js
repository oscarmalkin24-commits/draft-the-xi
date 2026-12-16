'use strict';
(() => {
const $=id=>document.getElementById(id), data=window.DRAFT_DATA, engine=window.XISeason, settings=window.XISetup, positions=window.XIPositions, positionData=window.XIPositionData;
if(!data||!engine||!window.XIRatings||!settings||!positions){$('start').disabled=true;$('pool-stats').textContent='The game data didn’t load. Refresh to try again.';return;}
const {meta,clubs}=data, codes=Object.keys(meta.leagues), full=(1<<codes.length)-1;
const years=[...new Set(clubs.map(c=>c[1]))].sort();
const seasonRating=window.XIRatings.create(clubs), peak=new Map();
for(const c of clubs)for(const p of c[5])peak.set(p[2],Math.max(peak.get(p[2])||0,seasonRating(p,c)));
const playerRating=(p,c)=>cfg.rating==='prime'?peak.get(p[2]):seasonRating(p,c);
const badge=(rating,style='')=>{const badge=node('span',String(rating),`rating ${style}`);badge.title=`${rating} overall · game estimate`;badge.setAttribute('aria-label',`Overall rating ${rating}, game estimate`);return badge;};
let ratingsVisible=true, livePlay=false, silentRules=false, snakeView=null;
let watching=false, watchRun=null, matchday=0, watchTimer=null, watchPlaying=false, januaryChoice='keep';
const shapes=Object.fromEntries(Object.entries(settings.shapes).map(([key,[rows]])=>[key,rows]));
const roleName={SS:'Second striker',ST:'Striker',LW:'Left wing',RW:'Right wing',LM:'Left midfield',RM:'Right midfield',CM:'Central midfield',CAM:'Attacking midfield',DM:'Defensive midfield',LB:'Left back',RB:'Right back',CB:'Centre back',LWB:'Left wing-back',RWB:'Right wing-back',GK:'Goalkeeper'};
const {group}=positions;
const posRecord=(p,c)=>positions.record(p,c,positionData);
const rolesFor=(p,c)=>posRecord(p,c)?.[0]||[];
const fitRole=(p,c,r)=>positions.fit(p,r,rolesFor(p,c));
const fitNames={natural:'Natural',near:'Good cover',cover:'Out of position',broad:'Broad position only',out:'Out of position'};
const positionLabel=(p,c)=>rolesFor(p,c).join(' / ')||p[1];
const positionTitle=(p,c)=>{const record=posRecord(p,c);return record?`${positionLabel(p,c)} · ${record[1]==='season'?'Role(s) seen this club-season, sampled matches':'Career positions, not season-specific'}`:p[1]==='GK'?'Goalkeeper':`${groupName[p[1]]} · exact role not sourced`;};
const pickFits=(p,c,r)=>p[1]===group(r)||fitRole(p,c,r)==='natural';
const effective=(d,r)=>Math.max(1,playerRating(d.player,d.club)-positions.penalty(d.player,r,rolesFor(d.player,d.club)));
let swapMode=false, swapFrom=null;
const canSwap=()=>phase==='draft'&&!busy&&total()>=2&&(!snakeView||snakeView.done&&snakeView.online);
function handleSwap(i){
 if(!canSwap()||!draft[i])return;
 if(swapFrom===null){swapFrom=i;renderPitch();$('pitch').querySelector(`[data-slot="${i}"]`)?.focus({preventScroll:true});return;}
 const first=swapFrom;swapFrom=null;swapMode=false;
 if(i!==first){[draft[i],draft[first]]=[draft[first],draft[i]];note(`Swapped ${draft[first].player[0]} and ${draft[i].player[0]}.`);notifyProgress();}
 render();$('swap-positions').focus({preventScroll:true});
}
$('swap-positions').onclick=()=>{if(!canSwap())return;swapMode=!swapMode;swapFrom=null;renderPitch();if(swapMode)$('pitch').querySelector('.filled:not(:disabled)')?.focus({preventScroll:true});};
const groupName={GK:'Goalkeeper',DF:'Defender',MF:'Midfielder',FW:'Forward'};
const budgets={easy:3,normal:1,hard:0};
const node=(t,s,c)=>{const n=document.createElement(t);if(s!==undefined)n.textContent=s;if(c)n.className=c;return n;};
const clubName=c=>c[2].replace(/\s+(?:F\.C\.|A\.F\.C\.|C\.F\.)$/,'');
const fmt=new Intl.NumberFormat('en-GB');
const seedWord=()=>crypto.getRandomValues(new Uint32Array(1))[0];
let mask=1<<codes.indexOf('ENG-PL'), shape='4-3-3', mode='squad', seed=seedWord(), challenge=false, legacy=false;
let started=false, draft=[], target=null, candidate=null, draw=null, pool=[], busy=false, timer=null, result=null, rerolled=0, rejected=[];
const rows=()=>[...shapes[shape],['GK']];
const seats=()=>rows().flat();
const total=()=>draft.filter(Boolean).length;

const samePlayer=(a,b)=>a[2]===b[2]||a[0]===b[0];
const used=p=>snakeView?.used.ids.has(p[2])||snakeView?.used.names.has(p[0])||draft.some(d=>d&&samePlayer(d.player,p))||cpu.some(team=>team.some(d=>samePlayer(d.player,p)));
const fits=(p,c=draw)=>!used(p)&&(!snakeView||snakeView.allowed.has(p))&&(mode==='slot'?target!==null&&pickFits(p,c,seats()[target]):seats().some((r,i)=>!draft[i]&&pickFits(p,c,r)));
const focus=id=>$(id).focus({preventScroll:true});
const note=text=>{$('toast').textContent=text;};
const options={
 mode:[['squad','Squad First'],['slot','Position First']],difficulty:[['easy','Easy'],['normal','Normal'],['hard','Hard']],
 show:[['1','Shown'],['0','Blind']], rating:[['season','Season'],['prime','Prime']],
 style:[['classic','Classic'],['snake','Snake vs CPU']],variant:[['standard','Standard XI'],['club','One-Club XI']],
 rerolls:[['0','Off'],['1','1 per draft'],['3','3 per draft']], seats:[20,2,3,4,5,6,7,8,9,10].map(n=>[String(n),String(n)]),
 title:[['none','No title'],['chill','Chill game'],['competitive','Competitive'],['welcome','New players welcome'],['legends','Old-school legends'],['fast','Fast drafters'],['fun','Just for fun']],
 manager:[['0','Off'],['1','On']], europe:[['0','Off'],['1','On']], january:[['0','Off'],['1','On']]
};
const defaults={difficulty:'normal',show:'1',rating:'season',style:'classic',variant:'standard',rerolls:'1',seats:'20',title:'none',manager:'0',europe:'0',january:'0'};
let cfg={...defaults}, from=0, to=years.length-1, dailyDay=null, fixedClub=null, visited=new Set(), cpu=[], cpuLog=[], manager='balanced', january=0, phase='draft';
const optionLabel=(key,value)=>options[key].find(([x])=>x===value)?.[1];
function readChallenge(q=new URLSearchParams(location.search)){
 const v=q.get('v'), m=q.get('pool'), k=q.get('seed'), f=q.get('shape');
 if(!['1','2','3'].includes(v)||!/^[\da-f]{1,8}$/i.test(k||'')||!/^[\da-f]{1,3}$/i.test(m||'')||!Object.hasOwn(shapes,f))return;
 const parsed=parseInt(m,16);if(!parsed||parsed>full)return;
 legacy=v==='1';mask=parsed;seed=parseInt(k,16);shape=f;challenge=true;
 const d=q.get('rules');cfg.difficulty=legacy?'hard':Object.hasOwn(budgets,d)?d:'normal';cfg.rerolls=String(budgets[cfg.difficulty]);mode=!legacy&&q.get('mode')==='slot'?'slot':'squad';
 if(v!=='3')return;
 for(const key of Object.keys(cfg)){const value=q.get(key);if(optionLabel(key,value))cfg[key]=value;}
 const parseIndex=(k,fallback)=>{const t=q.get(k);return /^\d{1,2}$/.test(t||'')&&Number(t)<years.length?Number(t):fallback;};
 from=parseIndex('from',0);to=Math.max(from,parseIndex('to',years.length-1));
 const day=q.get('daily');if(/^\d{4}-\d{2}-\d{2}$/.test(day||'')&&settings.dailySeed(day)===seed){dailyDay=day;applyDaily(day);}
 if(cfg.variant==='club')cfg.style='classic';if(cfg.style==='snake'&&cfg.seats==='20')cfg.seats='2';
}
const chips=codes.map((code,i)=>{
 const b=node('button',meta.leagues[code],'chip');b.type='button';b.dataset.league=code;$('leagues').append(b);
 b.onclick=()=>{mask=1<<i;renderSetup();};return b;
});
const savedLeague=new Option('Saved league mix','saved');savedLeague.hidden=true;
$('league-pick').append(...codes.map(c=>new Option(meta.leagues[c],c)),savedLeague);
$('league-pick').onchange=e=>{const i=codes.indexOf(e.target.value);if(i>=0){mask=1<<i;renderSetup();}};
const choice=(id,title,copy,advanced=false)=>{
 const f=node('fieldset');f.append(node('legend',title));const line=node('div',undefined,'segments');f.append(line);const detail=node('p',copy,'muted');f.append(detail);
 $(advanced?'advanced-segments':'segments').append(f);
 for(const [value,text] of options[id]){const b=node('button',text);b.type='button';b.dataset.setting=id;b.dataset.value=value;line.append(b);b.onclick=()=>{
  if(id==='mode')mode=value;else cfg[id]=value;
  if(id==='difficulty'){cfg.rerolls=String(budgets[value]);cfg.show=value==='hard'?'0':'1';}
  if(id==='variant'&&value==='club')cfg.style='classic';
  if(id==='style'&&value==='snake'){cfg.variant='standard';if(cfg.seats==='20')cfg.seats='2';}
  if(id==='seats'&&value==='20')cfg.style='classic';
  renderSetup();
 };}
};
choice('mode','Draft mode','Position First puts natural choices first, then cover and broad-group options when exact positions are missing.');
choice('difficulty','Difficulty','Easy: 3 re-rolls. Normal: 1. Hard: none and ratings hidden. You can override below.');
choice('rerolls','Club draw re-rolls','Re-roll the current club-season. The allowance is yours for the whole draft.');
choice('show','Player ratings','Blind hides scores and rating sort, but not their effect on matches.');
choice('rating','Ratings basis','Prime takes the best estimated OVR in our full dataset, not a verified career peak.');
choice('variant','Draft challenge','Your first signing locks your club. Later spins prefer seasons you haven’t used.');
choice('style','Pick order','Snake alternates first and last pick each round against 1–9 CPU drafters with a shared player pool. Picking Snake changes 20 teams to 2.');
choice('seats','League teams','Includes you. Your season always has 38 matches; smaller leagues repeat opponents.');
choice('title','Room or challenge title','Choose an optional label for your invite.');
choice('manager','Managers','Choose a tactical style after filling your XI.',true);
choice('europe','European Nights','Finish top seven to play a fictional knockout cup.',true);
choice('january','January window','After 19 games you can take a one-off 50/50 gamble on attack or defence.',true);
const presets=[['All available',0,years.length-1],['2014–19',0,years.findLastIndex(y=>Number(y.slice(0,4))<2020)],['2020s',years.findIndex(y=>y>='2020'),years.length-1],['Modern',years.findIndex(y=>y>='2023'),years.length-1]];
for(const [label,a,b] of presets){const btn=node('button',label);btn.type='button';btn.dataset.era=`${a}-${b}`;btn.onclick=()=>{from=a;to=b;renderSetup();};$('eras').append(btn);}
for(const id of ['era-from','era-to']){$(id).min=0;$(id).max=years.length-1;$(id).step=1;$(id).oninput=e=>{const n=Number(e.target.value);if(id==='era-from'){from=n;to=Math.max(from,to);}else{to=n;from=Math.min(from,to);}renderSetup();};}
for(const s of Object.keys(shapes)){const b=node('button',s);b.type='button';b.dataset.formation=s;b.onclick=()=>{shape=s;renderSetup();};$('formation-buttons').append(b);}
const formationKeys=Object.keys(shapes);$('random-formation').onclick=()=>{let next=shape;while(next===shape)next=formationKeys[Math.floor(Math.random()*formationKeys.length)];shape=next;renderSetup();$('random-formation').focus({preventScroll:true});};
let eligibleClubs=new Set();
function findEligible(){
 const data=new Map();for(const c of pool){const id=clubName(c);if(!data.has(id))data.set(id,{years:new Set(),groups:{GK:new Set(),DF:new Set(),MF:new Set(),FW:new Set()}});const d=data.get(id);d.years.add(c[1]);for(const p of c[5])d.groups[p[1]]?.add(p[0]);}
 const roles=seats().map(group);return new Set([...data].filter(([,d])=>d.years.size>=2&&Object.entries(d.groups).every(([g,players])=>players.size>=roles.filter(r=>r===g).length)).map(([id])=>id));
}
function todayKey(day){return `draft-xi-daily-${day}`;}
function updateToday(){const day=settings.localDate();let complete=false;try{complete=localStorage.getItem(todayKey(day))==='done';}catch{}$('today').textContent=`TODAY / ${complete?'1 of 1 · Complete':'0 of 1'}`;}
function applyDaily(day){cfg={...defaults};from=0;to=years.length-1;mask=full;shape='4-3-3';mode='squad';seed=settings.dailySeed(day);}
function renderSetup(){
 const ls=codes.filter((_,i)=>mask&(1<<i));pool=clubs.filter(c=>ls.includes(c[0])&&c[1]>=years[from]&&c[1]<=years[to]);
 eligibleClubs=cfg.variant==='club'?findEligible():new Set();if(cfg.variant==='club')pool=pool.filter(c=>eligibleClubs.has(clubName(c)));
 ratingsVisible=cfg.show==='1';$('sort').querySelector('[value=rating]').disabled=!ratingsVisible;if(!ratingsVisible&&$('sort').value==='rating')$('sort').value='position';
 const locked=challenge||!!dailyDay;
 chips.forEach((b,i)=>{b.setAttribute('aria-pressed',Boolean(mask&(1<<i)));b.disabled=locked;});
 $('league-pick').disabled=locked;if(ls.length===1)$('league-pick').value=ls[0];else{$('league-pick').value='saved';savedLeague.textContent=dailyDay?'All 12 leagues (Daily Challenge)':mask===full?'All 12 leagues (saved challenge)':`${ls.length} leagues (saved challenge)`;}
 for(const b of document.querySelectorAll('[data-setting]')){const k=b.dataset.setting;b.setAttribute('aria-pressed',b.dataset.value===(k==='mode'?mode:cfg[k]));b.disabled=locked;}
 for(const b of $('eras').children){b.setAttribute('aria-pressed',b.dataset.era===`${from}-${to}`);b.disabled=locked;}
 for(const [id,v] of [['era-from',from],['era-to',to]]){$(id).value=v;$(id).setAttribute('aria-valuetext',years[v]);$(id).disabled=locked;}
 for(const b of $('formation-buttons').children){b.setAttribute('aria-pressed',b.dataset.formation===shape);b.disabled=locked;}$('random-formation').disabled=locked;
 $('shape-description').textContent=settings.shapes[shape][1];
 const preview=$('formation-preview');preview.replaceChildren(...rows().map(roles=>{const row=node('div',undefined,'row');row.append(...roles.map(r=>node('span',r,`pos ${group(r)}`)));return row;}));
 const available=new Set(pool.map(c=>c[1])).size;
 $('era-summary').textContent=`${years[from]} → ${years[to]} · ${available} available season${available===1?'':'s'} in this pool`;
 $('pool-stats').textContent=pool.length?`${ls.length} ${ls.length===1?'league':'leagues'} selected · ${fmt.format(pool.length)} club-seasons${cfg.variant==='club'?` · ${eligibleClubs.size} eligible clubs`:''}`:cfg.variant==='club'?'No eligible One-Club squads in this range. Try a wider era or another league.':'No squads in this range. Try a wider selection.';
 $('start').disabled=!pool.length;$('copy-link').disabled=!pool.length;
 $('challenge-banner').hidden=!locked||livePlay;
 $('challenge-banner').textContent=dailyDay?`Daily Challenge · ${dailyDay} · fixed rules`:`Mate challenge · ${legacy?'older challenge · ':''}shared rules and seed · not live`;
 $('settings-copy').textContent=locked?'Rules are locked for this challenge. Choose New draft to set your own rules.':`All settings lock when you start. Real squad snapshots cover ${years[0]}–${years.at(-1)}; some squads are incomplete.`;
 $('share-summary').textContent=`${cfg.title==='none'?'':`${optionLabel('title',cfg.title)} · `}${shape} · ${cfg.style==='snake'?'Snake vs CPU':'Classic'} · ${cfg.seats} teams · ${seed.toString(16).toUpperCase().padStart(8,'0')}`;
 updateToday();
 if(!silentRules)document.dispatchEvent(new Event('xi-rules'));
}
function renderPitch(){
 const pitch=$('pitch');pitch.dataset.rows=rows().length;pitch.replaceChildren(node('div',undefined,'pitch-art'));let i=0;
 for(const roles of rows()){
  const line=node('div',undefined,'row');
  for(const role of roles){
   const index=i++, pick=draft[index], g=group(role);const b=node('button',undefined,`slot ${g}${pick?' filled':''}`);b.type='button';b.dataset.slot=index;
   const shirt=node('span',undefined,'shirt-label');shirt.append(node('span',role,'pos'));
   const fit=pick?fitRole(pick.player,pick.club,role):null;
   if(pick&&ratingsVisible)shirt.append(badge(effective(pick,role),'rating-pitch'));
   b.append(shirt);
   if(pick){b.append(node('strong',pick.player[0],'name'),node('span',`${positionLabel(pick.player,pick.club)}${['cover','out'].includes(fit)?' · OOP':fit==='near'?' · Cover':''}`,`slot-fit ${fit}`));b.title=`${pick.player[0]} · ${clubName(pick.club)} ${pick.club[1]} · ${positionTitle(pick.player,pick.club)} · ${fitNames[fit]}`;}
   const pickLabel=pick?`: ${pick.player[0]}${ratingsVisible?`, adjusted rating ${effective(pick,role)}`:''}`:'';
   b.setAttribute('aria-label',`${roleName[role]} slot ${index+1}${pickLabel}${pick?`, ${fitNames[fit]}`:''}`);
   b.setAttribute('aria-pressed',swapMode?index===swapFrom:index===target);b.disabled=swapMode?!pick||!canSwap():!!pick||busy||!!(snakeView&&!snakeView.active)||!(mode==='slot'&&!draw||mode==='squad'&&candidate&&pickFits(candidate,draw,role));
   if(!b.disabled&&!swapMode)b.title=`${candidate?'Place '+candidate[0]+' at':'Draft for'} ${roleName[role]}`;
   b.onclick=()=>{if(b.disabled)return;if(swapMode){handleSwap(index);return;}if(mode==='slot'){target=index;renderPitch();renderDraw();$('spin').focus();}else if(candidate){place(candidate,index);}};
   line.append(b);
  }pitch.append(line);
 }
 const strength=$('squad-strength');strength.hidden=!ratingsVisible||!total();strength.replaceChildren();
 if(!strength.hidden){const picks=draft.flatMap((d,i)=>d?[{role:seats()[i],rating:effective(d,seats()[i])}]:[]);for(const [label,g] of [['XI',null],['ATT','FW'],['MID','MF'],['DEF','DF'],['GK','GK']]){const line=picks.filter(d=>!g||group(d.role)===g);const tile=node('div');tile.append(node('span',label),node('strong',line.length?String(Math.round(average(line.map(d=>d.rating)))):'–'));strength.append(tile);}}
 $('shape').textContent=`FORMATION / ${shape}`;$('counter').textContent=`${total()} / 11`;$('progress').value=total();
 const swapButton=$('swap-positions');swapButton.hidden=!canSwap();swapButton.setAttribute('aria-pressed',swapMode);swapButton.textContent=swapMode?'Cancel swap':'Swap positions';
 $('pitch-hint').textContent=swapMode?(swapFrom===null?'Tap the first player to swap.':`Tap another player to swap with ${draft[swapFrom].player[0]}.`):phase!=='draft'?'Lineup locked for the season.':mode==='slot'?'Choose an empty shirt before spinning.':'Pick a player and choose a role on their card or the pitch.';
}
function renderDraw(){
 const n=total(), left=Number(cfg.rerolls)-rerolled, done=n===11&&(!snakeView||snakeView.done), inactive=!!(snakeView&&!snakeView.active);
 document.querySelector('.draft').classList.toggle('squad-landed',!!draw);
 $('draft-title').textContent=done?'Your XI is ready':draw?'Choose your signing':busy?'The wheel is turning':'The club draw';
 $('draft-turn').hidden=!snakeView;$('draft-turn').textContent=snakeView?.text||'';
 $('draw-tag').textContent=done?'DRAFT COMPLETE':`PICK ${String(n+1).padStart(2,'0')} / 11`;
 $('rerolls').textContent=`Re-rolls left: ${left}`;$('reroll').textContent=`Re-roll (${left} left)`;
 $('club').textContent=draw?clubName(draw):busy?'Scanning…':'—';$('season').textContent=draw?draw[1]:'—';
 $('club-meta').textContent=draw?meta.leagues[draw[0]]:done?'All eleven shirts filled.':'';
 $('spin').disabled=inactive||busy||(mode==='slot'&&target===null);$('spin').hidden=!!draw||done;$('spin').textContent=busy?'Spinning…':'Spin the wheel';
 $('reroll').hidden=!draw||left<=0;$('reroll').disabled=inactive;$('sim').hidden=$('watch-season').hidden=!done;$('sim').disabled=$('watch-season').disabled=!!result||phase!=='draft';
 $('rating-label').textContent=ratingsVisible?`${optionLabel('rating',cfg.rating)} OVR · unofficial game estimates`:'Blind draft · ratings still count in matches';
 $('cpu-log').hidden=cfg.style!=='snake';$('cpu-log').textContent=`${done?'Snake draft complete.':`Round ${n+1}: you pick ${n%2?'last':'first'}.`} ${cpuLog.length?cpuLog.join(' · '):'CPU drafters share your pool.'}`;
 $('options').replaceChildren();$('club-sources').replaceChildren();$('picker').hidden=!draw;
 const hint=$('instructions');
 if(inactive&&!done){hint.textContent='Follow the live draft in the room above.';return;}
 if(done){hint.textContent=result?'Your season is in the books.':'Can your XI win all 38?';return;}
 if(!draw){hint.textContent=busy?'Finding a club and season…':mode==='slot'?(target===null?'Select any open shirt on the pitch to start.':`Spinning for ${roleName[seats()[target]]}.`):'Spin for a club-season, then sign one player. You can also press Space.';return;}
 hint.textContent=candidate?`Choose an open shirt for ${candidate[0]}.`:(mode==='slot'?`Pick a player for ${roleName[seats()[target]]}.`:'Select a player to see their available roles.');
 const byName=(a,b)=>a[0].localeCompare(b[0],'en-GB');
 const bySurname=(a,b)=>a[0].split(' ').at(-1).localeCompare(b[0].split(' ').at(-1),'en-GB')||byName(a,b);
 const order=['FW','MF','DF','GK'];
 const sort=$('sort').value;
 const rankFit=p=>{const f=fitRole(p,draw,seats()[target]);return ['natural','near','broad','cover','out'].indexOf(f);};
 const players=preferred(draw[5].filter(p=>fits(p,draw)),draw,mode==='slot'?seats()[target]:null).sort(sort==='name'?bySurname:sort==='rating'&&ratingsVisible?(a,b)=>playerRating(b,draw)-playerRating(a,draw)||byName(a,b):(a,b)=>(mode==='slot'?rankFit(a)-rankFit(b):order.indexOf(a[1])-order.indexOf(b[1]))||byName(a,b));
 for(const player of players){
  const card=node('div',undefined,'option-card');
  const b=node('button',undefined,'option');b.type='button';b.setAttribute('aria-pressed',candidate===player);if(mode==='squad')b.setAttribute('aria-expanded',candidate===player);
  const info=node('span',undefined,'player-info');
  if(ratingsVisible)info.append(badge(playerRating(player,draw)));
  info.append(node('span',candidate===player?'Selected':mode==='slot'?'Sign →':'Select →','action'));
  const pos=node('span',positionLabel(player,draw),`pos card-position ${player[1]}`);pos.title=positionTitle(player,draw);pos.setAttribute('aria-label',pos.title);const name=node('span',undefined,'option-name');name.append(node('strong',player[0]));
  if(mode==='slot')name.append(node('small',fitNames[fitRole(player,draw,seats()[target])],'fit-caption'));
  b.append(pos,name,info);
  b.onclick=()=>{
   if(!draw||!fits(player))return;
   if(mode==='slot'){place(player,target);return;}
   const unselect=candidate===player;candidate=unselect?null:player;render();
   const selected=$('options').children[players.indexOf(player)];const control=selected?.querySelector(unselect?'.option':'.place-role');
   if(control){control.focus({preventScroll:true});control.scrollIntoView({block:'nearest'});}
  };card.append(b);$('options').append(card);
  if(candidate===player&&mode==='squad'){
   const placeBar=node('div',undefined,'place-bar'), roles=node('div',undefined,'place-roles');
   const all=seats(), matches=all.map((role,i)=>i).filter(i=>!draft[i]&&pickFits(player,draw,all[i])).sort((a,b)=>positions.penalty(player,all[a],rolesFor(player,draw))-positions.penalty(player,all[b],rolesFor(player,draw)));
   placeBar.append(node('p',`Assign ${player[0]}`,'overline'),roles);
   for(const i of matches){const role=all[i], siblings=all.filter(r=>r===role);const ordinal=siblings.length>1?` ${all.slice(0,i+1).filter(r=>r===role).length}`:'';
    const choice=node('button',`${role}${ordinal}`,'place-role');choice.type='button';const fit=fitRole(player,draw,role);choice.dataset.fit=fit;choice.title=fitNames[fit];choice.setAttribute('aria-label',`${roleName[role]}${ordinal} for ${player[0]} · ${fitNames[fit]}`);choice.onclick=()=>place(player,i);roles.append(choice);}
   const detail=posRecord(player,draw);
   if(detail){const p=node('div',detail[1]==='season'?'Recorded this season: ':'Career positions: ','position-sources');detail.slice(2).forEach((url,i)=>{if(i)p.append(' · ');const a=node('a',`Source ${i+1}`);a.href=url;a.target='_blank';a.rel='noopener noreferrer';p.append(a);});placeBar.append(p);}
   card.append(placeBar);
  }
 }
 const src=$('club-sources');src.append(document.createTextNode('Squad sources: '));
 draw[4].forEach((url,i)=>{if(i)src.append(document.createTextNode(' · '));const a=node('a',`Wikipedia (${new URL(url).hostname.split('.')[0]})`);a.href=url;a.target='_blank';a.rel='noopener noreferrer';src.append(a);});
}
function render(){renderPitch();renderDraw();}
function preferred(players,club,role){
 if(!role)return players;
 const eligible=players.filter(p=>['natural','near','broad'].includes(fitRole(p,club,role)));return eligible.length?eligible:players;
}
function place(player,index){
 if(index===null||!draw||draft[index]||!pickFits(player,draw,seats()[index])||!fits(player,draw))return;
 swapMode=false;swapFrom=null;
 if(snakeView){if(!snakeView.active)return;snakeView.send({type:'snake-pick',turn:snakeView.turn,slot:index,key:encode({player,club:draw})});return;}
 const round=total();draft[index]={player,club:draw};if(cfg.variant==='club'){fixedClub=clubName(draw);visited.add(draw[1]);}snakeAfter(round);document.querySelector('.draft').classList.remove('rolling');target=null;candidate=null;draw=null;rejected=[];render();
 if(livePlay)document.dispatchEvent(new Event('xi-progress'));
 if(total()===11)$('sim').focus();else if(mode==='slot')$('pitch').querySelector('.slot:not(:disabled)')?.focus();else $('spin').focus();
}
function roll(isReroll){
 if(!started||busy||total()===11||(mode==='slot'&&target===null)||(!isReroll&&draw)|| (isReroll&&(!draw||rerolled>=Number(cfg.rerolls))))return;
 if(snakeView){if(snakeView.active)snakeView.send({type:'snake-roll',turn:snakeView.turn,slot:target,again:isReroll});return;}
 const valid=pool.filter(c=>(!fixedClub||clubName(c)===fixedClub)&&c[5].some(p=>fits(p,c))), skip=isReroll?[...rejected,draw]:rejected;
 const possible=valid.filter(c=>!skip.includes(c));const fresh=possible.filter(c=>!visited.has(c[1]));
 const choices=fixedClub&&fresh.length?fresh:possible;
 if(!choices.length){$('instructions').textContent=isReroll?'No other club-seasons fit this pick. Your re-roll wasn’t spent.':fixedClub?`No eligible ${fixedClub} players left for this pick in the selected range. Start a new draft with a wider era.`:'No players fit the remaining slots. Try a broader pool in a new draft.';return;}
 if(isReroll){rejected=skip;rerolled++;}
 const key=(seed+Math.imul(total()+1,0x9e3779b9)+Math.imul(rejected.length,0x85ebca6b))>>>0;
 const rng=engine.random(key);const next=choices[Math.floor(rng()*choices.length)];
 swapMode=false;swapFrom=null;
 const animate=!matchMedia('(prefers-reduced-motion: reduce)').matches;busy=true;draw=null;candidate=null;render();
 const finish=()=>{busy=false;draw=next;timer=null;document.querySelector('.draft').classList.remove('rolling');render();$('options').firstElementChild?.focus({preventScroll:true});};
 if(!animate){finish();return;}
 document.querySelector('.draft').classList.add('rolling');let step=0;
 function tick(){if(step>=8){finish();return;}const c=choices[Math.floor(rng()*choices.length)];$('club').textContent=clubName(c);$('season').textContent=c[1];timer=setTimeout(tick,48+step++*8);}tick();
}
$('sort').onchange=renderDraw;
function gotoSetup(){$('setup').focus();$('setup').scrollIntoView({block:'start'});}
$('play').onclick=gotoSetup;
$('how-button').onclick=()=>{$('how').open=true;$('how').querySelector('summary').focus();};
function editable(){if(!challenge&&!dailyDay&&!started)return true;note('Choose New draft to change the locked rules.');gotoSetup();return false;}
$('mates').onclick=()=>{gotoSetup();$('copy-link').focus();};
$('one-club').onclick=()=>{if(editable()){cfg.variant='club';cfg.style='classic';renderSetup();gotoSetup();}};
$('europe-home').onclick=()=>{if(editable()){cfg.europe='1';$('advanced').open=true;renderSetup();gotoSetup();}};
$('daily').onclick=()=>{if(started)return;dailyDay=settings.localDate();challenge=false;legacy=false;applyDaily(dailyDay);renderSetup();$('start').click();};
$('start').onclick=()=>{
 if(!pool.length||started)return;
 started=true;for(const id of ['setup','intro','ways','how'])$(id).hidden=true;$('room').hidden=false;
 if(cfg.style==='snake')cpu=Array.from({length:Number(cfg.seats)-1},()=>[]);
 render();if(mode==='slot')$('pitch').querySelector('.slot:not(:disabled)')?.focus();else focus('spin');
};
$('spin').onclick=()=>roll(false);$('reroll').onclick=()=>roll(true);
document.addEventListener('keydown',e=>{if(e.code!=='Space'||e.repeat||e.altKey||e.ctrlKey||e.metaKey||e.target.closest?.('button, input, select, textarea, summary, a, [contenteditable]'))return;const spin=$('spin');if(!started||spin.hidden||spin.disabled)return;e.preventDefault();spin.click();});
$('reset').onclick=()=>{
 clearTimeout(timer);document.querySelector('.draft').classList.remove('rolling');draft=[];swapMode=false;swapFrom=null;target=null;candidate=null;draw=null;busy=false;result=null;snakeView=null;watching=false;watchRun=null;matchday=0;stopWatch();januaryChoice='keep';rerolled=0;rejected=[];legacy=false;started=false;challenge=false;seed=seedWord();
 livePlay=false;cfg={...defaults};dailyDay=null;fixedClub=null;visited.clear();cpu=[];cpuLog=[];phase='draft';manager='balanced';january=0;mask=1<<codes.indexOf('ENG-PL');from=0;to=years.length-1;shape='4-3-3';mode='squad';
 $('sort').value='position';try{history.replaceState(null,'',`${location.pathname}?edition=matchroom`);}catch{}for(const id of ['results','room','season-stage','cup','watch'])$(id).hidden=true;for(const id of ['intro','setup','ways','how'])$(id).hidden=false;note('');renderSetup();focus('play');
};
// Each CPU has the same positional needs as the user, but makes its own
// seeded club draws. All picks reserve that footballer for that team.
const roundGroups=['GK','DF','MF','FW'];
function cpuPick(teamId,round){
 const team=cpu[teamId], needed=seats().filter((_,i)=>!team.some(d=>d.slot===i));
 const rng=engine.random(seed^Math.imul(1+round,0x91ec3a9d)^Math.imul(teamId+1,0x197ffc83));
 const role=needed[Math.floor(rng()*needed.length)];if(!role)return;
 const slot=seats().findIndex((r,i)=>r===role&&!team.some(d=>d.slot===i));
 const offset=Math.floor(rng()*pool.length);
 for(let i=0;i<pool.length;i++){
  const club=pool[(offset+i)%pool.length], list=club[5].filter(p=>pickFits(p,club,role)&&!used(p));
  if(!list.length)continue;list.sort((a,b)=>effective({player:b,club},role)-effective({player:a,club},role));
  const player=list[Math.floor(rng()*Math.min(3,list.length))];team.push({player,club,role,slot});cpuLog.push(`CPU ${teamId+1}: ${player[0]}`);return;
 }
 cpuLog.push(`CPU ${teamId+1} passes (no ${roleName[role].toLowerCase()} available)`);
}
function snakeBefore(round){if(cpu.length&&round%2===1){cpuLog=[];for(let id=cpu.length-1;id>=0;id--)cpuPick(id,round);}}
function snakeAfter(round){if(cpu.length){if(round%2===0){cpuLog=[];for(let id=0;id<cpu.length;id++)cpuPick(id,round);}if(round<10)snakeBefore(round+1);}}
const average=values=>values.length?values.reduce((a,b)=>a+b,0)/values.length:0;
function ratings(entries=draft, style=manager, formation=shape){
 const slots=shapeSlots(formation), picks=entries.flatMap((d,i)=>d?[{d,role:d.role||slots[i]}]:[]);
 const strength=g=>average(picks.filter(({role})=>g.includes(group(role))).map(({d,role})=>(effective(d,role)-74)/16));
 const counts=new Map();for(const {d} of picks)counts.set(d.club,(counts.get(d.club)||0)+1);
 const chemistry=Math.min(.27,[...counts.values()].reduce((s,v)=>s+v*(v-1)*.025,0));
 const formationSlots=shapes[formation].flat();const f=formationSlots.filter(r=>group(r)==='FW').length, d=formationSlots.filter(r=>group(r)==='DF').length;
 const penalty=(11-picks.length)*.10;
 return {attack:1.1+strength(['FW'])*.82+strength(['MF'])*.32+chemistry+(f-2)*.10-penalty+(style==='attack'?.13:style==='defence'?-.06:0),defence:1.13-(picks.some(({d,role})=>role==='GK'&&d.player[1]!=='GK')?.30:0)+strength(['GK','DF'])*.9+strength(['MF'])*.27+chemistry+(d-4)*.10-penalty+(style==='defence'?.13:style==='attack'?-.06:0)};
}
function stage(tag,title,copy,actions){
 $('season-stage').hidden=false;$('stage-tag').textContent=tag;$('stage-title').textContent=title;$('stage-copy').textContent=copy;
 $('stage-actions').replaceChildren(...actions.map(([label,run],i)=>{const b=node('button',label,i===0?'primary':'quiet');b.type='button';b.onclick=run;return b;}));$('stage-title').focus();
}
function simOptions(){return {seats:Number(cfg.seats),cpu:cpu.map(team=>ratings(team,'balanced')),january};}
function playSeason(){
 if(watching){beginWatch(cfg.january==='1'?19:38);return;}
 if(cfg.january!=='1'){finishSeason();return;}
 januaryStage();
}
function resumeSeason(){if(watching){beginWatch(38);return;}finishSeason();}
function januaryStage(){
 phase='january';const half=engine.simulate(seed,ratings(),simOptions()).games.slice(0,19);
 const points=half.reduce((n,g)=>n+(g.result==='W'?3:g.result==='D'?1:0),0);
 stage('MATCH 19 / JANUARY WINDOW','Your halfway call',`${points} points from 19 matches. Each gamble has a 50% chance to boost that line and a 50% chance to weaken it for the final 19 matches. There’s no undo.`,[
  ['Gamble on attack',()=>gamble('attack')],['Gamble on defence',()=>gamble('defence')],['Keep the squad',()=>{if(phase==='january')resumeSeason();}]]);
}
function gamble(line){
 if(phase!=='january')return;phase='january-set';januaryChoice=line;const gain=engine.random(seed^0x644dbf91)()<.5;january={[line]:gain?.25:-.25};
 stage('JANUARY WINDOW / LOCKED',gain?'Transfer gamble paid off':'Transfer gamble backfired',`${line==='attack'?'Attack':'Defence'} ${gain?'improves':'weakens'} for the remaining 19 games.`,[['Finish season →',resumeSeason]]);
}
function startSeason(watch){
 if(total()!==11||result||phase!=='draft'||(snakeView&&!snakeView.done))return;
 swapMode=false;swapFrom=null;
 watching=watch;$('sim').disabled=$('watch-season').disabled=true;
 if(cfg.manager!=='1'){playSeason();renderPitch();return;}
 phase='manager';renderPitch();const pick=style=>()=>{if(phase!=='manager')return;manager=style;playSeason();};
 stage('TOUCHLINE / MANAGER','Appoint your gaffer','Balanced makes no change. Attack-first trades a little defensive strength for attack; defence-first does the reverse.',[['Balanced',pick('balanced')],['Attack-first',pick('attack')],['Defence-first',pick('defence')]]);
}
$('sim').onclick=()=>startSeason(false);
$('watch-season').onclick=()=>startSeason(true);
const notifyProgress=()=>{if(livePlay)document.dispatchEvent(new Event('xi-progress'));};
function tableView(id,table,label){
 const t=node('table'),head=t.createTHead().insertRow();t.setAttribute('aria-label',label);
 for(const h of ['#','Team','W','D','L','GD','Pts']){const c=node('th',h);c.scope='col';head.append(c);}
 const body=t.createTBody();table.forEach((v,i)=>{const tr=body.insertRow();if(v.id===0)tr.className='your-xi';[i+1,v.name,v.w,v.drew,v.l,v.gf-v.ga,v.pts].forEach(x=>tr.insertCell().textContent=x);});$(id).replaceChildren(t);
}
function stopWatch(){clearTimeout(watchTimer);watchPlaying=false;$('watch-toggle').textContent='Play';}
function paintWatch(){
 const last=matchday?watchRun.games[matchday-1]:null, frame=matchday?watchRun.frames[matchday-1]:null;
 $('watch-score').textContent=last?`Your XI ${last.gf}–${last.ga} ${last.opponent}`:'Kick-off awaits';
 $('watch-meta').textContent=`Match ${matchday} / 38${last?` · ${last.home?'Home':'Away'} · ${last.result==='W'?'Win':last.result==='D'?'Draw':'Loss'} · ${frame.find(t=>t.id===0).pts} pts`:''}`;
 const standing=frame?.find(t=>t.id===0);
 metricTiles('watch-summary',[['Points',standing?.pts??0],['Wins',standing?.w??0],['Draws',standing?.drew??0],['Losses',standing?.l??0],['Goal diff.',standing?standing.gf-standing.ga:0]]);
 $('watch-feed-title').hidden=!last;$('watch-feed').replaceChildren(...watchRun.games.slice(Math.max(0,matchday-3),matchday).reverse().map(fixtureRow));$('watch-feed').start=matchday;
 if(frame)tableView('watch-table',frame,'League table so far');else $('watch-table').replaceChildren();
}
let watchLimit=38;
function beginWatch(limit){
 phase='watch';watchLimit=limit;watchRun=engine.simulate(seed,ratings(),{...simOptions(),watch:true});
 $('season-stage').hidden=true;$('watch').hidden=false;$('watch-skip').textContent=limit===19?'Skip to January':'Skip to result';$('watch-room-link').hidden=!livePlay;paintWatch();$('watch-title').focus();
}
function advanceWatch(skip=false){
 if(phase!=='watch')return;
 matchday=skip?watchLimit:matchday+1;
 if(matchday===38){finishSeason();return;}
 paintWatch();notifyProgress();
 if(matchday===watchLimit){stopWatch();$('watch').hidden=true;januaryStage();}
}
function clockWatch(){
 clearTimeout(watchTimer);if(!watchPlaying)return;
 watchTimer=setTimeout(()=>{advanceWatch();clockWatch();},1500/Number($('watch-speed').value));
}
$('watch-toggle').onclick=()=>{if(watchPlaying){stopWatch();return;}watchPlaying=true;$('watch-toggle').textContent='Pause';clockWatch();};
$('watch-next').onclick=()=>{advanceWatch();clockWatch();};$('watch-skip').onclick=()=>advanceWatch(true);$('watch-speed').onchange=clockWatch;
function metricTiles(id,items){const box=$(id);box.replaceChildren();for(const [label,value] of items){const tile=node('div');tile.append(node('strong',String(value)),node('span',label));box.append(tile);}}
function fixtureRow(g){const li=node('li');li.append(node('span',`${g.round} · ${g.home?'H':'A'} · ${g.opponent}`),node('strong',`${g.gf}–${g.ga} ${g.result}`,g.result));return li;}
function finishSeason(){
 if(result)return;stopWatch();$('watch').hidden=true;matchday=38;phase='fulltime';result=engine.simulate(seed,ratings(),simOptions());const {team,rank,table,games}=result;$('sim').disabled=true;$('season-stage').hidden=true;$('results').hidden=false;
 if(dailyDay){try{localStorage.setItem(todayKey(dailyDay),'done');}catch{}updateToday();}
 $('result-title').textContent=team.w===38?'38 wins. Perfect season.':rank===1?'League champions!':`${team.pts} points from 38 matches`;
 $('result-meta').textContent=`Finished ${rank} of ${table.length} · ${shape} · ${team.gf} scored, ${team.ga} conceded${team.l===0?' · Unbeaten':''}${watching?` · Final match: ${games[37].gf}–${games[37].ga} vs ${games[37].opponent}`:''}`;
 metricTiles('scorebox',[['Points',team.pts],['Wins',team.w],['Draws',team.drew],['Losses',team.l],['Goal diff.',team.gf-team.ga]]);
 let streak=0,best=0;for(const g of games){streak=g.result==='W'?streak+1:0;best=Math.max(streak,best);}
 const biggest=games.filter(g=>g.result==='W').sort((a,b)=>(b.gf-b.ga)-(a.gf-a.ga)||b.gf-a.gf)[0];
 metricTiles('season-highlights',[['Clean sheets',games.filter(g=>g.ga===0).length],['Best win streak',best],['Biggest win',biggest?`${biggest.gf}–${biggest.ga} vs ${biggest.opponent}`:'No wins']]);
 $('matchbar').replaceChildren(...games.map(g=>node('i',undefined,g.result)));
 $('fixtures').replaceChildren(...games.map(fixtureRow));
 tableView('league-table',table,'Final league table');
 $('cup').hidden=cfg.europe!=='1';$('cup-body').replaceChildren();
 if(cfg.europe==='1'){
  if(rank>7)$('cup-body').append(node('p','Missed qualification: finish in the top seven to enter.'));
  else {const play=node('button','Play the knockouts →','primary');play.type='button';$('cup-body').append(play);play.onclick=()=>{
   const base=ratings();const bracket=engine.cup(seed,{attack:base.attack+(january.attack||0),defence:base.defence+(january.defence||0)}),last=bracket.at(-1);
   const list=node('ol',undefined,'fixtures');for(const g of bracket){const li=node('li');li.append(node('span',`${g.round} · ${g.opponent}`),node('strong',`${g.gf}–${g.ga}${g.penalties?' · '+(g.won?'won':'lost')+' on pens':''}`));list.append(li);}
   $('cup-body').replaceChildren(node('p',last.won?'European Nights champions!':`Eliminated · ${last.round}`),list);
  };}
 }
 $('result-title').focus();
 if(livePlay)document.dispatchEvent(new Event('xi-progress'));
}
async function copy(text,success){try{await navigator.clipboard.writeText(text);note(success);}catch{note('Copy this: ');const i=node('input');i.className='copy-fallback';i.readOnly=true;i.value=text;i.setAttribute('aria-label','Text to copy');$('toast').append(i);i.focus();i.select();}}
function challengeURL(){const u=new URL(location.href);u.hash='';const q=new URLSearchParams({edition:'matchroom',v:'3',seed:seed.toString(16),pool:mask.toString(16),shape,mode,from:String(from),to:String(to),...cfg});if(dailyDay)q.set('daily',dailyDay);u.search=q.toString();return u;}
$('copy-link').onclick=()=>{if(location.protocol==='file:'){note('Open the hosted game to copy a challenge link.');return;}copy(challengeURL().href,'Challenge link copied. Send it to your mate.');};
$('copy-score').onclick=()=>{if(result){const {team,rank}=result;copy(`Draft the XI · ${team.pts} pts · ${team.w}W ${team.drew}D ${team.l}L · GD ${team.gf-team.ga} · ${rank}/${result.table.length} · challenge ${seed.toString(16)}`,'Result copied. Send it to your mate.');}};
// Live Classic reuses the complete solo draft and season. Room state only carries
// club/player indexes, formation, and bounded season decisions, never account data.
const clubIndex=new Map(clubs.map((c,i)=>[c,i]));
const encode=d=>[clubIndex.get(d.club),d.club[5].indexOf(d.player)];
const ref=p=>Array.isArray(p)&&p.length===2&&p.every(Number.isInteger)?clubs[p[0]]?.[5]?.[p[1]]:null;
function loadLive(rules,formation){
 const q=new URLSearchParams(rules);q.set('shape',formation);cfg={...defaults};dailyDay=null;livePlay=true;
 readChallenge(q);silentRules=true;renderSetup();silentRules=false;$('start').click();
}
function liveSnapshot(){return {picks:Array.from({length:11},(_,i)=>draft[i]?encode(draft[i]):null),finish:matchday?{manager,january:januaryChoice}:null,matchday};}
function liveEvaluate(formation,picks,finish,day=38){
 if(!Object.hasOwn(shapes,formation)||!Array.isArray(picks)||picks.length!==11)return null;
 const seen=new Set(), names=new Set(), entries=Array(11).fill(null);
 for(let i=0;i<11;i++){
  const key=picks[i];if(key===null)continue;const p=ref(key);if(!p||seen.has(p[2])||names.has(p[0])||!pool.includes(clubs[key[0]]))return null;
  seen.add(p[2]);names.add(p[0]);entries[i]={player:p,club:clubs[key[0]]};
 }
 const count=seen.size;
 if(!finish)return {count};
 if(count!==11||!['attack','defence','balanced'].includes(finish.manager)||!['attack','defence','keep'].includes(finish.january))return null;
 const effect=cfg.january==='1'&&finish.january!=='keep'?{[finish.january]:engine.random(seed^0x644dbf91)()<.5?.25:-.25}:0;
 const style=cfg.manager==='1'?finish.manager:'balanced';
 const {team,rank,frames,games}=engine.simulate(seed,ratings(entries,style,formation),{seats:Number(cfg.seats),january:effect,watch:day===38?false:day});
 const t=day===38?team:frames[day-1].find(t=>t.id===0), fixture=games[day-1];
 return {count:11,result:{points:t.pts,gd:t.gf-t.ga,gf:t.gf,wins:t.w,rank:day===38?rank:frames[day-1].findIndex(t=>t.id===0)+1,played:day,fixture}};
}
function liveCPU(formation,salt){
 const rand=engine.random(seed^Math.imul(salt+1,0x197ffc83)), picked=[];
 for(const slot of shapes[formation].flat().concat('GK')){
  const start=Math.floor(rand()*pool.length);let selection=null;
  for(let i=0;i<pool.length;i++){
   const club=pool[(start+i)%pool.length];
   const list=club[5].filter(p=>pickFits(p,club,slot)&&!picked.some(d=>d&&samePlayer(d.player,p))).sort((a,b)=>effective({player:b,club},slot)-effective({player:a,club},slot));
   if(list.length){selection={club,player:list[Math.floor(rand()*Math.min(4,list.length))]};break;}
  }picked.push(selection);
 }
 return picked.map(d=>d?encode(d):null);
}
const shapeSlots=f=>shapes[f].flat().concat('GK');
function snakeUsed(players){
 const ids=new Set(), names=new Set();for(const p of players)for(const key of p.picks){const d=ref(key);if(d){ids.add(d[2]);names.add(d[0]);}}
 return {ids,names};
}
function snakeOptions(players,p,club,slot){
 if(!club||!pool.includes(club))return [];
 const used=snakeUsed(players), slots=shapeSlots(p.formation);
 const open=slots.filter((_,i)=>!p.picks[i]&&(slot==null||i===slot));
 return preferred(club[5].filter(x=>open.some(role=>pickFits(x,club,role))&&!used.ids.has(x[2])&&!used.names.has(x[0])),club,mode==='slot'&&slot!==null?slots[slot]:null);
}
function snakeRoll(players,p,slot,turn,skip=[]){
 if((mode==='slot'&&(!Number.isInteger(slot)||slot<0||slot>=11||p.picks[slot]))||(mode!=='slot'&&slot!==null))return null;
 const excluded=new Set(skip), used=snakeUsed(players), roles=new Set(shapeSlots(p.formation).filter((r,i)=>!p.picks[i]&&(slot===null||slot===i)));
 const choices=pool.filter(c=>!excluded.has(clubIndex.get(c))&&c[5].some(x=>[...roles].some(role=>pickFits(x,c,role))&&!used.ids.has(x[2])&&!used.names.has(x[0])));
 if(!choices.length)return null;
 const rand=engine.random(seed^Math.imul(turn+1,0x9e3779b9)^Math.imul(skip.length,0x85ebca6b));
 return clubIndex.get(choices[Math.floor(rand()*choices.length)]);
}
function snakePick(players,p,club,slot,key,target){
 if(!Number.isInteger(slot)||slot<0||slot>=11||p.picks[slot]||(mode==='slot'&&target!==slot)||!Array.isArray(key)||key[0]!==club)return false;
 const player=ref(key);return !!player&&snakeOptions(players,p,clubs[club],slot).includes(player);
}
function snakeCPU(players,p,turn){
 if(!p)return null;
 const needs=shapeSlots(p.formation), skipMode=mode==='squad';
 for(let i=0;i<11;i++)if(!p.picks[i]){
  const club=snakeRoll(players,p,skipMode?null:i,turn);
  if(club===null)continue;
  const c=clubs[club];const options=snakeOptions(players,p,c,skipMode?null:i).sort((a,b)=>playerRating(b,c)-playerRating(a,c));
  const player=options[0];if(!player)continue;
  const slot=skipMode?needs.findIndex((r,k)=>!p.picks[k]&&pickFits(player,c,r)):i;
  if(slot>=0)return {slot,key:encode({player,club:c})};
 }
 return null;
}
function syncSnake({players,mine,current,club,slot,turn,done,online,send,text}){
 const active=!done&&online&&current?.id===mine.id;
 const signature=[turn,active,done,online,club,slot].join(':');
 if(snakeView?.signature===signature)return;
 const newTurn=turn!==snakeView?.turn, prevDraw=draw;
 snakeView={signature,turn,active,done,online,send,text,used:snakeUsed(players),allowed:new Set(active?snakeOptions(players,mine,clubs[club],slot):[])};
 if(!(done&&total()===11))draft=mine.picks.map(key=>ref(key)?{player:ref(key),club:clubs[key[0]]}:null);
 if(!canSwap()){swapMode=false;swapFrom=null;}
 rerolled=mine.rerolls||0;draw=active?clubs[club]||null:null;
 if(newTurn||prevDraw!==draw){candidate=null;target=active?slot:null;}
 render();
 if(active&&draw&&draw!==prevDraw)$('options').firstElementChild?.focus({preventScroll:true});
 if(active&&newTurn&&!draw)(mode==='slot'?$('pitch').querySelector('.slot:not(:disabled)'):$('spin'))?.focus({preventScroll:true});
}
window.XILiveGame={rules:()=>challengeURL().search.slice(1),shape:()=>shape,hasPool:()=>pool.length>0,start:loadLive,snapshot:liveSnapshot,evaluate:liveEvaluate,cpu:liveCPU,name:key=>ref(key)?.[0]||'',
 snakeRoll,snakePick,snakeCPU,syncSnake,snakeClub:i=>clubs[i]?`${clubName(clubs[i])} ${clubs[i][1]}`:'',
 snakeNames:(players,p,i,slot)=>snakeOptions(players,p,clubs[i],slot).map(x=>x[0]),
 canDraft:(formations,shared=false)=>{const names=Object.fromEntries(roundGroups.map(g=>[g,new Set()]));for(const c of clubs)if((mask&(1<<codes.indexOf(c[0])))&&c[1]>=years[from]&&c[1]<=years[to])for(const p of c[5])names[p[1]]?.add(p[0]);const needs=formations.map(f=>shapeSlots(f).map(group));return roundGroups.every(g=>names[g].size>=(shared?needs.flat().filter(r=>r===g).length:Math.max(...needs.map(a=>a.filter(r=>r===g).length))));}};
const coverage=positionData?.coverage;if(coverage) $('position-coverage').textContent=`Of ${fmt.format(meta.entries)} squad entries, ${fmt.format(coverage.season)} have checked club-season roles, ${fmt.format(coverage.career_exact)} have specific career roles, and ${fmt.format(coverage.career_family||0)} have a narrower career role group. The rest keep their squad group, including ${fmt.format(coverage.keeper)} designated goalkeepers.`;
readChallenge();renderSetup();document.addEventListener('visibilitychange',()=>{if(!document.hidden)updateToday();});
})();
