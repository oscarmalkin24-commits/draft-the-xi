'use strict';
// A fictional double round robin. The seed fixes the opponents and luck so
// players with the same link can compare decisions rather than different schedules.
((root)=>{
function random(seed){return ()=>{seed=(seed+0x6d2b79f5)|0;let t=Math.imul(seed^seed>>>15,1|seed);t^=t+Math.imul(t^t>>>7,61|t);return ((t^t>>>14)>>>0)/4294967296;};}
const names=['Your XI','Anchor Rovers','Beacon Vale','Cedar Athletic','Clocktower FC','Copper City','Eastgate Albion','Foundry United','Harbour Town','Highfield Juniors','Ironbridge City','Lantern Athletic','Maple Borough','Northbank AFC','Orchard County','Pinehurst SC','Quarry Rangers','Riverside Vale','Summit Wanderers','Westport Dynamo'];
function simulate(seed,ratings){
 const setup=random(seed^0x69d3bac3); const teams=names.map((name,id)=>({id,name,a:id ? .83+setup()*1.13 : ratings.attack,d:id ? .71+setup()*1.17 : ratings.defence,w:0,drew:0,l:0,gf:0,ga:0,pts:0}));
 const order=Array.from(teams.keys()), first=[];const games=[];
 for(let r=0;r<19;r++){const round=[];for(let j=0;j<10;j++){const a=order[j],b=order[19-j];round.push((r+j)%2?[b,a]:[a,b]);}first.push(round);order.splice(1,0,order.pop());}
 const rounds=[...first,...first.map(round=>round.map(([a,b])=>[b,a]))];
 function poisson(mean,rng){let n=0,p=1;const cut=Math.exp(-Math.max(.16,Math.min(4.7,mean)));do{n++;p*=rng();}while(p>cut);return n-1;}
 function tally(team,ours,theirs){team.gf+=ours;team.ga+=theirs;if(ours>theirs){team.w++;team.pts+=3;}else if(ours===theirs){team.drew++;team.pts++;}else team.l++;}
 for(const [r,round] of rounds.entries()) for(const [j,[h,a]] of round.entries()){
  const home=teams[h],away=teams[a],rng=random(seed^Math.imul(r*10+j+1,0x9e3779b9));
  // Fixed independent goal RNG per side, so improving a team can't change an opponent's luck.
  const rngAway=random(Math.floor(rng()*2**32)^0xc2b2ae35);
  const x=poisson(1.49+home.a-.78*away.d,rng),y=poisson(1.18+away.a-.78*home.d,rngAway);
  tally(home,x,y);tally(away,y,x);
  if(h===0||a===0){const isHome=h===0;const gf=isHome?x:y,ga=isHome?y:x;games.push({round:r+1,opponent:isHome?away.name:home.name,home:isHome,gf,ga,result:gf>ga?'W':gf===ga?'D':'L'});}
 }
 const table=[...teams].sort((a,b)=>b.pts-a.pts||(b.gf-b.ga)-(a.gf-a.ga)||b.gf-a.gf||a.name.localeCompare(b.name));
 return {team:teams[0],rank:table.findIndex(t=>t.id===0)+1,table,games};
}
root.XISeason={random,simulate};
})(typeof window==='undefined'?module.exports:window);
