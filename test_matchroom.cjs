'use strict';
const assert=require('node:assert/strict');
const {XISeason:engine}=require('./season');
const {XIMatchroom:extra}=require('./matchroom');
const {random,poisson,simulate}=engine;
const fs=require('node:fs'),vm=require('node:vm');
const ctx=vm.createContext({window:{}});
for(const f of ['squads.js','nation-data.js'])vm.runInContext(fs.readFileSync(`${__dirname}/${f}`,'utf8'),ctx);
const {DRAFT_DATA,XINations}=ctx.window;
assert.equal(XINations.rows.length,DRAFT_DATA.clubs.length);
let known=0;
for(const [i,row] of XINations.rows.entries()){
 assert.equal(row.length,DRAFT_DATA.clubs[i][5].length*3);
 for(const code of row.match(/.{3}/g))if(code!=='---'){assert(Object.hasOwn(XINations.codes,code));known++;}
}
assert.equal(known,XINations.listed);
const sc=(club,nation)=>({club,nation});
assert(Math.abs(extra.chemistry([sc('Arsenal','ENG'),null,sc('Arsenal','ENG')]).boost-.062)<1e-12);
assert.equal(extra.chemistry([sc('A',''),sc('B','')]).nations,0);
assert.equal(extra.chemistry(Array(11).fill(sc('A','ENG'))).boost,.27);
const entries=Array(11).fill(sc('A','ENG'));
assert.deepEqual(extra.earned({team:{l:0,w:38},rank:1,table:Array(8),games:Array(38).fill({ga:0})},entries),['debut','champion','invincible','perfect','one-nation','one-club','clean-sheets']);
assert(!extra.earned({team:{l:2,w:3},rank:4,table:Array(8),games:[]},[...entries.slice(1),sc('A','')]).includes('one-nation'));
let changed=0;
for(let s=0;s<50;s++){
 const events=extra.seasonEvents(random,s), strength={attack:1.2,defence:1.2};
 assert.equal(events.length,4);assert.equal(new Set(events.map(e=>e.label)).size,4);
 const plain=simulate(s,strength), full=simulate(s,strength,{events}), watched=simulate(s,strength,{events,watch:true});
 const january=simulate(s,strength,{events,january:{attack:.18}});
 assert.deepEqual(full.games,watched.games);assert.deepEqual(full.table,watched.table);
 assert.deepEqual(full.games.slice(0,19),january.games.slice(0,19));
 assert.equal(full.games.filter(x=>x.event).length,8);
 for(const [i,g] of full.games.entries())if(!g.event)assert.deepEqual(g,plain.games[i]);else if(g.gf!==plain.games[i].gf||g.ga!==plain.games[i].ga)changed++;
}
assert(changed>0);
for(let n=2;n<=10;n++){
 const entrants=Array.from({length:n},(_,i)=>({id:`p${i}`,name:`Manager ${i}`,attack:1+i*.11,defence:1+i*.08}));
 const league=extra.miniLeague(random,poisson,20,entrants);
 assert.deepEqual(league,extra.miniLeague(random,poisson,20,entrants));
 assert.equal(league.matches.length,n*(n-1));
 assert.equal(new Set(league.matches.map(m=>`${m.home}/${m.away}`)).size,n*(n-1));
 assert(league.table.every(t=>t.played===2*(n-1)&&t.played===t.w+t.d+t.l&&t.points===t.w*3+t.d));
 assert.equal(league.table.reduce((a,t)=>a+t.gf-t.ga,0),0);
}
console.log(`Matchroom passes: ${known} aligned nationality records, chemistry and trophy criteria, deterministic events (with and without January), home/away tables for 2–10 managers`);
