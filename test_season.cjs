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
console.log('250 fixture seeds passed round-robin, deterministic replay and scoring invariants');
