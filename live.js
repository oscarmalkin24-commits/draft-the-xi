'use strict';
(() => {
const $=id=>document.getElementById(id), game=window.XILiveGame;
if(!game)return;
const shapes=window.XISetup.shapes, alphabet='23456789ABCDEFGHJKLMNPQRSTUVWXYZ', prefix='draftxi-live-v3-';
const html=(tag,text,cls)=>{const el=document.createElement(tag);if(text!=null)el.textContent=text;if(cls)el.className=cls;return el;};
const button=(text,run)=>{const el=html('button',text,'quiet');el.type='button';el.onclick=run;return el;};
const cleanCode=s=>String(s).toUpperCase().replace(/[\s\-–—]/g,'');
const validCode=s=>s.length===8&&[...s].every(c=>alphabet.includes(c));
const chars=n=>[...crypto.getRandomValues(new Uint8Array(n))].map(x=>alphabet[x&31]).join('');
const pretty=s=>`${s.slice(0,4)}–${s.slice(4)}`;
let peer=null, uplink=null, model=null, role='', room='', myKey='', online=false, connecting=false, loaded=false, edit=false, ticket=0, timer, heartbeat, lastHeard=0, cpuTimer=null;
const links=new Map(), keyPattern=/^[A-Z2-9]{20}$/, noPicks=()=>Array(11).fill(null);
let library;
function loadPeer(){
 if(window.Peer)return Promise.resolve();
 if(!library){library=new Promise((resolve,reject)=>{
  const script=html('script');script.src='vendor/peerjs-1.5.5.min.js';script.onload=resolve;
  script.onerror=()=>{script.remove();reject(new Error('Multiplayer couldn’t load.'));};document.head.append(script);
 });library.catch(()=>{library=null;});}
 return library;
}
function status(text){$('live-status').textContent=text;}
function setEntry(){
 for(const id of ['live-create','mini-create','live-input','live-join-button'])$(id).disabled=connecting;
 $('live-entry').hidden=!!model;$('live-lobby').hidden=!model;
}
function reveal(){
 if($('intro').hidden&&$('live').hidden){$('reset').click();}
 for(const id of ['intro','ways','how','setup'])$(id).hidden=true;
 $('live').hidden=false;$('mates-challenge').hidden=true;setEntry();$('live-title').focus();$('live').scrollIntoView({block:'start'});
}
function inviteURL(){const u=new URL(location.href);u.search='?edition=matchroom';u.hash=`room=${room}`;return u.href;}
async function copy(value,label){
 try{await navigator.clipboard.writeText(value);status(label);}catch{
  const input=$('live-copy-fallback');input.hidden=false;input.value=value;input.focus();input.select();status('Copy the selected text to invite your mate.');
 }
}
const ruleText=rules=>{
 const q=new URLSearchParams(rules), mask=parseInt(q.get('pool'),16), league=Object.values(window.DRAFT_DATA.meta.leagues).filter((_,i)=>mask&(1<<i));
 const years=[...new Set(window.DRAFT_DATA.clubs.map(c=>c[1]))].sort();
 const from=years[q.get('from')], to=years[q.get('to')], diff=q.get('difficulty')||'normal';
 const extras=['manager','january','europe','chemistry','events'].filter(k=>q.get(k)==='1').map(k=>({manager:'Managers',january:'January window',europe:'European Nights',chemistry:'Club + nation chemistry',events:'Season surprises'})[k]);
 return `${league.length===12?'All 12 leagues':league.length<4?league.join(', '):`${league.length} leagues`} · ${from}–${to} · ${q.get('mode')==='slot'?'Position First':'Squad First'} · ${diff[0].toUpperCase()+diff.slice(1)} · ${q.get('rerolls')} re-roll${q.get('rerolls')==='1'?'':'s'} · ${q.get('show')==='0'?'Blind':q.get('rating')==='prime'?'Prime OVR':'Season OVR'} · ${q.get('seats')}-team league${extras.length?' · '+extras.join(' · '):''}`;
};
function currentRules(){
 const q=new URLSearchParams(game.rules());q.delete('daily');q.set('shape','4-3-3');q.set('style','classic');q.set('variant','standard');return q.toString();
}
const roomTitles={chill:'Chill game',competitive:'Competitive',welcome:'New players welcome',legends:'Old-school legends',fast:'Fast drafters',fun:'Just for fun'};
const person=(id,n,formation,cpu=false)=>({id,name:cpu?`CPU ${n}`:n===1?'Host':`Manager ${n}`,formation,cpu,connected:true,ready:cpu,picks:noPicks(),count:0,result:null,rerolls:0});
const myPlayer=()=>model?.players.find(p=>p.id===myKey);
const isSnake=()=>model?.style==='snake', isMini=()=>model?.style==='mini';
const miniTarget=()=>isMini()?'#mini-results':'#live-results';
const eligibleStart=()=>(isSnake()||model.players.length>=2)&&model.players.every(p=>p.cpu||(p.ready&&p.connected));
const notify=(conn,msg)=>{if(conn?.open){try{conn.send(msg);}catch{/* Connection handler updates presence. */}}};
function broadcast(){
 if(!model||role!=='host')return;
 const packet={v:1,type:'state',model};for(const c of links.values())notify(c,packet);render();queueCPU();
}
function setEdit(value){
 edit=value;$('setup').hidden=!edit;$('setup').classList.toggle('live-rule-edit',edit);$('live-settings').setAttribute('aria-expanded',String(edit));$('live-settings').textContent=edit?'Done editing rules':'Edit draft rules';
 if(edit)$('setup').scrollIntoView({block:'start'});
 else $('live-settings').scrollIntoView({block:'nearest'});
}
function paintFormation(mine){
 const target=$('live-formations');for(const b of target.children){b.disabled=!online||!mine;b.setAttribute('aria-pressed',b.dataset.liveShape===mine?.formation);}$('live-random-formation').disabled=!online||!mine;
 if(!mine||!Object.hasOwn(shapes,mine.formation))return;
 if($('live-pitch').dataset.formation===mine.formation)return;
 $('live-pitch').dataset.formation=mine.formation;
 const [rows,caption]=shapes[mine.formation];$('live-formation-caption').textContent=caption;
 $('live-pitch').replaceChildren(...[...rows,['GK']].map(roles=>{const line=html('div',null,'row');line.append(...roles.map(r=>html('span',r,'pos '+(r==='GK'?'GK':/^(SS|ST|LW|RW)$/.test(r)?'FW':/B$/.test(r)?'DF':'MF'))));return line;}));
}
function render(){
 setEntry();if(!model)return;
 const started=model.phase==='draft', mine=myPlayer();
 $('live-code').textContent=pretty(room);$('live-invite').hidden=started;
 const title=new URLSearchParams(model.rules).get('title'), roomTitle=Object.hasOwn(roomTitles,title)?roomTitles[title]:'';
 $('live-room-title').textContent=roomTitle;$('live-room-title').hidden=!roomTitle;
 $('live-controls').hidden=started;$('live-host-controls').hidden=role!=='host';$('live-rules').textContent=ruleText(model.rules);
 $('live-title').textContent=isMini()?(started?'Mates mini-league':'Mini-league lobby'):(started?'Live draft scoreboard':'Live draft lobby');
 $('mini-name-form').hidden=!isMini();$('mini-name').placeholder=mine?.name||'e.g. Gaffer';
 for(const id of ['watch-room-link','live-table-jump']){const el=$(id).matches('a')?$(id):$(id).querySelector('a');el.href=miniTarget();el.textContent=isMini()?'See the mini-league table ↑':'See live room scores ↑';}
 $('live-style-note').textContent=isSnake()?'Take turns. The order reverses each round, each footballer can be drafted once, and empty seats become CPUs at kick-off.':'Draft at the same time with the same rules and starting seed. Picks don’t block each other.';
 if(isMini())$('live-style-note').textContent='Draft at the same time, then kick off your 38-match season. Once everyone has kicked off, your teams play each other home and away in a separate table. Keep the host tab open.';
 for(const b of $('live-styles').children)b.setAttribute('aria-pressed',b.dataset.liveStyle===model.style);
 $('live-turn-panel').hidden=!started||!isSnake();
 if(started&&isSnake())renderSnake();
 $('live-count').textContent=`${model.players.length} / ${model.capacity} seats`;
 const roster=$('live-players');roster.replaceChildren();
 for(const p of model.players){
  const item=html('li',null,'live-player');item.dataset.manager=p.name;
  const emblem=html('span',p.cpu?'AI':p.id==='host'?'H':isMini()?Array.from(p.name).slice(0,2).join('').toUpperCase():p.name.split(' ').at(-1),'live-emblem');emblem.setAttribute('aria-hidden','true');
  const details=html('div');details.append(html('strong',p.name+(p.id===myKey?' (you)':'')));
  const latest=started&&p.last?` · ${game.name(p.last)}`:'';
  details.append(html('p',`${p.formation} · ${p.cpu?'CPU':p.connected?'Connected':'Disconnected'}${latest}`));
  item.append(emblem,details,html('span',started?(p.result?.played===38?'Finished':p.result?`Match ${p.result.played}/38`:`${p.count}/11`):p.cpu?'CPU':p.ready?'Ready':'Not ready',`live-pill${p.ready?' is-ready':''}`));
  if(p.cpu&&!started&&role==='host'){const b=button('Remove',()=>{model.players=model.players.filter(x=>x!==p);broadcast();});b.setAttribute('aria-label',`Remove ${p.name}`);item.append(b);}
  roster.append(item);
 }
 if(!started&&model.players.length<model.capacity){const item=html('li','Waiting for an opponent…','live-player empty');roster.append(item);}
 $('live-picks').hidden=!started;
 if(started&&$('live-picks').open)renderLineups();
 if(!started){
  paintFormation(mine);
  for(const b of $('live-seats').children){const n=Number(b.dataset.value);b.disabled=n<model.players.length;b.setAttribute('aria-pressed',n===model.capacity);}
  $('live-cpu').hidden=isMini();$('live-cpu').disabled=isMini()||model.players.length>=model.capacity;
  $('live-ready').textContent=mine?.ready?'Not ready anymore':'I’m ready';$('live-ready').setAttribute('aria-pressed',!!mine?.ready);$('live-ready').disabled=!online||!mine;
  $('live-start').hidden=role!=='host';$('live-start').disabled=!eligibleStart();
  $('live-start-hint').textContent=model.players.length<2&&!isSnake()?(isMini()?'Invite at least one mate to start.':'Invite a mate or add a CPU to start.'):eligibleStart()?(role==='host'?'Everyone’s ready. Kick off when you like.':'Everyone’s ready. Waiting for the host.'):'Everyone playing needs to be ready.';
 }
 paintMini(started);
 const humans=model.players.filter(p=>!p.cpu), finished=humans.some(p=>p.result);
 $('live-results').hidden=!started||!finished;
 $('live-results').querySelector('h3').textContent=isMini()?'38-match season comparison':'Season comparison';
 if(finished){
  const remaining=humans.filter(p=>p.result?.played!==38&&p.connected).length, offline=humans.filter(p=>p.result?.played!==38&&!p.connected).length;
  $('live-result-hint').textContent=remaining?`${remaining} season${remaining===1?'':'s'} still in play. The table updates as matches finish.`:offline?'Everyone still connected has finished.':'Full time. Same league format and seed for everyone.';
  const ranking=model.players.filter(p=>p.result).sort((a,b)=>b.result.points-a.result.points||b.result.gd-a.result.gd||b.result.gf-a.result.gf);
  const table=html('table');table.setAttribute('aria-label','Live room season comparison');const head=table.createTHead().insertRow();
  for(const label of ['Manager','P','W','GD','Pts']){const th=html('th',label);th.scope='col';head.append(th);}
  const body=table.createTBody();for(const p of ranking){const row=body.insertRow();if(p.id===myKey)row.className='your-xi';for(const text of [p.name+(p.id===myKey?' (you)':''),p.result.played,p.result.wins,p.result.gd,p.result.points])row.insertCell().textContent=text;}
  $('live-table').replaceChildren(table);
  const latest=html('ul',null,'fixtures live-latest');for(const p of ranking){const f=p.result.fixture;if(!f||p.cpu)continue;
   const li=html('li');li.append(html('span',`${p.name} · Match ${p.result.played} · ${f.opponent}`),html('strong',`${f.gf}–${f.ga}`,f.result));latest.append(li);}
  if(latest.children.length)$('live-table').append(latest);
 }
}
function paintMini(started){
 $('mini-results').hidden=!isMini()||!started;
 if($('mini-results').hidden)return;
 const registered=model.players.filter(p=>p.mini);
 const waiting=model.players.length-registered.length;
 const hint=$('mini-hint'), output=$('mini-table'), fixtures=$('mini-fixtures');
 const signature=JSON.stringify([room,model.rules,model.players.map(p=>[p.id,p.name,p.mini||null])]);
 if(output.dataset.signature===signature)return;
 output.dataset.signature=signature;output.replaceChildren();fixtures.replaceChildren();$('mini-fixture-wrap').hidden=!!waiting;
 if(waiting){hint.textContent=`${registered.length} / ${model.players.length} XIs locked. The head-to-head fixtures run after everyone plays their first season match (or skips to their result).`;return;}
 const names=new Map(registered.map(p=>[p.id,p.name]));
 const {table:standings,matches}=game.mini(registered.map(p=>({id:p.id,name:p.name,attack:p.mini.attack,defence:p.mini.defence})),parseInt(new URLSearchParams(model.rules).get('seed'),16));
 const sameRank=(a,b)=>a.points===b.points&&a.gf-a.ga===b.gf-b.ga&&a.gf===b.gf;
 const leader=standings[0],tied=sameRank(leader,standings[1]);
 hint.textContent=`${tied?'Joint top on points, goal difference and goals scored.':`${leader.name} wins the mini-league!`} ${matches.length} matches · 3 points for a win.`;
 const table=html('table');table.setAttribute('aria-label','Mates mini-league table');const head=table.createTHead().insertRow();
 for(const label of ['#','Manager','P','W','D','L','GD','Pts']){const th=html('th',label);th.scope='col';head.append(th);}
 const body=table.createTBody();let place=1;for(const [i,p] of standings.entries()){
  if(i&&!sameRank(p,standings[i-1]))place=i+1;
  const row=body.insertRow();if(p.id===myKey)row.className='your-xi';
  for(const x of [place,p.name+(p.id===myKey?' (you)':''),p.played,p.w,p.d,p.l,p.gf-p.ga,p.points])row.insertCell().textContent=x;
 }
 output.append(table);
 for(const f of matches){const li=html('li');li.append(html('span',`Round ${f.week} · ${names.get(f.home)} vs ${names.get(f.away)}`),html('strong',`${f.gf}–${f.ga}`));fixtures.append(li);}
}
function renderLineups(){
 if(!model)return;
 const target=$('live-lineups');target.replaceChildren();
 for(const p of model.players){
  if(p.cpu&&!isSnake()&&!model.players.some(x=>!x.cpu&&x.result))continue;
  const picked=p.picks.map(game.name).filter(Boolean);
  target.append(html('p',`${p.name}: ${picked.length?picked.join(', '):'No signings yet'}`));
 }
}
$('live-picks').ontoggle=()=>{if($('live-picks').open)renderLineups();};
const currentSnake=(n=model.snake.turn)=>{
 const seats=model.players.length, round=Math.floor(n/seats), spot=n%seats;
 return round<11?model.players[round%2?seats-spot-1:spot]:null;
};
function renderSnake(){
 const {club,slot,turn}=model.snake, current=currentSnake(), mine=myPlayer();
 const done=!current, round=Math.floor(turn/model.players.length), label=done?'All teams are drafted.':`${current.id===myKey?'Your turn':`${current.name} is picking`} · Round ${round+1} / 11`;
 if($('live-turn').textContent!==label)$('live-turn').textContent=label;
 const lineup=current?Array.from({length:model.players.length},(_,i)=>model.players[round%2?model.players.length-1-i:i].name).join(' → '):'';
 const clubName=game.snakeClub(club), extra=clubName&&loaded?game.snakeNames(model.players,current,club,slot).slice(0,35).join(', '):'';
 $('live-next').textContent=done?'Watch your 38 matches or jump to the result.':`${lineup}${clubName?` · ${clubName}${extra?`: ${extra}`:''}`:' · Waiting for a spin'}`;
 if(loaded&&mine)game.syncSnake({players:model.players,mine,current,club,slot,turn,done,online,send,text:label});
}
function commitSnake(p,slot,key){
 p.picks[slot]=key;p.last=key;p.count++;
 model.snake={turn:model.snake.turn+1,club:null,slot:null,skip:[]};
 if(!currentSnake())for(const player of model.players){if(!player.cpu)continue;player.result=game.evaluate(player.formation,player.picks,{manager:'balanced',january:'keep'})?.result||null;}
 broadcast();
}
function queueCPU(){
 clearTimeout(cpuTimer);
 if(role!=='host'||model?.phase!=='draft'||!isSnake())return;
 const current=currentSnake();if(!current||(current.connected&&!current.cpu))return;
 const turn=model.snake.turn;
 cpuTimer=setTimeout(()=>{
  if(role!=='host'||model?.snake?.turn!==turn||(current.connected&&!current.cpu))return;
  const pick=game.snakeCPU(model.players,current,turn);
  if(!pick){status('The chosen squad pool ran out of eligible players. Try a new room with a wider era or another league.');return;}
  commitSnake(current,pick.slot,pick.key);
 },475);
}
function snakeAction(p,m){
 const state=model.snake;if(!state||m.turn!==state.turn||currentSnake()!==p)return;
 if(m.type==='snake-roll'){
  if(typeof m.again!=='boolean'||m.again!==(state.club!==null))return;
  const max=Number(new URLSearchParams(model.rules).get('rerolls'));
  const slot=m.again?state.slot:m.slot;
  if(m.again&&p.rerolls>=max)return;
  const skip=m.again?[...state.skip,state.club]:[], club=game.snakeRoll(model.players,p,slot,state.turn,skip);
  if(club===null){if(role==='host'&&p.id===myKey)status('No other squad fits this pick. Your re-roll was not spent.');else notify(links.get(p.id),{v:1,type:'notice',text:'No other squad fits this pick. No re-roll spent.'});return;}
  if(m.again)p.rerolls++;
  Object.assign(state,{club,slot,skip});broadcast();
 }else if(state.club!==null&&game.snakePick(model.players,p,state.club,m.slot,m.key,state.slot))commitSnake(p,m.slot,m.key);
}
function setProgress(p,m){
 if(model.phase!=='draft'||p.cpu||p.result?.played===38)return;
 const day=m.matchday??(m.finish?38:0);
 if(!Number.isInteger(day)||day<0||day>38||day<(p.result?.played||0)||(day>0)!==!!m.finish)return;
 if(isSnake()&&currentSnake())return;
 const data=game.evaluate(p.formation,m.picks,m.finish,day||38);if(!data||data.count<p.count||(isSnake()&&data.count!==p.count))return;
 const same=(a,b)=>a&&b&&a[0]===b[0]&&a[1]===b[1];
 // Reordering before kick-off is allowed; neither changing signed players nor changing
 // the lineup after the first published result is allowed.
 if(p.picks.some((key,i)=>key&&(p.result?!same(key,m.picks[i]):!m.picks.some(v=>same(key,v)))))return;
 const added=m.picks.find(v=>v&&!p.picks.some(key=>same(key,v)));if(added)p.last=added;
 p.picks=m.picks;p.count=data.count;if(data.result){p.result=data.result;if(isMini()&&!p.mini)p.mini=data.miniStrength;}broadcast();
}
function action(p,m){
 if(!p||!p.connected)return;
 if(m.type==='progress'){setProgress(p,m);return;}
 if(isSnake()&&model.phase==='draft'&&(m.type==='snake-roll'||m.type==='snake-pick')){snakeAction(p,m);return;}
 if(model.phase!=='lobby')return;
 if(m.type==='ready'&&typeof m.ready==='boolean')p.ready=m.ready;
 else if(m.type==='nickname'&&isMini()&&typeof m.name==='string'){
  const name=m.name.trim().replace(/\s+/g,' ');
  if(!name||name.length>22||/[\p{C}]/u.test(name)||/^manager \d+$/i.test(name)||model.players.some(other=>other!==p&&other.name.toLowerCase()===name.toLowerCase())){
   const text='Try a different nickname (up to 22 characters, not a default Manager name).';
   if(p.id===myKey)status(text);else notify(links.get(p.id),{v:1,type:'notice',text});return;
  }
  p.name=name;const text=`Nickname set: ${name}`;if(p.id===myKey)status(text);else notify(links.get(p.id),{v:1,type:'notice',text});
 }
 else if(m.type==='formation'&&Object.hasOwn(shapes,m.formation)){p.formation=m.formation;p.ready=false;}
 else return;
 broadcast();
}
function send(m){if(!online)return;if(role==='host')action(myPlayer(),m);else notify(uplink,{v:1,...m});}
function startLocal(){
 if(loaded||model.phase!=='draft'||!myPlayer())return;
 loaded=true;game.start(model.rules,myPlayer().formation);if(isSnake())renderSnake();$('mates-challenge').hidden=false;$('live-table-jump').hidden=false;
 if(!$('room').hidden){$('room').scrollIntoView({block:'start'});status(isSnake()?'Snake is live. Wait for your turn to spin or pick.':'Draft is live. Each manager spins and picks on their own device.');}
}
function begin(){
 if(role!=='host'||model?.phase!=='lobby'||!eligibleStart())return;
 const fill=isSnake()?Array.from({length:model.capacity-model.players.length},(_,i)=>person(`auto-${i}`,i+1+model.players.filter(p=>p.cpu).length,myPlayer().formation,true)):[];
 if(!game.canDraft([...model.players,...fill].map(p=>p.formation),isSnake())){status('Not enough players for those formations. Try a wider era or another league in Edit draft rules.');return;}
 setEdit(false);if(isSnake()){
  for(const p of fill){let n=1;while(model.players.some(x=>x.name===`CPU ${n}`))n++;p.name=`CPU ${n}`;model.players.push(p);}
  model.snake={turn:0,club:null,slot:null,skip:[]};
 }model.phase='draft';startLocal();
 for(const [i,p] of model.players.entries())if(p.cpu&&!isSnake()){p.picks=game.cpu(p.formation,i);const evaluation=game.evaluate(p.formation,p.picks,{manager:'balanced',january:'keep'});p.result=evaluation?.result||null;p.count=p.picks.filter(Boolean).length;}
 broadcast();
}
function hostConnection(c,owner){
 if(owner!==peer||role!=='host'||links.size>=17){c.close();return;}
 let id;
 let lastSeen=Date.now(), pulse;
 const idle=setTimeout(()=>{if(!id)c.close();},8500);
 c.on('data',m=>{
  if(owner!==peer||!m||m.v!==1||!model)return;
  if(!id){
   if(m.type!=='hello'||typeof m.key!=='string'||!keyPattern.test(m.key))return;
   let p=model.players.find(x=>x.id===m.key&&!x.cpu);
   if((p&&links.has(m.key))||(!p&&(model.phase!=='lobby'||model.players.length>=model.capacity))){notify(c,{v:1,type:'reject',text:p?'That player is already connected.':model.phase==='lobby'?'This room is full.':'The draft has already started.'});setTimeout(()=>c.close(),250);return;}
   if(!p){let seat=2;while(model.players.some(x=>x.name===`Manager ${seat}`))seat++;p=person(m.key,seat,'4-3-3');model.players.push(p);}
   id=m.key;clearTimeout(idle);p.connected=true;links.set(id,c);lastSeen=Date.now();
   pulse=setInterval(()=>{if(owner!==peer){clearInterval(pulse);return;}if(Date.now()-lastSeen>35000){departed();c.close();return;}notify(c,{v:1,type:'ping'});},5000);
   broadcast();return;
  }
  if(links.get(id)!==c)return;lastSeen=Date.now();
  if(m.type==='leave'){departed();c.close();return;}
  if(m.type!=='pong')action(model.players.find(p=>p.id===id),m);
 });
 const departed=()=>{
  clearTimeout(idle);clearInterval(pulse);if(owner!==peer||!id||links.get(id)!==c)return;
  links.delete(id);const p=model.players.find(p=>p.id===id);
  if(model.phase==='lobby')model.players=model.players.filter(x=>x!==p);
  else if(p)p.connected=false;
  broadcast();
 };
 c.on('close',departed);c.on('error',departed);
 c.peerConnection?.addEventListener('connectionstatechange',()=>{if(['closed','failed'].includes(c.peerConnection?.connectionState))departed();});
}
function validModel(s){
 return s&&['lobby','draft'].includes(s.phase)&&Number.isInteger(s.capacity)&&s.capacity>=2&&s.capacity<=10&&['classic','snake','mini'].includes(s.style)&&(s.style!=='snake'||s.phase==='lobby'||s.snake&&Number.isInteger(s.snake.turn)&&s.snake.turn>=0&&s.snake.turn<=110&&(s.snake.club===null||Number.isInteger(s.snake.club)))&&typeof s.rules==='string'&&s.rules.length<750&&new URLSearchParams(s.rules).get('v')==='3'&&Array.isArray(s.players)&&s.players.length<=s.capacity&&s.players.every(p=>p&&typeof p.id==='string'&&typeof p.name==='string'&&p.name.length<32&&Object.hasOwn(shapes,p.formation)&&Array.isArray(p.picks)&&p.picks.length===11&&Number.isInteger(p.count)&&p.count>=0&&p.count<=11&&(!p.mini||['attack','defence'].every(k=>Number.isFinite(p.mini[k])&&Math.abs(p.mini[k])<=10))&&(!p.result||['points','gd','gf','wins','rank','played'].every(k=>Number.isInteger(p.result[k]))));
}
function guestConnection(c,owner){
 uplink=c;
 c.on('open',()=>{if(owner===peer&&uplink===c)notify(c,{v:1,type:'hello',key:myKey});});
 c.on('data',m=>{
  if(owner!==peer||uplink!==c||!m||m.v!==1)return;
  lastHeard=Date.now();
  if(m.type==='notice'){if(typeof m.text==='string')status(m.text.slice(0,120));return;}
  if(m.type==='ping'){notify(c,{v:1,type:'pong'});return;}
  if(m.type==='closed'){lost('The host ended the live room. You can still use a play-anytime challenge.',false);return;}
  if(m.type==='reject'){lost(typeof m.text==='string'?m.text.slice(0,120):'Couldn’t enter the room.');return;}
  if(m.type!=='state'||!validModel(m.model)||!m.model.players.some(p=>p.id===myKey))return;
  const resumed=!online&&loaded, joined=!online&&!loaded;clearTimeout(timer);model=m.model;online=true;connecting=false;render();
  if(!heartbeat)heartbeat=setInterval(()=>{if(online&&Date.now()-lastHeard>35000)lost('The host is no longer responding. Try reconnecting or use a play-anytime challenge.');},5000);
  if(joined&&model.phase==='lobby')status('Connected. Pick a formation and tell the host when you’re ready.');
  if(resumed){status('Reconnected. Your draft is syncing again.');send({type:'progress',...game.snapshot()});}
  startLocal();
 });
 const ended=()=>{if(owner===peer&&uplink===c)lost('Connection to the host dropped. Try reconnecting, or keep playing on this device.');};
 c.on('close',ended);c.on('error',ended);
}
function sayGoodbye(){if(role==='host')for(const c of links.values())notify(c,{v:1,type:'closed'});else notify(uplink,{v:1,type:'leave'});}
function teardown(gracefully=false){
 if(gracefully)sayGoodbye();
 ++ticket;clearTimeout(timer);clearTimeout(cpuTimer);clearInterval(heartbeat);heartbeat=null;const old=peer;peer=null;uplink=null;links.clear();online=false;connecting=false;
 if(old&&!old.destroyed){if(gracefully)setTimeout(()=>old.destroy(),250);else old.destroy();}
}
function lost(text,canReconnect=true){
 teardown();setEntry();status(text);if(loaded&&isSnake())renderSnake();
 if(canReconnect&&role==='guest'&&model){$('live-ready').disabled=true;$('live-status').append(' ',button('Reconnect',()=>connect('guest',room,true)));}
}
async function connect(kind,code='',retry=false,style='classic'){
 if(connecting||online)return;
 role=kind;room=code||(kind==='host'?chars(8):'');myKey=kind==='host'?'host':retry?myKey:chars(20);
 connecting=true;const attempt=++ticket;status(kind==='host'?'Opening a private room…':'Connecting to the host…');setEntry();
 timer=setTimeout(()=>{if(attempt===ticket)lost(kind==='host'?'Couldn’t reach the multiplayer service. Try again or use a play-anytime link.':'Couldn’t reach that room. Check the code and that the host still has their tab open.');},15000);
 try{await loadPeer();if(attempt!==ticket)return;
  const conn=kind==='host'?new Peer(prefix+room,{secure:true}):new Peer({secure:true});peer=conn;
  conn.on('open',()=>{
   if(peer!==conn)return;
   if(kind==='host'){
    clearTimeout(timer);connecting=false;online=true;model={phase:'lobby',style,capacity:style==='mini'?4:2,players:[person('host',1,game.shape())],rules:currentRules()};
    status(isMini()?'Your mini-league is open. Share the invite with your mates.':'Your room is open. Invite a mate or add a CPU.');render();
   }else guestConnection(conn.connect(prefix+room,{reliable:true,serialization:'json'}),conn);
  });
  conn.on('connection',c=>kind==='host'?hostConnection(c,conn):c.close());
  conn.on('disconnected',()=>{if(peer===conn&&!conn.destroyed)try{conn.reconnect();}catch{}});
  conn.on('error',e=>{
   if(peer!==conn)return;
   if(e.type==='unavailable-id'&&kind==='host'&&connecting&&!retry){teardown();connect('host','',true,style);return;}
   if(!online||conn.destroyed)lost(e.type==='peer-unavailable'?'Room not found. Check the code and that the host still has their tab open.':'Couldn’t connect to live multiplayer. Try again or use a play-anytime link.');
  });
 }catch{if(attempt===ticket)lost('Multiplayer couldn’t load. Try again or use a play-anytime link.');}
}
function close(){
 teardown(true);model=null;role='';room='';myKey='';loaded=false;edit=false;
 $('mini-table').dataset.signature='';$('mini-name').value='';$('setup').classList.remove('live-rule-edit');$('live-copy-fallback').hidden=true;$('live-settings').textContent='Edit draft rules';$('live-settings').setAttribute('aria-expanded','false');$('live-title').textContent='Live draft';
 $('live').hidden=true;$('mates-challenge').hidden=false;$('live-table-jump').hidden=true;$('live-exit').textContent='Back';$('live-input').value='';status('');setEntry();
 if(location.hash.startsWith('#room='))try{history.replaceState(null,'',`${location.pathname}${location.search}`);}catch{}
}
$('open-live').onclick=reveal;
$('live-create').onclick=()=>{connect('host');$('live-exit').textContent='Leave room';};
$('mini-create').onclick=()=>{reveal();connect('host','',false,'mini');$('live-exit').textContent='Leave room';};
$('mini-name-form').onsubmit=e=>{e.preventDefault();const input=$('mini-name');if(online&&model?.phase==='lobby'){send({type:'nickname',name:input.value});input.value='';}};
$('live-join').onsubmit=e=>{e.preventDefault();const value=cleanCode($('live-input').value);if(!validCode(value)){status('Enter the 8-character room code from your mate.');return;}connect('guest',value);$('live-exit').textContent='Leave room';};
$('live-copy').onclick=()=>copy(room,'Room code copied.');
$('live-share').onclick=async()=>{
 const url=inviteURL();if(navigator.share){try{await navigator.share({title:'Draft the XI · Live room',url});return;}catch(e){if(e.name==='AbortError')return;}}
 copy(url,'Invite link copied. Send it to your mate.');
};
$('live-ready').onclick=()=>send({type:'ready',ready:!myPlayer()?.ready});
$('live-start').onclick=begin;
for(const b of $('live-styles').children)b.onclick=()=>{
 if(role!=='host'||model?.phase!=='lobby'||model.style===b.dataset.liveStyle)return;
 model.style=b.dataset.liveStyle;if(isMini())model.players=model.players.filter(p=>!p.cpu);for(const p of model.players)if(!p.cpu)p.ready=false;broadcast();
};
$('live-settings').onclick=()=>setEdit(!edit);
$('live-cpu').onclick=()=>{if(role!=='host'||model?.phase!=='lobby'||isMini()||model.players.length>=model.capacity)return;let n=1;while(model.players.some(p=>p.name===`CPU ${n}`))n++;model.players.push(person(`cpu-${n}`,n,myPlayer().formation,true));broadcast();};
for(let n=2;n<=10;n++){const b=button(String(n),()=>{if(model?.phase!=='lobby'||n<model.players.length)return;model.capacity=n;broadcast();});b.dataset.value=n;$('live-seats').append(b);}
for(const formation of Object.keys(shapes)){const b=button(formation,()=>send({type:'formation',formation}));b.dataset.liveShape=formation;$('live-formations').append(b);}
$('live-random-formation').onclick=()=>{const mine=myPlayer();if(!online||!mine||model?.phase!=='lobby')return;const choices=Object.keys(shapes).filter(formation=>formation!==mine.formation);send({type:'formation',formation:choices[Math.floor(Math.random()*choices.length)]});};
$('live-exit').onclick=()=>{if(loaded&&role==='host'&&!confirm('Leaving ends the live room for everyone. Leave the room?'))return;
 const playing=loaded;close();if(playing)$('reset').click();else {for(const id of ['intro','ways','how','setup'])$(id).hidden=false;$('open-live').focus();}
};
$('reset').addEventListener('click',event=>{if($('live').hidden)return;if(loaded&&role==='host'&&!confirm('Starting a new draft ends the live room. Continue?')){event.stopImmediatePropagation();return;}close();},true);
$('live-fallback').onclick=event=>{
 if(loaded){event.preventDefault();$('copy-link').focus();$('mates-challenge').scrollIntoView({block:'start'});return;}
 event.preventDefault();const rules=model?.rules;const form=myPlayer()?.formation;close();
 if(rules){const u=new URL(location.href);const q=new URLSearchParams(rules);if(form)q.set('shape',form);u.search=q.toString();u.hash='mates-challenge';location.assign(u);}
 else {for(const id of ['intro','ways','how','setup'])$(id).hidden=false;$('copy-link').focus();$('mates-challenge').scrollIntoView({block:'start'});}
};
document.addEventListener('xi-rules',()=>{
 if(role!=='host'||model?.phase!=='lobby'||!edit)return;
 const updated=currentRules();if(updated===model.rules)return;model.rules=updated;for(const p of model.players)if(!p.cpu)p.ready=false;
 broadcast();status('Rules updated. Everyone needs to ready up again.');
});
document.addEventListener('xi-progress',()=>{if(loaded)send({type:'progress',...game.snapshot()});});
window.addEventListener('pagehide',e=>{if(!e.persisted)sayGoodbye();});
const fromLink=cleanCode(location.hash.startsWith('#room=')?location.hash.slice(6):'');
if(validCode(fromLink)){reveal();$('live-input').value=fromLink;$('live-join').requestSubmit();}
})();
