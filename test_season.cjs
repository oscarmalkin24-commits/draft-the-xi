'use strict';
const {simulate}=require('./season.js').XISeason;
const assert=require('node:assert/strict');
for(let seed=0;seed<250;seed++){
 const low=simulate(seed,{attack:1,defence:1}), high=simulate(seed,{attack:2,defence:2});
 assert.deepEqual(low,simulate(seed,{attack:1,defence:1}));
 assert.equal(low.games.length,38);
 const fixturesByOpponent=new Map();
 for(const g of low.games)fixturesByOpponent.set(g.opponent,[...(fixturesByOpponent.get(g.opponent)||[]),g.home]);
 assert.equal(fixturesByOpponent.size,19);
 for(const pair of fixturesByOpponent.values())assert.deepEqual(pair.sort(),[false,true]);
 assert.equal(low.table.reduce((s,t)=>s+t.gf-t.ga,0),0);
 assert.equal(low.table.reduce((s,t)=>s+t.w-t.l,0),0);
 assert(high.team.pts>=low.team.pts);
 for(let i=0;i<38;i++){
  assert.equal(low.games[i].opponent,high.games[i].opponent);
  assert(high.games[i].gf>=low.games[i].gf);
  assert(high.games[i].ga<=low.games[i].ga);
 }
}
for(let n=2;n<=20;n++){
 const baseline=simulate(10,{attack:1,defence:1},{seats:n}), j=simulate(10,{attack:1,defence:1},{seats:n,january:{attack:.25}});
 const replay=simulate(10,{attack:1,defence:1},{seats:n,watch:true});
 assert.deepEqual(replay.games,baseline.games);
 assert.deepEqual(replay.frames[37],baseline.table);
 for(const [i,frame] of replay.frames.entries()){
  const ours=frame.find(t=>t.id===0);
  assert.equal(ours.w+ours.drew+ours.l,i+1);
  assert.equal(ours.pts,replay.games.slice(0,i+1).reduce((p,g)=>p+(g.result==='W'?3:g.result==='D'?1:0),0));
 }
 assert.deepEqual(simulate(10,{attack:1,defence:1},{seats:n,watch:19}).frames[18],replay.frames[18]);
 assert.equal(baseline.games.length,38);
 assert.equal(baseline.games.filter(g=>g.home).length,19);
 assert.deepEqual(baseline.games.slice(0,19),j.games.slice(0,19));
 assert(baseline.table.every(t=>t.w+t.drew+t.l===38));
 assert.equal(baseline.table.reduce((s,t)=>s+t.gf-t.ga,0),0);
}
console.log('250 fixture seeds passed round-robin, deterministic replay and scoring invariants');
