'use strict';
((root)=>{
function chemistry(entries){
 let clubs=0,nations=0;
 for(let i=0;i<entries.length;i++)for(let j=0;j<i;j++){
  const a=entries[i],b=entries[j];if(!a||!b)continue;
  const sameClub=a.club===b.club, sameNation=!!a.nation&&a.nation===b.nation;
  if(sameClub)clubs++;if(sameNation)nations++;
 }
 const boost=Math.min(.27,clubs*.05+nations*.012);
 return {clubs,nations,score:Math.round(100*boost/.27),boost};
}
const trophies=[
 {id:'debut',title:'First Whistle',description:'Finish a 38-match season.'},
 {id:'champion',title:'Champions',description:'Win a league season with at least six teams.'},
 {id:'invincible',title:'Invincibles',description:'Finish a season without losing a match.'},
 {id:'perfect',title:'The Perfect 38',description:'Win all 38 matches.'},
 {id:'one-nation',title:'One Nation XI',description:'Finish a season with a starting XI all listed under the same nation.'},
 {id:'one-club',title:'One Club XI',description:'Finish a season with a starting XI from one club.'},
 {id:'clean-sheets',title:'Brick Wall',description:'Keep ten clean sheets in one season.'},
 {id:'europe',title:'European Nights',description:'Win the European Nights cup.'}
];
function earned({team,rank,table,games}, entries){
 const all=(key)=>entries.length===11&&!!entries[0]?.[key]&&entries.every(p=>p?.[key]===entries[0][key]);
 const ids=['debut'];
 if(rank===1&&table.length>=6)ids.push('champion');
 if(team.l===0)ids.push('invincible');
 if(team.w===38)ids.push('perfect');
 if(all('nation'))ids.push('one-nation');
 if(all('club'))ids.push('one-club');
 if(games.filter(g=>g.ga===0).length>=10)ids.push('clean-sheets');
 return ids;
}
const eventTypes=[
 {label:'Hot streak',detail:'Finishing improves',attack:.24,defence:0},
 {label:'Injury setback',detail:'Less threat going forward',attack:-.23,defence:0},
 {label:'Fixture fatigue',detail:'A little weaker at both ends',attack:-.1,defence:-.15},
 {label:'Defensive reset',detail:'The back line tightens up',attack:0,defence:.23},
 {label:'Confidence boost',detail:'Small boost at both ends',attack:.12,defence:.10}
];
function seasonEvents(random,seed){
 const draw=random(seed^0x3e57b119), pool=eventTypes.slice();
 return [4,12,23,31].map(week=>({round:week+Math.floor(draw()*5),length:2,...pool.splice(Math.floor(draw()*pool.length),1)[0]}));
}
const miniSort=(a,b)=>b.points-a.points||(b.gf-b.ga)-(a.gf-a.ga)||b.gf-a.gf||a.name.localeCompare(b.name)||a.id.localeCompare(b.id);
function miniLeague(random,score,seed,managers){
 const teams=managers.map(m=>({...m,played:0,w:0,d:0,l:0,points:0,gf:0,ga:0})), matches=[];
 const order=teams.slice();if(order.length%2)order.push(null);
 function round(h,a,week){
  const rng=random(seed^Math.imul(matches.length+1,0x469ab73d));
  const gf=score(1.49+h.attack-.78*a.defence,rng),ga=score(1.18+a.attack-.78*h.defence,rng);
  for(const [t,f,ag] of [[h,gf,ga],[a,ga,gf]]){
   t.played++;t.gf+=f;t.ga+=ag;if(f>ag){t.w++;t.points+=3;}else if(f===ag){t.d++;t.points++;}else t.l++;
  }
  matches.push({week,home:h.id,away:a.id,gf,ga});
 }
 const first=[];
 for(let r=0;r<order.length-1;r++){
  for(let i=0;i<order.length/2;i++){
   const left=order[i],right=order[order.length-1-i];if(!left||!right)continue;
   const [h,a]=(r+i)%2?[right,left]:[left,right];first.push({r,h,a});round(h,a,r+1);
  }
  order.splice(1,0,order.pop());
 }
 for(const {r,h,a} of first)round(a,h,r+order.length);
 return {table:teams.sort(miniSort),matches};
}
root.XIMatchroom={chemistry,trophies,earned,seasonEvents,miniLeague};
})(typeof window==='undefined'?module.exports:window);
