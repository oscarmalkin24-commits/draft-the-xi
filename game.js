'use strict';
(() => {
const $=id=>document.getElementById(id), data=window.DRAFT_DATA, engine=window.XISeason, settings=window.XISetup, positions=window.XIPositions, positionData=window.XIPositionData, extras=window.XIMatchroom, nationData=window.XINations;
if(!data||!engine||!window.XIRatings||!settings||!positions||!extras){$('start').disabled=true;$('pool-stats').textContent='The game data didn’t load. Refresh to try again.';return;}
const {meta,clubs}=data, codes=Object.keys(meta.leagues), full=(1<<codes.length)-1;
const years=[...new Set(clubs.map(c=>c[1]))].sort();
const seasonRating=window.XIRatings.create(clubs), peak=new Map();
for(const c of clubs)for(const p of c[5])peak.set(p[2],Math.max(peak.get(p[2])||0,seasonRating(p,c)));
const playerRating=(p,c)=>cfg.rating==='prime'?peak.get(p[2]):seasonRating(p,c);
const badge=(rating,style='')=>{const badge=node('span',String(rating),`rating ${style}`);badge.title=`${rating} overall · game estimate`;badge.setAttribute('aria-label',`Overall rating ${rating}, game estimate`);return badge;};
let ratingsVisible=true, livePlay=false, silentRules=false, snakeView=null;
let watching=false, watchRun=null, matchday=0, watchTimer=null, watchPlaying=false, januaryChoice='keep';
let gafferName='', gafferPair=[], gafferPick=null, projection=null, januarySigning=null, januaryOut=null, firstWeights=null, firstRatings=null, splashStep=0, splashCards=[];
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
 manager:[['0','Off'],['1','On']], europe:[['0','Off'],['1','On']], january:[['0','Off'],['1','On']], chemistry:[['0','Classic'],['1','Club + nation']], events:[['0','Off'],['1','On']]
};
const defaults={difficulty:'normal',show:'1',rating:'season',style:'classic',variant:'standard',rerolls:'1',seats:'20',title:'none',manager:'0',europe:'0',january:'0',chemistry:'1',events:'1'};
let cfg={...defaults}, from=0, to=years.length-1, dailyDay=null, fixedClub=null, visited=new Set(), cpu=[], cpuLog=[], manager='balanced', january=0, phase='draft';
const optionLabel=(key,value)=>options[key].find(([x])=>x===value)?.[1];
function readChallenge(q=new URLSearchParams(location.search)){
 const v=q.get('v'), m=q.get('pool'), k=q.get('seed'), f=q.get('shape');
 if(!['1','2','3'].includes(v)||!/^[\da-f]{1,8}$/i.test(k||'')||!/^[\da-f]{1,3}$/i.test(m||'')||!Object.hasOwn(shapes,f))return;
 const parsed=parseInt(m,16);if(!parsed||parsed>full)return;
 legacy=v==='1';cfg.chemistry=cfg.events='0';mask=parsed;seed=parseInt(k,16);shape=f;challenge=true;
 const d=q.get('rules');cfg.difficulty=legacy?'hard':Object.hasOwn(budgets,d)?d:'normal';cfg.rerolls=String(budgets[cfg.difficulty]);mode=!legacy&&q.get('mode')==='slot'?'slot':'squad';
 if(v!=='3')return;
 for(const key of Object.keys(cfg)){const value=q.get(key);if(optionLabel(key,value))cfg[key]=value;}
 const parseIndex=(k,fallback)=>{const t=q.get(k);return /^\d{1,2}$/.test(t||'')&&Number(t)<years.length?Number(t):fallback;};
 from=parseIndex('from',0);to=Math.max(from,parseIndex('to',years.length-1));
 const day=q.get('daily');if(/^\d{4}-\d{2}-\d{2}$/.test(day||'')&&settings.dailySeed(day)===seed){dailyDay=day;applyDaily(day);cfg.chemistry=q.get('chemistry')==='1'?'1':'0';cfg.events=q.get('events')==='1'?'1':'0';}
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
choice('january','January window','At halfway, spin for a January signing to swap into your XI. It can help or hurt. No undo.',true);
choice('chemistry','Player chemistry','Same-club or same-nation players get a small team boost. Classic keeps the original same-season bonus.',true);
choice('events','Season surprises','Four seeded events give short team boosts or setbacks during the 38 matches.',true);
const presets=[['All-time',0,years.length-1],['2000s+',0,years.length-1],['2010s+',years.findIndex(y=>y>='2010'),years.length-1],['Modern (2016+)',years.findIndex(y=>y>='2016'),years.length-1]];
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
 const summaryEl=$('setup-summary');if(summaryEl)summaryEl.textContent=`Your setup: ${shape} · ${ls.length===1?meta.leagues[ls[0]]:`${ls.length} leagues`} · ${optionLabel('difficulty',cfg.difficulty)} · ${mode==='slot'?'Position First':'Squad First'}`;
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
   if(pick){b.append(node('strong',pick.player[0],'name'),node('span',`${positionLabel(pick.player,pick.club)}${['cover','out'].includes(fit)?' · OOP':fit==='near'?' · Cover':''}`,`slot-fit ${fit}`));b.title=`${pick.player[0]} · ${clubName(pick.club)} ${pick.club[1]} · ${positionTitle(pick.player,pick.club)} · ${fitNames[fit]}${nation(pick.player,pick.club)?` · ${nationLabel(nation(pick.player,pick.club))}`:''}`;}
   const pickLabel=pick?`: ${pick.player[0]}${ratingsVisible?`, adjusted rating ${effective(pick,role)}`:''}`:'';
   b.setAttribute('aria-label',`${roleName[role]} slot ${index+1}${pickLabel}${pick?`, ${fitNames[fit]}`:''}`);
   b.setAttribute('aria-pressed',swapMode?index===swapFrom:index===target);b.disabled=swapMode?!pick||!canSwap():!!pick||busy||!!(snakeView&&!snakeView.active)||!(mode==='slot'&&!draw||mode==='squad'&&candidate&&pickFits(candidate,draw,role));
   if(!b.disabled&&!swapMode)b.title=`${candidate?'Place '+candidate[0]+' at':'Draft for'} ${roleName[role]}`;
   b.onclick=()=>{if(b.disabled)return;if(swapMode){handleSwap(index);return;}if(mode==='slot'){target=index;renderPitch();renderDraw();$('spin').focus();}else if(candidate){place(candidate,index);}};
   line.append(b);
  }pitch.append(line);
 }
 const chemOn=cfg.chemistry==='1'&&total()>0, chem=chemOn?extras.chemistry(chemEntries(draft)):null;
 $('chem-panel').hidden=!chemOn;
 if(chem){$('chem-title').textContent=`Chemistry ${chem.score}/100`;$('chem-detail').textContent=`${chem.clubs} club ${chem.clubs===1?'link':'links'} · ${chem.nations} nation ${chem.nations===1?'link':'links'} · ${total()}/11 players`;$('chem-meter').value=chem.score;}
 const strength=$('squad-strength');strength.hidden=!ratingsVisible||!total();strength.replaceChildren();
 if(!strength.hidden){const picks=draft.flatMap((d,i)=>d?[{role:seats()[i],rating:effective(d,seats()[i])}]:[]);for(const [label,g] of [['XI',null],['ATT','FW'],['MID','MF'],['DEF','DF'],['GK','GK']]){const line=picks.filter(d=>!g||group(d.role)===g);const tile=node('div'),val=line.length?Math.round(average(line.map(d=>d.rating))):null;tile.append(node('span',label),node('strong',val===null?'–':String(val)));const bar=node('div',undefined,'strength-bar');const fill=node('i',undefined,g?g.toLowerCase():'xi');fill.style.width=val===null?'0%':`${Math.min(100,val)}%`;bar.append(fill);tile.append(bar);strength.append(tile);}}
 $('shape').textContent=`FORMATION / ${shape}`;$('counter').textContent=`${total()} / 11`;$('progress').value=total();
 const swapButton=$('swap-positions');swapButton.hidden=!canSwap();swapButton.setAttribute('aria-pressed',swapMode);swapButton.textContent=swapMode?'Cancel swap':'Swap positions';
 $('pitch-hint').textContent=swapMode?(swapFrom===null?'Tap the first player to swap.':`Tap another player to swap with ${draft[swapFrom].player[0]}.`):phase!=='draft'?'Lineup locked for the season.':mode==='slot'?'Choose an empty shirt before spinning.':'Pick a player and choose a role on their card or the pitch.';
}
function renderDraw(){
 const n=total(), left=Number(cfg.rerolls)-rerolled, done=n===11&&(!snakeView||snakeView.done), inactive=!!(snakeView&&!snakeView.active);
 document.querySelector('.draft').classList.toggle('squad-landed',!!draw);
 $('draft-title').textContent=done?'Your XI is ready':draw?'Choose your signing':busy?'The wheel is turning':'The club draw';
 $('draft-turn').hidden=!snakeView;$('draft-turn').textContent=snakeView?.text||'';
 $('draw-tag').textContent=done?'DRAFT COMPLETE':draw?`SQUAD SPUN · PICK ${String(n+1).padStart(2,'0')} / 11`:`PICK ${String(n+1).padStart(2,'0')} / 11`;
 $('rerolls').textContent=`Rerolls left: ${left}`;$('reroll').textContent=`Re-roll (${left} left)`;
 $('club').textContent=draw?clubName(draw):busy?'Scanning…':'—';$('season').textContent=draw?draw[1]:'—';
 $('club-meta').textContent=draw?`${meta.leagues[draw[0]]}${cfg.rating==='prime'?' · Prime OVRs':''}`:done?'All eleven shirts filled.':'';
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
 const squadLinks=cfg.chemistry==='1'?chemEntries(draft).filter(Boolean):[];
 for(const player of players){
  const card=node('div',undefined,'option-card');
  const b=node('button',undefined,'option');b.type='button';b.setAttribute('aria-pressed',candidate===player);if(mode==='squad')b.setAttribute('aria-expanded',candidate===player);
  const info=node('span',undefined,'player-info');
  if(ratingsVisible)info.append(badge(playerRating(player,draw),player[1].toLowerCase()));
  info.append(node('span',candidate===player?'Selected':mode==='slot'?'Sign →':'Select →','action'));
  const pos=node('span',positionLabel(player,draw),`pos card-position ${player[1]}`);pos.title=positionTitle(player,draw);pos.setAttribute('aria-label',pos.title);const name=node('span',undefined,'option-name');name.append(node('strong',player[0]));
  if(mode==='slot')name.append(node('small',fitNames[fitRole(player,draw,seats()[target])],'fit-caption'));
  const code=nation(player,draw), linkCount=squadLinks.filter(d=>d.club===clubName(draw)||code&&d.nation===code).length;
  if(code||linkCount)name.append(node('small',[code?nationLabel(code):'',linkCount?`Links with ${linkCount} drafted ${linkCount===1?'player':'players'}`:''].filter(Boolean).join(' · '),'nationality-caption'));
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
   placeBar.append(node('p',`PLACE IN (${matches.length})`,'overline'),roles);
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
if($('mp-live'))$('mp-live').onclick=()=>$('open-live').click();
$('mp-mini').onclick=()=>$('mini-create').click();
if($('mp-leagues'))$('mp-leagues').onclick=()=>{$('mates-challenge').scrollIntoView({block:'start'});$('copy-link').focus();};
$('one-club').onclick=()=>{if(editable()){cfg.variant='club';cfg.style='classic';renderSetup();gotoSetup();}};
$('europe-home').onclick=()=>{if(editable()){cfg.europe='1';$('advanced').open=true;renderSetup();gotoSetup();}};
$('daily').onclick=()=>{if(started)return;dailyDay=settings.localDate();challenge=false;legacy=false;applyDaily(dailyDay);renderSetup();$('start').click();};
$('start').onclick=()=>{
 if(!pool.length||started)return;
 started=true;for(const id of ['setup','intro','ways','how','multiplayer-menu'])$(id).hidden=true;$('room').hidden=false;
 if(cfg.style==='snake')cpu=Array.from({length:Number(cfg.seats)-1},()=>[]);
 render();if(mode==='slot')$('pitch').querySelector('.slot:not(:disabled)')?.focus();else focus('spin');
};
$('spin').onclick=()=>roll(false);$('reroll').onclick=()=>roll(true);
document.addEventListener('keydown',e=>{if(e.code!=='Space'||e.repeat||e.altKey||e.ctrlKey||e.metaKey||e.target.closest?.('button, input, select, textarea, summary, a, [contenteditable]'))return;const spin=$('spin');if(!started||spin.hidden||spin.disabled)return;e.preventDefault();spin.click();});
$('reset').onclick=()=>{
 clearTimeout(timer);document.querySelector('.draft').classList.remove('rolling');draft=[];swapMode=false;swapFrom=null;target=null;candidate=null;draw=null;busy=false;result=null;snakeView=null;watching=false;watchRun=null;matchday=0;stopWatch();januaryChoice='keep';rerolled=0;rejected=[];legacy=false;started=false;challenge=false;seed=seedWord();
 livePlay=false;cfg={...defaults};dailyDay=null;fixedClub=null;visited.clear();cpu=[];cpuLog=[];phase='draft';manager='balanced';january=0;januarySigning=null;januaryOut=null;firstWeights=null;firstRatings=null;projection=null;gafferName='';gafferPair=[];gafferPick=null;splashStep=0;splashCards=[];mask=1<<codes.indexOf('ENG-PL');from=0;to=years.length-1;shape='4-3-3';mode='squad';
 $('sort').value='position';try{history.replaceState(null,'',`${location.pathname}?edition=matchroom`);}catch{}for(const id of ['results','room','season-stage','cup','watch','splash'])$(id).hidden=true;for(const id of ['intro','setup','ways','how','multiplayer-menu'])$(id).hidden=false;note('');renderSetup();focus('play');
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
 const chemistry=cfg.chemistry==='1'?extras.chemistry(chemEntries(entries)).boost:Math.min(.27,[...counts.values()].reduce((s,v)=>s+v*(v-1)*.025,0));
 const formationSlots=shapes[formation].flat();const f=formationSlots.filter(r=>group(r)==='FW').length, d=formationSlots.filter(r=>group(r)==='DF').length;
 const penalty=(11-picks.length)*.10;
 return {attack:1.1+strength(['FW'])*.82+strength(['MF'])*.32+chemistry+(f-2)*.10-penalty+(style==='attack'?.13:style==='defence'?-.06:0),defence:1.13-(picks.some(({d,role})=>role==='GK'&&d.player[1]!=='GK')?.30:0)+strength(['GK','DF'])*.9+strength(['MF'])*.27+chemistry+(d-4)*.10-penalty+(style==='defence'?.13:style==='attack'?-.06:0)};
}
function stage(tag,title,copy,actions,extra){
 $('season-stage').hidden=false;$('stage-tag').textContent=tag;$('stage-title').textContent=title;$('stage-copy').textContent=copy;
 const box=$('stage-extra');box.replaceChildren();if(extra)box.append(extra);box.hidden=!extra;
 $('stage-actions').replaceChildren(...actions.map(([label,run,disabled],i)=>{const b=node('button',label,i===0?'primary':'quiet');b.type='button';b.disabled=!!disabled;b.onclick=run;return b;}));$('stage-title').focus();
}
function scorerWeights(entries=draft,formation=shape){
 const slots=shapeSlots(formation);
 return entries.flatMap((d,i)=>{if(!d)return[];const role=d.role||slots[i],g=group(role),r=effective(d,role);
  const w=g==='FW'?6+r/12:g==='MF'?2.2+r/30:g==='DF'?.7+r/60:.02;
  const a=g==='MF'?3+r/18:g==='FW'?1.6+r/25:g==='DF'?.8+r/80:.3;
  return [{name:d.player[0],w,a}];});
}
function simScorers(){return firstWeights?{first:firstWeights,second:scorerWeights()}:scorerWeights();}
const eventsFor=s=>cfg.events==='1'?extras.seasonEvents(engine.random,s):[];
const seasonRatings=()=>firstRatings||ratings();
function simOptions(){return {seats:Number(cfg.seats),cpu:cpu.map(team=>ratings(team,'balanced')),january,scorers:simScorers(),events:eventsFor(seed)};}
const ordinal=n=>`${n}${n===1?'st':n===2?'nd':n===3?'rd':n===21||n===31?'st':n===22||n===32?'nd':'th'}`;
function computeProjection(){
 const base=ratings(),cpuRatings=cpu.map(team=>ratings(team,'balanced')),seatsN=Number(cfg.seats),N=120;
 let pts=0,win=0,t4=0,t6=0,t10=0,rel=0;const ranks=[];
 for(let i=0;i<N;i++){const r=engine.simulate((seed^Math.imul(i+1,0x9e3779b9))>>>0,base,{seats:seatsN,cpu:cpuRatings,events:eventsFor((seed^Math.imul(i+1,0x9e3779b9))>>>0)});pts+=r.team.pts;ranks.push(r.rank);if(r.rank===1)win++;if(r.rank<=4)t4++;if(r.rank<=6)t6++;if(r.rank<=10)t10++;if(r.rank>r.table.length-3)rel++;}
 ranks.sort((a,b)=>a-b);
 return {rank:ranks[Math.floor(N/2)],pts:Math.round(pts/N),win:win/N*100,top4:t4/N*100,top6:t6/N*100,top10:t10/N*100,relegation:rel/N*100};
}
function showOdds(){
 phase='odds';if(!projection)projection=computeProjection();const pr=projection;
 const row=(label,value)=>{const r=node('div',undefined,'odds-row');const bar=node('div',undefined,'odds-bar');const fill=node('i');fill.style.width=`${Math.max(1.5,Math.min(100,value))}%`;bar.append(fill);r.append(node('span',label),bar,node('strong',`${value.toFixed(1)}%`));return r;};
 const card=node('div',undefined,'odds-card');
 const tiles=node('div',undefined,'odds-tiles');
 const t1=node('div');t1.append(node('span','Projected finish'),node('strong',ordinal(pr.rank)));tiles.append(t1);
 const t2=node('div');t2.append(node('span','Expected points'),node('strong',String(pr.pts)));tiles.append(t2);
 card.append(node('p','PRE-SEASON ODDS','overline'),tiles,
  row('Win the league',pr.win),row('Top 4',pr.top4),row('Top 6',pr.top6),row('Top 10',pr.top10));
 if(Number(cfg.seats)>=6)card.append(row('Relegation',pr.relegation));
 card.append(node('p','What the Matchroom model makes of your XI. The season can still surprise everyone.','muted'));
 stage('SQUAD COMPLETE','Your XI is in','Here is how the pundits see your season before a ball is kicked.',[
  [watching?'Watch the season →':'Simulate season →',()=>{if(phase==='odds')playSeason();}]
 ],card);
}
const gaffers=[
 {name:'Eddie Marlowe',style:'attack',tag:'Front-foot football, full-backs flying on.',effect:'More chances at both ends.'},
 {name:'Tomas Reid',style:'defence',tag:'Patient build-up, nothing rushed.',effect:'Calmer games and more clean sheets.'},
 {name:'Paolo Venn',style:'attack',tag:'High press and box-filling runs.',effect:'Attack up, defence stretched.'},
 {name:'Gus Hartley',style:'defence',tag:'Direct, organised and hard to beat.',effect:'Fewer chances, stubborn defence.'},
 {name:'Niko Ferreira',style:'attack',tag:'Possession with a killer final pass.',effect:'Control going forward.'},
 {name:'Stan Okafor',style:'balanced',tag:'Adaptable and hard to read.',effect:'No big swing either way.'},
 {name:'Ronnie Blake',style:'defence',tag:'Set pieces and second balls first.',effect:'Tight games, low scores.'},
 {name:'Henrik Solberg',style:'balanced',tag:'Compact shape, quick transitions.',effect:'Steady across the pitch.'}
];
function spinGaffers(){
 if(phase!=='manager')return;
 const rng=engine.random(seed^0x6a11f9);const shuffled=[...gaffers];
 for(let i=shuffled.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[shuffled[i],shuffled[j]]=[shuffled[j],shuffled[i]];}
 gafferPair=shuffled.slice(0,2);gafferPick=null;renderGafferCards();
}
function renderGafferCards(){
 const wrap=node('div',undefined,'gaffer-cards');
 for(const g of gafferPair){
  const b=node('button',undefined,'gaffer-card');b.type='button';b.setAttribute('aria-pressed',gafferPick===g.name);
  b.append(node('strong',g.name),node('span',g.tag),node('small',g.effect,'muted'));
  b.onclick=()=>{gafferPick=g.name;manager=g.style;renderGafferCards();};
  wrap.append(b);
 }
 stage('PICK YOUR GAFFER','Pick your gaffer','Two names in the frame. Tap one, then continue.',[
  [`Continue with ${gafferPick||'…'} →`,()=>{if(phase==='manager'&&gafferPick){gafferName=gafferPick;showOdds();}},!gafferPick],
  ['No manager',()=>{if(phase==='manager'){gafferName='';manager='balanced';showOdds();}}]
 ],wrap);
}
function playSeason(){
 if(watching){beginWatch(cfg.january==='1'?19:38);return;}
 if(cfg.january!=='1'){finishSeason();return;}
 januaryStage();
}
function resumeSeason(){if(watching){beginWatch(38);return;}finishSeason();}
function januaryStage(){
 phase='january';const half=engine.simulate(seed,ratings(),simOptions()).games.slice(0,19);
 const played=half.reduce((m,g)=>{m.pts+=g.result==='W'?3:g.result==='D'?1:0;m.gf+=g.gf;m.ga+=g.ga;return m;},{pts:0,gf:0,ga:0});
 stage('JANUARY TRANSFER WINDOW','Halfway there',`${played.pts} points from 19 matches — ${played.gf} scored, ${played.ga} conceded. On this pace you are hunting the top, but one signing could sharpen the run-in. Spin for a signing to swap into your XI, or stick with what you have. There is no undo.`,[
  ['Enter the transfer market',()=>januarySpin()],
  ['Stick with your XI',()=>{if(phase==='january'){januaryChoice='keep';resumeSeason();}}]]);
}
function januarySpin(){
 if(phase!=='january')return;
 const slots=seats(),rng=engine.random(seed^0x15a17c3);
 const ranked=draft.map((d,i)=>i).filter(i=>draft[i]).sort((a,b)=>effective(draft[a],slots[a])-effective(draft[b],slots[b]));
 const slot=ranked[Math.floor(rng()*Math.min(4,ranked.length))],role=slots[slot],out=draft[slot];
 const choices=pool.filter(c=>c[5].some(p=>pickFits(p,c,role)&&!used(p)));
 if(!choices.length){stage('JANUARY TRANSFER WINDOW','No signing available','No club-season in this pool has a player who fits the spot. Stick with your XI.',[['Stick with your XI',()=>{if(phase==='january'){januaryChoice='keep';resumeSeason();}}]]);return;}
 const club=choices[Math.floor(rng()*choices.length)];
 const options=club[5].filter(p=>pickFits(p,club,role)&&!used(p)).sort((a,b)=>effective({player:b,club},role)-effective({player:a,club},role));
 const player=options[Math.floor(rng()*Math.min(3,options.length))];
 const reel=node('div',undefined,'january-reel');reel.append(node('small','CLUB'),node('strong','—'),node('span','×'),node('small','SEASON'),node('strong','—'));
 stage('JANUARY TRANSFER WINDOW','A name in the frame','One more signing could sharpen the run-in. Spin to see who you land — he goes straight into your XI.',[
  ['Spin for a signing',()=>landSigning(slot,role,club,player,out,reel)],
  ['Let him go',()=>{if(phase==='january'){januaryChoice='keep';resumeSeason();}}]
 ],reel);
}
function landSigning(slot,role,club,player,out,reel){
 if(phase!=='january')return;phase='january-set';
 const strongs=reel.querySelectorAll('strong'),rng=engine.random(seed^0x51ab3);let step=0;
 const tick=()=>{
  if(step<6){const c=pool[Math.floor(rng()*pool.length)];strongs[0].textContent=clubName(c);strongs[1].textContent=c[1];step++;setTimeout(tick,55+step*18);return;}
  strongs[0].textContent=clubName(club);strongs[1].textContent=club[1];applySigning(slot,role,club,player,out);
 };
 tick();
}
function applySigning(slot,role,club,player,out){
 const base=ratings();firstRatings=base;firstWeights=scorerWeights();
 const swapped=draft.slice();swapped[slot]={player,club};const now=ratings(swapped);
 january={attack:now.attack-base.attack,defence:now.defence-base.defence};
 januaryOut=encode(out);januarySigning={slot,key:encode({player,club})};januaryChoice='swap';
 draft[slot]={player,club};renderPitch();notifyProgress();
 const outR=effective(out,role),inR=effective({player,club},role),diff=inR-outR;
 const card=node('div',undefined,'done-deal');
 card.append(node('p',`DONE DEAL · ${role}`,'overline'),node('p',`Out: ${out.player[0]} (${outR})`,'deal-out'),node('p','↓','deal-arrow'),node('p',`In: ${player[0]} — ${clubName(club)} ${club[1]} (${inR})`,'deal-in'),node('p',`${diff>=0?'Up':'Down'} ${Math.abs(diff)} rating points in that position.`,'muted'));
 stage('JANUARY TRANSFER WINDOW','Done deal','The signing is registered and straight into your XI for the run-in.',[['Continue the season',()=>resumeSeason()]],card);
}
function startSeason(watch){
 if(total()!==11||result||phase!=='draft'||(snakeView&&!snakeView.done))return;
 swapMode=false;swapFrom=null;
 watching=watch;$('sim').disabled=$('watch-season').disabled=true;
 if(cfg.manager!=='1'){showOdds();renderPitch();return;}
 phase='manager';renderPitch();
 stage('AFTER THE DRAFT / GAFFER','Add a manager?','A gaffer changes how your XI plays the season, not the players in it.',[
  ['Spin for two gaffers',()=>spinGaffers()],
  ['No manager',()=>{if(phase==='manager'){gafferName='';showOdds();}}]
 ]);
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
 $('watch-event').hidden=!last?.event;$('watch-event').textContent=last?.event?`${last.event.label} · ${last.event.detail}`:'';
 $('watch-score').textContent=last?`Your XI ${last.gf}–${last.ga} ${last.opponent}`:'Kick-off awaits';
 $('watch-meta').textContent=`Match ${matchday} / 38${last?` · ${last.home?'Home':'Away'} · ${last.result==='W'?'Win':last.result==='D'?'Draw':'Loss'} · ${frame.find(t=>t.id===0).pts} pts`:''}`;
 const standing=frame?.find(t=>t.id===0);
 metricTiles('watch-summary',[['Won',standing?.w??0],['Drawn',standing?.drew??0],['Lost',standing?.l??0],['Points',standing?.pts??0],['GF · GA · GD',standing?`${standing.gf} · ${standing.ga} · ${standing.gf-standing.ga>=0?'+':''}${standing.gf-standing.ga}`:'0 · 0 · 0']]);
 $('watch-feed-title').hidden=!last;$('watch-feed').replaceChildren(...watchRun.games.slice(Math.max(0,matchday-3),matchday).reverse().map(fixtureRow));$('watch-feed').start=matchday;
 if(frame)tableView('watch-table',frame,'League table so far');else $('watch-table').replaceChildren();
}
let watchLimit=38;
function beginWatch(limit){
 phase='watch';watchLimit=limit;watchRun=engine.simulate(seed,seasonRatings(),{...simOptions(),watch:true});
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
function fixtureRow(g){const li=node('li');li.append(node('span',`${g.round} · ${g.home?'H':'A'} · ${g.opponent}`));if(g.scorers?.length)li.append(node('small',g.scorers.map(e=>`${e.name} ${e.minute}'`).join(', '),'scorer-line'));if(g.event)li.append(node('small',`${g.event.label} · ${g.event.detail}`,'event-line'));li.append(node('strong',`${g.gf}–${g.ga} ${g.result}`,g.result));return li;}
function tileBox(items){const box=node('div',undefined,'scorebox');for(const [label,value] of items){const t=node('div');t.append(node('strong',String(value)),node('span',label));box.append(t);}return box;}
function playerStats(games){
 const goals=new Map(),assists=new Map();
 for(const g of games)for(const e of g.scorers||[]){goals.set(e.name,(goals.get(e.name)||0)+1);if(e.assist)assists.set(e.assist,(assists.get(e.assist)||0)+1);}
 const csTotal=games.filter(g=>g.ga===0).length,csFirst=games.slice(0,19).filter(g=>g.ga===0).length,csSecond=csTotal-csFirst,slots=seats();
 const rows=draft.map((d,i)=>{if(!d)return null;const role=slots[i],g=group(role);const cs=(g==='DF'||role==='GK')?(januarySigning&&i===januarySigning.slot?csSecond:csTotal):0;return {slot:i,role,name:d.player[0],club:clubName(d.club),season:d.club[1],rating:effective(d,role),goals:goals.get(d.player[0])||0,assists:assists.get(d.player[0])||0,cs,jan:januarySigning&&i===januarySigning.slot?'in':''};}).filter(Boolean);
 if(januarySigning&&januaryOut){const p=ref(januaryOut);if(p){const club=clubs[januaryOut[0]],role=slots[januarySigning.slot],g=group(role);rows.push({slot:januarySigning.slot,role,name:p[0],club:clubName(club),season:club[1],rating:effective({player:p,club},role),goals:goals.get(p[0])||0,assists:assists.get(p[0])||0,cs:(g==='DF'||role==='GK')?csFirst:0,jan:'out'});}}
 return rows;
}
function seasonAwards(rows){
 const best=(key,fallback)=>rows.reduce((m,r)=>!m||r[key]>m.val||(r[key]===m.val&&r.goals>(m.goals||0))?{name:r.name,val:r[key],goals:r.goals}:m,null)||fallback;
 const boot=best('goals',{name:'—',val:0}),playmaker=best('assists',{name:'—',val:0});
 const gk=rows.find(r=>r.role==='GK');
 const player=rows.reduce((m,r)=>{const v=r.goals+r.assists;return !m||v>m.val||(v===m.val&&r.goals>m.goals)?{name:r.name,val:v,goals:r.goals}:m;},null)||{name:'—',val:0};
 return {boot,playmaker,glove:{name:gk?gk.name:'—',val:gk?gk.cs:0},player};
}
function storyLines(rows,awards,team,rank){
 const diff=projection?team.pts-projection.pts:0,lines=[];
 lines.push(projection?`The pundits projected ${projection.pts} points and a ${ordinal(projection.rank)} finish. You came home ${ordinal(rank)} with ${team.pts} — ${diff>=0?'ahead of that forecast':'short of it'}.`:`You finished ${ordinal(rank)} with ${team.pts} points.`);
 lines.push(`${awards.boot.name} led your scoring with ${awards.boot.val} goal${awards.boot.val===1?'':'s'}${awards.playmaker.val?`, while ${awards.playmaker.name} laid on ${awards.playmaker.val} assist${awards.playmaker.val===1?'':'s'}`:''}.`);
 if(januarySigning){const inRow=rows.find(r=>r.jan==='in'),outRow=rows.find(r=>r.jan==='out');lines.push(`January business: ${inRow?inRow.name:'the new signing'} scored ${inRow?inRow.goals:0} after arriving${outRow?`, and ${outRow.name} had ${outRow.goals} before making way`:''}.`);}
 if(gafferName)lines.push(`${gafferName} was in the dugout for the run-in${manager==='attack'?' with orders to attack':manager==='defence'?' with orders to defend first':''}.`);
 return lines;
}
function lineAverages(){const picks=draft.flatMap((d,i)=>d?[{role:seats()[i],rating:effective(d,seats()[i])}]:[]);const val=g=>{const l=picks.filter(d=>group(d.role)===g);return l.length?Math.round(average(l.map(d=>d.rating))):0;};return [['Attack',val('FW')],['Midfield',val('MF')],['Defence',val('DF')],['Goalkeeper',val('GK')]];}
function strengthWord(v){return v>=88?'Elite':v>=84?'Excellent':v>=80?'Very good':v>=75?'Good':v>=70?'Steady':'Shaky';}
function splashBase(over,title,titleClass){const c=node('div',undefined,'splash-card');if(over)c.append(node('p',over,'overline'));if(title)c.append(node('h2',title,titleClass));return c;}
function showSplashStep(){const body=$('splash-body');body.replaceChildren(splashCards[splashStep]);$('splash-hint').textContent=splashStep<splashCards.length-1?'Tap to continue':'';$('splash').hidden=false;$('splash').focus({preventScroll:true});}
function advanceSplash(){if($('splash').hidden)return;if(splashStep<splashCards.length-1){splashStep++;showSplashStep();return;}$('splash').hidden=true;$('results').hidden=false;$('result-title').focus();}
const splashEl=$('splash');if(splashEl)splashEl.onclick=e=>{if(e.target.closest('button'))return;advanceSplash();};
function buildSplash(team,rank,games,rows,awards,story){
 splashCards=[];
 const c1=splashBase('FULL TIME · YOUR RECORD',`${team.w}–${team.drew}–${team.l}`,'splash-record');
 c1.append(node('p',`WON ${team.w} · DREW ${team.drew} · LOST ${team.l}`,'splash-sub'),tileBox([['Points',team.pts],['Goals for',team.gf],['Goals against',team.ga]]));
 splashCards.push(c1);
 const pr=projection||{rank,pts:team.pts},diff=team.pts-pr.pts;
 const verdict=diff>=10?'BEAT THE PUNDITS':diff>=3?'AHEAD OF FORECAST':diff>=-3?'AS EXPECTED':diff>=-10?'BELOW FORECAST':'OFF THE PACE';
 const c2=splashBase('YOU FINISHED',ordinal(rank),'splash-record');
 c2.append(node('p',`Projected ${ordinal(pr.rank)} · ${pr.pts} expected points`,'splash-sub'),node('p',verdict,'splash-verdict'));
 const chips=node('div',undefined,'splash-chips');
 if(rank===1)chips.append(node('span','Champions'));else if(rank<=4)chips.append(node('span','Top four'));
 if(team.l===0)chips.append(node('span','Unbeaten'));
 const signingRow=rows.find(r=>r.jan==='in');if(signingRow&&signingRow.goals>0)chips.append(node('span','January impact'));
 if(chips.children.length)c2.append(chips);
 splashCards.push(c2);
 let streak=0,bestStreak=0;for(const g of games){streak=g.result==='W'?streak+1:0;bestStreak=Math.max(streak,bestStreak);}
 const biggest=games.filter(g=>g.result==='W').sort((a,b)=>(b.gf-b.ga)-(a.gf-a.ga)||b.gf-a.gf)[0];
 const c3=splashBase('SEASON AWARDS','');
 const award=(label,text)=>{const d=node('div',undefined,'splash-award');d.append(node('h3',label),node('p',text));c3.append(d);};
 award('Golden Boot',`${awards.boot.name} — ${awards.boot.val} goals`);
 award('Playmaker',`${awards.playmaker.name} — ${awards.playmaker.val} assists`);
 award('Golden Glove',`${awards.glove.name} — ${awards.glove.val} clean sheets`);
 award('Player of the season',awards.player.name);
 const extras=node('div',undefined,'splash-extras');
 extras.append(node('span',`Biggest win ${biggest?`${biggest.gf}–${biggest.ga} vs ${biggest.opponent}`:'—'}`),node('span',`Longest win streak ${bestStreak}`),node('span',`Clean sheets ${games.filter(g=>g.ga===0).length}`));
 c3.append(extras);splashCards.push(c3);
 const headline=rank===1?(team.w===38?'A PERFECT SEASON':'CHAMPIONS'):rank<=4?'EUROPEAN PLACES SEALED':team.l===0?'UNBEATEN, BUT NOT TOP':'THE FINAL WHISTLE';
 const c4=splashBase('THE STORY OF YOUR SEASON',headline,'splash-headline');
 story.slice(0,2).forEach(t=>c4.append(node('p',t,'splash-story')));
 const seeBtn=node('button','See the full season →','primary');seeBtn.type='button';seeBtn.onclick=advanceSplash;c4.append(seeBtn);
 const again=node('button','New run','quiet');again.type='button';again.onclick=()=>$('reset').click();c4.append(again);
 splashCards.push(c4);
}
const trophyKey='draftxi-trophies-v1';
const unlocked=new Set();
try{const saved=JSON.parse(localStorage.getItem(trophyKey)||'[]');if(Array.isArray(saved))for(const each of extras.trophies)if(saved.includes(each.id))unlocked.add(each.id);}catch{}
let newTrophies=new Set(), storageOK=true;
function grant(ids){
 for(const id of ids)if(!unlocked.has(id)){unlocked.add(id);newTrophies.add(id);}
 try{localStorage.setItem(trophyKey,JSON.stringify([...unlocked]));}catch{storageOK=false;}
}
function paintTrophies(id,only=null){
 $(id).replaceChildren(...extras.trophies.filter(t=>!only||only.includes(t.id)).map(t=>{
  const done=unlocked.has(t.id), li=node('li');li.dataset.state=done?'unlocked':'locked';li.dataset.trophy=t.id;
  const status=only&&newTrophies.has(t.id)?'New · ':only?'':done?'Unlocked · ':'Locked · ';
  li.append(node('strong',status+t.title),node('small',t.description));return li;
 }));
}
$('open-trophies').onclick=()=>{paintTrophies('career-trophies');$('trophy-count').textContent=`${unlocked.size} / ${extras.trophies.length} unlocked · ${storageOK?'saved in this browser':'storage unavailable: this visit only'}`;$('trophy-dialog').showModal();};
function finishSeason(){
 if(result)return;stopWatch();$('watch').hidden=true;matchday=38;phase='fulltime';result=engine.simulate(seed,seasonRatings(),simOptions());const {team,rank,table,games}=result;$('sim').disabled=true;$('season-stage').hidden=true;
 const opening=draft.slice();if(januarySigning&&januaryOut)opening[januarySigning.slot]={player:ref(januaryOut),club:clubs[januaryOut[0]]};
 newTrophies=new Set();const achievements=extras.earned(result,chemEntries(opening));grant(achievements);paintTrophies('run-trophies',achievements);
 const eventRows=eventsFor(seed);$('season-events').hidden=!eventRows.length;
 $('event-recap').replaceChildren(...eventRows.map(e=>node('li',`Matches ${e.round}–${e.round+e.length-1} · ${e.label} · ${e.detail}`)));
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
   const bracket=engine.cup(seed,ratings()),last=bracket.at(-1);if(last.won){grant(['europe']);paintTrophies('run-trophies',[...achievements,'europe']);}
   const list=node('ol',undefined,'fixtures');for(const g of bracket){const li=node('li');li.append(node('span',`${g.round} · ${g.opponent}`),node('strong',`${g.gf}–${g.ga}${g.penalties?' · '+(g.won?'won':'lost')+' on pens':''}`));list.append(li);}
   $('cup-body').replaceChildren(node('p',last.won?'European Nights champions!':`Eliminated · ${last.round}`),list);
  };}
 }
 const rows=playerStats(games),awards=seasonAwards(rows),story=storyLines(rows,awards,team,rank);
 const lw=$('line-words');
 if(lw){lw.replaceChildren();
  lw.append(node('p',projection?`The pundits projected ${projection.pts} points and a ${ordinal(projection.rank)} finish — you finished ${ordinal(rank)} (${team.pts} pts).`:`You finished ${ordinal(rank)} with ${team.pts} points.`));
  const avgs=lineAverages();
  const words=node('p',avgs.map(([label,v])=>`${label.toUpperCase()} ${strengthWord(v)} (${v})`).join(' · '),'line-strength');
  lw.append(words);
  const sorted=[...avgs].sort((a,b)=>b[1]-a[1]),weakest=[...avgs].sort((a,b)=>a[1]-b[1]);
  lw.append(node('p',`${sorted[0][0]} (${sorted[0][1]}) carried the side; ${weakest[0][0].toLowerCase()} (${weakest[0][1]}) was the soft spot.`,'muted'));
 }
 const ps=$('player-stats');
 if(ps){ps.replaceChildren();const t=node('table');t.setAttribute('aria-label','Your XI player stats');
  const head=t.createTHead().insertRow();for(const h of ['Player','Pos','G','A','CS','OVR']){const c=node('th',h);c.scope='col';head.append(c);}
  const body=t.createTBody();
  const ordered=rows.slice().sort((a,b)=>a.slot-b.slot||(a.jan==='out')-(b.jan==='out'));
  for(const r of ordered){const tr=body.insertRow();const nameCell=tr.insertCell();nameCell.append(node('strong',r.name),node('span',` ${r.club} ${r.season}${r.jan==='in'?' · Jan signing':r.jan==='out'?' · Jan out':''}`,'muted'));
   [r.role,r.goals,r.assists,r.cs,ratingsVisible?r.rating:'–'].forEach(v=>tr.insertCell().textContent=v);}
  ps.append(t);
 }
 const sa=$('season-awards');
 if(sa)metricTiles('season-awards',[['Golden Boot',`${awards.boot.name} · ${awards.boot.val} goals`],['Playmaker',`${awards.playmaker.name} · ${awards.playmaker.val} assists`],['Golden Glove',`${awards.glove.name} · ${awards.glove.val} clean sheets`],['Player of the season',awards.player.name]]);
 const sb=$('story-box');
 if(sb){sb.replaceChildren();story.forEach(line=>sb.append(node('p',line)));}
 buildSplash(team,rank,games,rows,awards,story);
 $('results').hidden=true;splashStep=0;showSplashStep();
 if(livePlay)document.dispatchEvent(new Event('xi-progress'));
}
async function copy(text,success){try{await navigator.clipboard.writeText(text);note(success);}catch{note('Copy this: ');const i=node('input');i.className='copy-fallback';i.readOnly=true;i.value=text;i.setAttribute('aria-label','Text to copy');$('toast').append(i);i.focus();i.select();}}
function challengeURL(){const u=new URL(location.href);u.hash='';const q=new URLSearchParams({edition:'matchroom',v:'3',seed:seed.toString(16),pool:mask.toString(16),shape,mode,from:String(from),to:String(to),...cfg});if(dailyDay)q.set('daily',dailyDay);u.search=q.toString();return u;}
$('copy-link').onclick=()=>{if(location.protocol==='file:'){note('Open the hosted game to copy a challenge link.');return;}copy(challengeURL().href,'Challenge link copied. Send it to your mate.');};
$('copy-score').onclick=()=>{if(result){const {team,rank}=result;copy(`Draft the XI · ${team.pts} pts · ${team.w}W ${team.drew}D ${team.l}L · GD ${team.gf-team.ga} · ${rank}/${result.table.length} · challenge ${seed.toString(16)}`,'Result copied. Send it to your mate.');}};
// Live Classic reuses the complete solo draft and season. Room state only carries
// club/player indexes, formation, and bounded season decisions, never account data.
const clubIndex=new Map(clubs.map((c,i)=>[c,i]));
const nation=(p,c)=>{const i=c[5].indexOf(p)*3, code=nationData?.rows[clubIndex.get(c)]?.slice(i,i+3);return code&&code!=='---'?code:'';};
const nationLabel=code=>nationData?.codes[code]||code;
const chemEntries=entries=>entries.map(d=>d?{club:clubName(d.club),nation:nation(d.player,d.club)}:null);
const encode=d=>[clubIndex.get(d.club),d.club[5].indexOf(d.player)];
const ref=p=>Array.isArray(p)&&p.length===2&&p.every(Number.isInteger)?clubs[p[0]]?.[5]?.[p[1]]:null;
function loadLive(rules,formation){
 const q=new URLSearchParams(rules);q.set('shape',formation);cfg={...defaults};dailyDay=null;livePlay=true;
 readChallenge(q);silentRules=true;renderSetup();silentRules=false;$('start').click();
}
function liveSnapshot(){
 const picks=Array.from({length:11},(_,i)=>{if(!draft[i])return null;if(januarySigning&&i===januarySigning.slot&&januaryOut)return januaryOut;return encode(draft[i]);});
 return {picks,finish:matchday?{manager,january:januaryChoice,signing:januarySigning}:null,matchday};
}
function liveEvaluate(formation,picks,finish,day=38){
 if(!Object.hasOwn(shapes,formation)||!Array.isArray(picks)||picks.length!==11)return null;
 const seen=new Set(), names=new Set(), entries=Array(11).fill(null);
 for(let i=0;i<11;i++){
  const key=picks[i];if(key===null)continue;const p=ref(key);if(!p||seen.has(p[2])||names.has(p[0])||!pool.includes(clubs[key[0]]))return null;
  seen.add(p[2]);names.add(p[0]);entries[i]={player:p,club:clubs[key[0]]};
 }
 const count=seen.size;
 if(!finish)return {count};
 if(count!==11||!['attack','defence','balanced'].includes(finish.manager)||!['keep','swap'].includes(finish.january))return null;
 const style=cfg.manager==='1'?finish.manager:'balanced';
 const base=ratings(entries,style,formation);let effect=0,scorers=scorerWeights(entries,formation);
 if(cfg.january==='1'&&finish.january==='swap'){
  const signing=finish.signing;
  if(!signing||!Number.isInteger(signing.slot)||signing.slot<0||signing.slot>10)return null;
  const p=ref(signing.key);if(!p||!Array.isArray(signing.key)||!pool.includes(clubs[signing.key[0]]))return null;
  const role=shapeSlots(formation)[signing.slot];
  if(!pickFits(p,clubs[signing.key[0]],role))return null;
  if(entries.some((e,i)=>i!==signing.slot&&e&&samePlayer(e.player,p)))return null;
  if(entries[signing.slot]&&samePlayer(entries[signing.slot].player,p))return null;
  const swapped=entries.slice();swapped[signing.slot]={player:p,club:clubs[signing.key[0]]};
  const now=ratings(swapped,style,formation);
  effect={attack:now.attack-base.attack,defence:now.defence-base.defence};
  scorers={first:scorerWeights(entries,formation),second:scorerWeights(swapped,formation)};
 }
 const {team,rank,frames,games}=engine.simulate(seed,base,{seats:Number(cfg.seats),january:effect,watch:day===38?false:day,scorers,events:eventsFor(seed)});
 const t=day===38?team:frames[day-1].find(t=>t.id===0), fixture=games[day-1];
 return {count:11,miniStrength:base,result:{points:t.pts,gd:t.gf-t.ga,gf:t.gf,wins:t.w,rank:day===38?rank:frames[day-1].findIndex(t=>t.id===0)+1,played:day,fixture}};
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
window.XILiveGame={rules:()=>challengeURL().search.slice(1),shape:()=>shape,hasPool:()=>pool.length>0,start:loadLive,snapshot:liveSnapshot,evaluate:liveEvaluate,mini:(managers,roomSeed)=>extras.miniLeague(engine.random,engine.poisson,roomSeed,managers),cpu:liveCPU,name:key=>ref(key)?.[0]||'',
 snakeRoll,snakePick,snakeCPU,syncSnake,snakeClub:i=>clubs[i]?`${clubName(clubs[i])} ${clubs[i][1]}`:'',
 snakeNames:(players,p,i,slot)=>snakeOptions(players,p,clubs[i],slot).map(x=>x[0]),
 canDraft:(formations,shared=false)=>{const names=Object.fromEntries(roundGroups.map(g=>[g,new Set()]));for(const c of clubs)if((mask&(1<<codes.indexOf(c[0])))&&c[1]>=years[from]&&c[1]<=years[to])for(const p of c[5])names[p[1]]?.add(p[0]);const needs=formations.map(f=>shapeSlots(f).map(group));return roundGroups.every(g=>names[g].size>=(shared?needs.flat().filter(r=>r===g).length:Math.max(...needs.map(a=>a.filter(r=>r===g).length))));}};
const coverage=positionData?.coverage;if(coverage) $('position-coverage').textContent=`Of ${fmt.format(meta.entries)} squad entries, ${fmt.format(coverage.season)} have checked club-season roles, ${fmt.format(coverage.career_exact)} have specific career roles, and ${fmt.format(coverage.career_family||0)} have a narrower career role group. The rest keep their squad group, including ${fmt.format(coverage.keeper)} designated goalkeepers.`;
readChallenge();renderSetup();document.addEventListener('visibilitychange',()=>{if(!document.hidden)updateToday();});
})();
