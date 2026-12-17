'use strict';
// Fictional opposition. Independent seeded goal draws keep both player devices comparable.
((root)=>{
function random(seed){return ()=>{seed=(seed+0x6d2b79f5)|0;let t=Math.imul(seed^seed>>>15,1|seed);t^=t+Math.imul(t^t>>>7,61|t);return ((t^t>>>14)>>>0)/4294967296;};}
const names=['Your XI','Anchor Rovers','Beacon Vale','Cedar Athletic','Clocktower FC','Copper City','Eastgate Albion','Foundry United','Harbour Town','Highfield Juniors','Ironbridge City','Lantern Athletic','Maple Borough','Northbank AFC','Orchard County','Pinehurst SC','Quarry Rangers','Riverside Vale','Summit Wanderers','Westport Dynamo'];
function poisson(mean,rng){let n=0,p=1;const cut=Math.exp(-Math.max(.16,Math.min(4.7,mean)));do{n++;p*=rng();}while(p>cut);return n-1;}
function tally(team,ours,theirs){team.gf+=ours;team.ga+=theirs;if(ours>theirs){team.w++;team.pts+=3;}else if(ours===theirs){team.drew++;team.pts++;}else team.l++;}
function schedule(n){
 if(n%2){
  // Directed cycles at each distance, alternating direction, give each
  // team 19 home and 19 away fixtures without inventing a bye opponent.
  const rounds=[];
  for(let i=0;i<19;i++){const step=1+Math.floor(i/2)%((n-1)/2);rounds.push(Array.from({length:n},(_,h)=>[h,(h+(i%2?n-step:step))%n]));}
  return rounds;
 }
 const order=Array.from({length:n},(_,i)=>i), first=[];
 for(let r=0;r<n-1;r++){const round=[];for(let j=0;j<n/2;j++){const a=order[j],b=order[n-1-j];round.push((r+j)%2?[b,a]:[a,b]);}first.push(round);order.splice(1,0,order.pop());}
 const initial=Array.from({length:19},(_,r)=>{const row=first[r%(n-1)];return Math.floor(r/(n-1))%2?row.map(([a,b])=>[b,a]):row;});
 return [...initial,...initial.map(round=>round.map(([a,b])=>[b,a]))];
}
function simulate(seed,ratings,options={}){
 const setup=random(seed^0x69d3bac3), n=options.seats||20, games=[], frames=options.watch?[]:null;
 const surprises=options.events||[];
 const teams=names.slice(0,n).map((name,id)=>{
  const a=id?.83+setup()*1.13:ratings.attack,d=id?.71+setup()*1.17:ratings.defence, ai=options.cpu?.[id-1];
  return {id,name:ai?`CPU ${id}`:name,a:ai?.attack??a,d:ai?.defence??d,w:0,drew:0,l:0,gf:0,ga:0,pts:0};
 });
 const orderTable=()=>[...teams].sort((a,b)=>b.pts-a.pts||(b.gf-b.ga)-(a.gf-a.ga)||b.gf-a.gf||a.name.localeCompare(b.name));
 for(const [r,round] of schedule(n).entries())for(const [j,[h,a]] of round.entries()){
  // Odd leagues put two fixtures per side in each half-round. Count the
  // player’s own fixtures so match 19 is always the halfway point.
  const home=teams[h],away=teams[a],rng=random(seed^Math.imul(r*10+j+1,0x9e3779b9));
  const rngAway=random(Math.floor(rng()*2**32)^0xc2b2ae35);
  const ourFixture=h===0||a===0, second=games.length>=19;
  const event=ourFixture?surprises.find(e=>games.length+1>=e.round&&games.length+1<e.round+e.length):null;
  const bonusA=(second?(options.january?.attack||0):0)+(event?.attack||0), bonusD=(second?(options.january?.defence||0):0)+(event?.defence||0);
  const x=poisson(1.49+home.a+(h===0?bonusA:0)-.78*(away.d+(a===0?bonusD:0)),rng),y=poisson(1.18+away.a+(a===0?bonusA:0)-.78*(home.d+(h===0?bonusD:0)),rngAway);
  tally(home,x,y);tally(away,y,x);
  if(ourFixture){const isHome=h===0;const gf=isHome?x:y,ga=isHome?y:x;games.push({round:games.length+1,opponent:isHome?away.name:home.name,home:isHome,gf,ga,result:gf>ga?'W':gf===ga?'D':'L'});
   if(event)games.at(-1).event={label:event.label,detail:event.detail};
   // Scorers come from their own seeded stream so match scores never shift.
   if(options.scorers&&gf>0){const halves=Array.isArray(options.scorers)?null:options.scorers;const list=((halves?games.length<=19?halves.first:halves.second:options.scorers)||[]).filter(w=>w.w>0);if(list.length){const srng=random((seed^Math.imul(games.length,0x9e3779b9)^0x51ab3d7d)>>>0);const pick=key=>{let total=list.reduce((sum,w)=>sum+(w[key]||0),0),r=srng()*total;for(const w of list){r-=w[key]||0;if(r<=0)return w;}return list.at(-1);};const events=[];for(let i=0;i<gf;i++){const scorer=pick('w');const assist=srng()<.72?pick('a'):null;events.push({name:scorer.name,minute:1+Math.floor(srng()*90),assist:assist&&assist.name!==scorer.name?assist.name:null});}games.at(-1).scorers=events.sort((a,b)=>a.minute-b.minute);}}
   if(frames&&(options.watch===true||games.length===options.watch))frames[games.length-1]=orderTable().map(t=>({...t}));}
 }
 const table=orderTable();if(options.watch===true||options.watch===38)frames[37]=table;
 return {team:teams[0],rank:table.findIndex(t=>t.id===0)+1,table,games,frames};
}
function cup(seed,ratings){
 const rounds=['Quarter-final','Semi-final','Final'], names=['Vesper Athletic','Aurora Calcio','Atlantic Crown'];
 const results=[];
 for(let i=0;i<rounds.length;i++){
  const rng=random(seed^Math.imul(271+i,0x9e3779b9));
  const gf=poisson(1.32+ratings.attack-.78*(1.12+.22*i),rng),ga=poisson(1.25+1.22+.19*i-.78*ratings.defence,rng);
  const penalties=gf===ga, won=penalties?rng()<.5:gf>ga;
  results.push({round:rounds[i],opponent:names[i],gf,ga,penalties,won});if(!won)break;
 }
 return results;
}
root.XISeason={random,simulate,cup,poisson};
})(typeof window==='undefined'?module.exports:window);
