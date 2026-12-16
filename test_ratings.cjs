'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const {create}=require('./ratings.js');
const context={window:{}};
vm.runInNewContext(fs.readFileSync('squads.js','utf8'),context);
const {meta,clubs}=context.window.DRAFT_DATA;
const rate=create(clubs);
let count=0;const distinct=new Set();
for(const club of clubs){for(const player of club[5]){
 const score=rate(player,club);assert(Number.isInteger(score)&&score>=55&&score<=95);
 assert.equal(rate(player,club),score);distinct.add(score);count++;
}}
assert.equal(count,meta.entries);assert(distinct.size>=20);
const player=['Example','DF','example'];
const club=(season,form)=>['ENG-PL',season,'Example FC',form,[],[player]];
const old=club('2014/15',null), next=club('2015/16',null), future=club('2025/26',null);
const example=create([old,old,next,future]);
assert.equal(example(player,old),create([old])(player,old));
assert.equal(example(player,next)-example(player,old),2);
assert(example(player,club('2015/16',220))>example(player,next));
assert(example(player,club('2015/16',80))<example(player,next));
console.log(`${count} ratings verified, ${distinct.size} distinct scores; future seasons excluded and duplicate seasons counted once`);
