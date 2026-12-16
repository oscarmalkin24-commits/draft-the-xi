'use strict';
((root)=>{
const shapes={
 '4-3-3':[[['LW','ST','RW'],['CM','CM','CM'],['LB','CB','CB','RB']],'Spread the front three and keep a compact central midfield.'],
 '4-4-2':[[['ST','ST'],['LM','CM','CM','RM'],['LB','CB','CB','RB']],'Two strikers with a wide midfield supplying both flanks.'],
 '4-2-3-1':[[['ST'],['LM','CAM','RM'],['DM','DM'],['LB','CB','CB','RB']],'Two holding mids sit behind three creators and a lone striker.'],
 '4-5-1':[[['ST'],['LM','CM','CM','CM','RM'],['LB','CB','CB','RB']],'Pack the middle and let one striker lead the line.'],
 '3-4-3':[[['LW','ST','RW'],['LM','CM','CM','RM'],['CB','CB','CB']],'A wide front three backed by three centre-backs.'],
 '3-5-2':[[['ST','ST'],['LM','CM','CM','CM','RM'],['CB','CB','CB']],'A midfield five feeds two strikers with three at the back.'],
 '5-4-1':[[['ST'],['LM','CM','CM','RM'],['LWB','CB','CB','CB','RWB']],'A deep back five with one striker for the counter.'],
 '4-1-2-1-2':[[['ST','ST'],['CAM'],['CM','CM'],['DM'],['LB','CB','CB','RB']],'A narrow diamond puts a creator behind two strikers.'],
 '4-4-1-1':[[['ST'],['SS'],['LM','CM','CM','RM'],['LB','CB','CB','RB']],'A second striker links the flat midfield four to the lead striker.'],
 '5-3-2':[[['ST','ST'],['CM','CM','CM'],['LWB','CB','CB','CB','RWB']],'Wing-backs flank a back five and two forwards stay up top.'],
 '3-4-1-2':[[['ST','ST'],['CAM'],['LM','CM','CM','RM'],['CB','CB','CB']],'Three at the back with a playmaker behind the front two.'],
 '4-2-2-2':[[['ST','ST'],['CAM','CAM'],['DM','DM'],['LB','CB','CB','RB']],'Two holding mids cover a pair of creators and two strikers.']
};
function localDate(now=new Date()){return `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`;}
function dailySeed(day){let hash=2166136261;for(const c of `XI daily v1 ${day}`)hash=Math.imul(hash^c.charCodeAt(0),16777619);return hash>>>0;}
const api={shapes,localDate,dailySeed};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.XISetup=api;
})(globalThis);
