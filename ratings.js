'use strict';
// These scores are game estimates, not a player-stat or official ratings feed.
((root) => {
 const tier={'ENG-PL':5,'ESP-LL':5,'ITA-SA':4,'DEU-BL':4,'FRA-L1':3,'PRT-PL':2,'NLD-ED':2,'ENG-CH':1,'BEL-PL':1,'TUR-SL':1,'SCO-L1':0,'USA-MLS':0};
 function create(clubs){
  const seasonsByPlayer=new Map();
  for(const club of clubs){
   for(const player of club[5]){
    const id=player[2];
    if(!seasonsByPlayer.has(id))seasonsByPlayer.set(id,new Set());
    seasonsByPlayer.get(id).add(club[1]);
   }
  }
  return (player,club)=>{
   let prior=0;
   for(const season of seasonsByPlayer.get(player[2])||[]){if(season<club[1])prior++;}
   const experience=2*Math.min(4,prior)+Math.min(4,Math.max(0,prior-4));
   const form=Math.max(-7,Math.min(9,((club[3]??140)-140)*.09));
   return Math.max(55,Math.min(95,Math.round(68+(tier[club[0]]??0)+experience+form)));
  };
 }
 const api={create};
 if(typeof module!=='undefined'&&module.exports)module.exports=api;
 else root.XIRatings=api;
})(globalThis);
