'use strict';
(() => {
const $=id=>document.getElementById(id), data=window.DRAFT_DATA, engine=window.XISeason;
if(!data||!engine||!window.XIRatings){$('start').disabled=true;$('pool-stats').textContent='The game data didn’t load. Refresh to try again.';return;}
const {meta,clubs}=data, codes=Object.keys(meta.leagues), full=(1<<codes.length)-1;
const playerRating=window.XIRatings.create(clubs);
const badge=(rating,style='')=>{const badge=node('span',String(rating),`rating ${style}`);badge.title=`${rating} overall · game estimate`;badge.setAttribute('aria-label',`Overall rating ${rating}, game estimate`);return badge;};
let ratingsVisible=true;
const shapes={
 '4-3-3':[['LW','ST','RW'],['CM','CM','CM'],['LB','CB','CB','RB']],
 '4-4-2':[['ST','ST'],['LM','CM','CM','RM'],['LB','CB','CB','RB']],
 '3-5-2':[['ST','ST'],['LM','CM','CM','CM','RM'],['CB','CB','CB']],
 '4-2-3-1':[['ST'],['LM','CAM','RM'],['DM','DM'],['LB','CB','CB','RB']],
 '3-4-3':[['LW','ST','RW'],['LM','CM','CM','RM'],['CB','CB','CB']],
 '5-3-2':[['ST','ST'],['CM','CM','CM'],['LWB','CB','CB','CB','RWB']]
};
const roleName={ST:'Striker',LW:'Left wing',RW:'Right wing',LM:'Left midfield',RM:'Right midfield',CM:'Central midfield',CAM:'Attacking midfield',DM:'Defensive midfield',LB:'Left back',RB:'Right back',CB:'Centre back',LWB:'Left wing-back',RWB:'Right wing-back',GK:'Goalkeeper'};
const group=role=>role==='GK'?'GK':/^(ST|LW|RW)$/.test(role)?'FW':/B$/.test(role)?'DF':'MF';
const groupName={GK:'Goalkeeper',DF:'Defender',MF:'Midfielder',FW:'Forward'};
const budgets={easy:3,normal:1,hard:0};
const node=(t,s,c)=>{const n=document.createElement(t);if(s!==undefined)n.textContent=s;if(c)n.className=c;return n;};
const clubName=c=>c[2].replace(/\s+(?:F\.C\.|A\.F\.C\.|C\.F\.)$/,'');
const fmt=new Intl.NumberFormat('en-GB');
const seedWord=()=>crypto.getRandomValues(new Uint32Array(1))[0];
let mask=full, shape='4-3-3', mode='squad', difficulty='normal', seed=seedWord(), challenge=false, legacy=false;
let started=false, draft=[], target=null, candidate=null, draw=null, pool=[], busy=false, timer=null, result=null, rerolled=0, rejected=[];
const rows=()=>[...shapes[shape],['GK']];
const seats=()=>rows().flat();
const total=()=>draft.filter(Boolean).length;
const currentGroup=()=>target===null?null:group(seats()[target]);
const groupOpen=(g)=>seats().some((r,i)=>!draft[i]&&group(r)===g);
const used=p=>draft.some(d=>d&&(d.player[2]===p[2]||d.player[0]===p[0]));
const fits=p=>!used(p)&&(mode==='slot'?p[1]===currentGroup():groupOpen(p[1]));
const focus=id=>$(id).focus({preventScroll:true});
const note=text=>{$('toast').textContent=text;};
function readChallenge(){
 const q=new URLSearchParams(location.search), v=q.get('v'), m=q.get('pool'), k=q.get('seed'), f=q.get('shape');
 if(!['1','2'].includes(v)||!/^[\da-f]{1,8}$/i.test(k||'')||!/^[\da-f]{1,3}$/i.test(m||'')||!Object.hasOwn(shapes,f))return;
 const parsed=parseInt(m,16);if(!parsed||parsed>full)return;
 legacy=v==='1';mask=parsed;seed=parseInt(k,16);shape=f;challenge=true;
 const d=q.get('rules');difficulty=legacy?'hard':Object.hasOwn(budgets,d)?d:'normal';mode=!legacy&&q.get('mode')==='slot'?'slot':'squad';
}
const chips=codes.map((code,i)=>{
 const b=node('button',meta.leagues[code],'chip');b.type='button';b.dataset.league=code;$('leagues').append(b);
 b.onclick=()=>{const next=mask^(1<<i);if(!next){note('Keep at least one league in the pool.');return;}mask=next;renderSetup();};return b;
});
for(const s of Object.keys(shapes))$('formation').append(new Option(s,s));
function renderSetup(){
 const ls=codes.filter((_,i)=>mask&(1<<i));pool=clubs.filter(c=>ls.includes(c[0]));
 chips.forEach((b,i)=>{b.setAttribute('aria-pressed',Boolean(mask&(1<<i)));b.disabled=challenge;});
 $('all').disabled=challenge||mask===full;
 for(const [id,value] of [['formation',shape],['mode',mode],['difficulty',difficulty]]){$(id).value=value;$(id).disabled=challenge;}
 $('pool-stats').textContent=`${ls.length} ${ls.length===1?'league':'leagues'} · ${fmt.format(pool.length)} club-seasons · 2014/15–2025/26 squad snapshots`;
 $('challenge-banner').hidden=!challenge;
 $('challenge-banner').textContent=legacy?'Older mate challenge · same starting draw, now using the updated season simulator.':`Mate challenge · ${shape} · ${mode==='slot'?'Position first':'Club first'} · ${budgets[difficulty]} re-rolls · rules locked`;
}
function renderPitch(){
 const pitch=$('pitch');pitch.replaceChildren(node('div',undefined,'pitch-art'));let i=0;
 for(const roles of rows()){
  const line=node('div',undefined,'row');
  for(const role of roles){
   const index=i++, pick=draft[index], g=group(role);const b=node('button',undefined,`slot ${g}${pick?' filled':''}`);b.type='button';b.dataset.slot=index;
   const shirt=node('span',undefined,'shirt-label');shirt.append(node('span',role,'pos'));
   if(pick&&ratingsVisible)shirt.append(badge(playerRating(pick.player,pick.club),'rating-pitch'));
   b.append(shirt);
   if(pick){b.append(node('strong',pick.player[0],'name'));b.title=`${pick.player[0]} · ${clubName(pick.club)} ${pick.club[1]}`;}
   const pickLabel=pick?`: ${pick.player[0]}${ratingsVisible?`, overall rating ${playerRating(pick.player,pick.club)}`:''}`:'';
   b.setAttribute('aria-label',`${roleName[role]} slot ${index+1}${pickLabel}`);
   b.setAttribute('aria-pressed',index===target);b.disabled=!!pick||busy||!(mode==='slot'&&!draw||mode==='squad'&&candidate&&candidate[1]===g);
   if(!b.disabled)b.title=`${candidate?'Place '+candidate[0]+' at':'Draft for'} ${roleName[role]}`;
   b.onclick=()=>{if(b.disabled)return;if(mode==='slot'){target=index;renderPitch();renderDraw();$('spin').focus();}else if(candidate){place(candidate,index);}};
   line.append(b);
  }pitch.append(line);
 }
 $('shape').textContent=`FORMATION / ${shape}`;$('counter').textContent=`${total()} / 11`;$('progress').value=total();
 $('pitch-hint').textContent=mode==='slot'?'Choose an empty shirt before spinning.':'Pick a player, then place them in an open shirt.';
}
function renderDraw(){
 const n=total(), left=budgets[difficulty]-rerolled, done=n===11;
 $('draw-tag').textContent=done?'DRAFT COMPLETE':`PICK ${String(n+1).padStart(2,'0')} / 11`;
 $('rerolls').textContent=`Re-rolls left: ${left}`;$('reroll').textContent=`Re-roll (${left} left)`;
 $('club').textContent=draw?clubName(draw):busy?'Scanning…':'—';$('season').textContent=draw?draw[1]:'—';
 $('club-meta').textContent=draw?meta.leagues[draw[0]]:done?'All eleven shirts filled.':'';
 $('spin').disabled=busy||(mode==='slot'&&target===null);$('spin').hidden=!!draw||done;$('spin').textContent=busy?'Spinning…':'Spin the wheel';
 $('reroll').hidden=!draw||left<=0;$('sim').hidden=!done;$('sim').disabled=!!result;
 $('options').replaceChildren();$('club-sources').replaceChildren();$('picker').hidden=!draw;
 const hint=$('instructions');
 if(done){hint.textContent=result?'Your season is in the books.':'Can your XI win all 38?';return;}
 if(!draw){hint.textContent=busy?'Finding a club and season…':mode==='slot'?(target===null?'Select any open shirt on the pitch to start.':`Spinning for ${roleName[seats()[target]]}.`):'Spin for a club-season, then sign one player.';return;}
 hint.textContent=candidate?`Choose an open shirt for ${candidate[0]}.`:(mode==='slot'?`Pick a player for ${roleName[seats()[target]]}.`:'Select a player, then choose where they start.');
 const byName=(a,b)=>a[0].localeCompare(b[0],'en-GB');
 const order=['FW','MF','DF','GK'];
 const sort=$('sort').value;
 const players=draw[5].filter(fits).sort(sort==='name'?byName:sort==='rating'&&ratingsVisible?(a,b)=>playerRating(b,draw)-playerRating(a,draw)||byName(a,b):(a,b)=>order.indexOf(a[1])-order.indexOf(b[1])||byName(a,b));
 for(const player of players){
  const b=node('button',undefined,'option');b.type='button';b.setAttribute('aria-pressed',candidate===player);
  const info=node('span',undefined,'player-info');
  if(ratingsVisible)info.append(badge(playerRating(player,draw)));
  info.append(node('span',candidate===player?'Selected':mode==='slot'?'Sign →':'Select →','action'));
  b.append(node('span',player[1],`pos ${player[1]}`),node('strong',player[0]),info);
  b.onclick=()=>{
   if(!draw||!fits(player))return;
   if(mode==='slot'){place(player,target);return;}
   candidate=player;render();const slot=$('pitch').querySelector('.slot:not(:disabled)');
   if(slot){slot.focus({preventScroll:true});if(matchMedia('(max-width: 780px)').matches)slot.scrollIntoView({block:'center'});}
  };$('options').append(b);
 }
 const src=$('club-sources');src.append(document.createTextNode('Squad sources: '));
 draw[4].forEach((url,i)=>{if(i)src.append(document.createTextNode(' · '));const a=node('a',`Wikipedia (${new URL(url).hostname.split('.')[0]})`);a.href=url;a.target='_blank';a.rel='noopener noreferrer';src.append(a);});
}
function render(){renderPitch();renderDraw();}
function place(player,index){
 if(index===null||!draw||draft[index]||group(seats()[index])!==player[1]||!fits(player))return;
 draft[index]={player,club:draw};document.querySelector('.draft').classList.remove('rolling');target=null;candidate=null;draw=null;rejected=[];render();
 if(total()===11)$('sim').focus();else if(mode==='slot')$('pitch').querySelector('.slot:not(:disabled)')?.focus();else $('spin').focus();
}
function roll(isReroll){
 if(!started||busy||total()===11||(mode==='slot'&&target===null)||(!isReroll&&draw)|| (isReroll&&(!draw||rerolled>=budgets[difficulty])))return;
 const valid=pool.filter(c=>c[5].some(fits)), skip=isReroll?[...rejected,draw]:rejected;
 const choices=valid.filter(c=>!skip.includes(c));
 if(!choices.length){$('instructions').textContent=isReroll?'No other club-seasons fit this pick. Your re-roll wasn’t spent.':'No players fit the remaining slots. Try a broader pool in a new draft.';return;}
 if(isReroll){rejected=skip;rerolled++;}
 const key=(seed+Math.imul(total()+1,0x9e3779b9)+Math.imul(rejected.length,0x85ebca6b))>>>0;
 const rng=engine.random(key);const next=choices[Math.floor(rng()*choices.length)];
 const animate=!matchMedia('(prefers-reduced-motion: reduce)').matches;busy=true;draw=null;candidate=null;render();
 const finish=()=>{busy=false;draw=next;timer=null;document.querySelector('.draft').classList.remove('rolling');render();$('options').firstElementChild?.focus({preventScroll:true});};
 if(!animate){finish();return;}
 document.querySelector('.draft').classList.add('rolling');let step=0;
 function tick(){if(step>=8){finish();return;}const c=choices[Math.floor(rng()*choices.length)];$('club').textContent=clubName(c);$('season').textContent=c[1];timer=setTimeout(tick,48+step++*8);}tick();
}
$('all').onclick=()=>{mask=full;renderSetup();};
$('formation').onchange=e=>{shape=e.target.value;};$('mode').onchange=e=>{mode=e.target.value;};$('difficulty').onchange=e=>{difficulty=e.target.value;};
$('sort').onchange=renderDraw;
$('hide-ratings').onchange=e=>{
 ratingsVisible=!e.target.checked;
 const sort=$('sort');sort.querySelector('[value=rating]').disabled=!ratingsVisible;
 if(!ratingsVisible&&sort.value==='rating')sort.value='position';
 render();
};
$('start').onclick=()=>{started=true;$('setup').hidden=true;$('intro').hidden=true;$('room').hidden=false;render();if(mode==='slot')$('pitch').querySelector('.slot:not(:disabled)')?.focus();else focus('spin');};
$('spin').onclick=()=>roll(false);$('reroll').onclick=()=>roll(true);
$('reset').onclick=()=>{clearTimeout(timer);document.querySelector('.draft').classList.remove('rolling');draft=[];target=null;candidate=null;draw=null;busy=false;result=null;rerolled=0;rejected=[];legacy=false;started=false;challenge=false;ratingsVisible=true;$('hide-ratings').checked=false;$('sort').querySelector('[value=rating]').disabled=false;seed=seedWord();try{history.replaceState(null,'',location.pathname);}catch{}$('results').hidden=true;$('room').hidden=true;$('intro').hidden=false;$('setup').hidden=false;note('');renderSetup();focus('start');};
const average=values=>values.reduce((a,b)=>a+b,0)/values.length;
function ratings(){
 const strength=g=>average(draft.filter(d=>g.includes(d.player[1])).map(d=>(playerRating(d.player,d.club)-74)/16));
 const counts=new Map();for(const d of draft)counts.set(d.club,(counts.get(d.club)||0)+1);
 const chemistry=Math.min(.27,[...counts.values()].reduce((s,v)=>s+v*(v-1)*.025,0));
 const f=seats().filter(r=>group(r)==='FW').length, d=seats().filter(r=>group(r)==='DF').length;
 return {attack:1.1+strength(['FW'])*.82+strength(['MF'])*.32+chemistry+(f-2)*.10,defence:1.13+strength(['GK','DF'])*.9+strength(['MF'])*.27+chemistry+(d-4)*.10};
}
$('sim').onclick=()=>{
 if(total()!==11||result)return;
 result=engine.simulate(seed,ratings());const {team,rank,table,games}=result;$('sim').disabled=true;$('results').hidden=false;
 $('result-title').textContent=team.w===38?'38 wins. Perfect season.':rank===1?'League champions!':`${team.pts} points from 38 matches`;
 $('result-meta').textContent=`Finished ${rank} of ${table.length} · ${shape} · ${team.gf} scored, ${team.ga} conceded${team.l===0?' · Unbeaten':''}`;
 $('scorebox').replaceChildren();for(const [k,v] of [['Points',team.pts],['Wins',team.w],['Draws',team.drew],['Losses',team.l],['Goal diff.',team.gf-team.ga]]){const tile=node('div');tile.append(node('strong',String(v)),node('span',k));$('scorebox').append(tile);}
 $('matchbar').replaceChildren(...games.map(g=>node('i',undefined,g.result)));
 $('fixtures').replaceChildren(...games.map(g=>{const li=node('li');li.append(node('span',`${g.round} · ${g.home?'H':'A'} · ${g.opponent}`),node('strong',`${g.gf}–${g.ga} ${g.result}`,g.result));return li;}));
 const t=node('table'),head=t.createTHead().insertRow();t.setAttribute('aria-label','Final league table');for(const h of ['#','Team','W','D','L','GD','Pts']){const c=node('th',h);c.scope='col';head.append(c);}
 const body=t.createTBody();table.forEach((v,i)=>{const tr=body.insertRow();if(v.id===0)tr.className='your-xi';[i+1,v.name,v.w,v.drew,v.l,v.gf-v.ga,v.pts].forEach(x=>tr.insertCell().textContent=x);});$('league-table').replaceChildren(t);$('result-title').focus();
};
async function copy(text,success){try{await navigator.clipboard.writeText(text);note(success);}catch{note('Copy this: ');const i=node('input');i.className='copy-fallback';i.readOnly=true;i.value=text;i.setAttribute('aria-label','Text to copy');$('toast').append(i);i.focus();i.select();}}
$('copy-link').onclick=()=>{if(location.protocol==='file:'){note('Open the hosted game to copy a challenge link.');return;}const u=new URL(location.href);u.hash='';u.search=new URLSearchParams({v:'2',seed:seed.toString(16),pool:mask.toString(16),shape,mode,rules:difficulty}).toString();copy(u.href,'Challenge link copied. Send it to your mate.');};
$('copy-score').onclick=()=>{if(result){const {team,rank}=result;copy(`Draft the XI · ${team.pts} pts · ${team.w}W ${team.drew}D ${team.l}L · GD ${team.gf-team.ga} · ${rank}/20 · challenge ${seed.toString(16)}`,'Result copied. Send it to your mate.');}};
readChallenge();renderSetup();
})();
