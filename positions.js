'use strict';
(() => {
 const group=role=>role==='GK'?'GK':/^(SS|ST|LW|RW|LF|RF)$/.test(role)?'FW':/B$/.test(role)?'DF':'MF';
 const near={LB:['LWB','CB'],RB:['RWB','CB'],LWB:['LB','LM'],RWB:['RB','RM'],CB:['LB','RB','DM'],DM:['CM','CB'],CM:['DM','CAM','LM','RM'],CAM:['CM','SS','LW','RW'],LM:['LW','LWB','CM'],RM:['RW','RWB','CM'],LW:['LM','CAM','SS','RW','LF'],RW:['RM','CAM','SS','LW','RF'],LF:['LW','ST','SS','CAM'],RF:['RW','ST','SS','CAM'],SS:['CAM','ST','LW','RW','LF','RF'],ST:['SS','LF','RF']};
 const families={FB:['LB','RB'],WB:['LWB','RWB'],W:['LW','RW'],WM:['LM','RM']};
 function record(p,c,data){
  const season=data?.seasons?.[`${c?.[0]}|${c?.[1]}|${c?.[2]}`]?.[p[2]], career=data?.career?.[p[2]];
  return season||(career?.[0].some(role=>group(families[role]?.[0]||role)===p[1])?career:null);
 }
 function fit(p,role,roles=[]){
  if(!role)return 'broad';
  if(p[1]==='GK'||role==='GK')return p[1]===role?'natural':'out';
  if(roles.includes(role))return 'natural';
  if(roles.some(r=>families[r]?.includes(role)))return 'broad';
  if(roles.some(r=>near[r]?.includes(role)))return 'near';
  if(p[1]===group(role))return roles.length?'cover':'broad';
  return 'out';
 }
 const penalty=(p,role,roles)=>({natural:0,broad:0,near:3,cover:7,out:role==='GK'||p[1]==='GK'?38:18})[fit(p,role,roles)];
 const api={group,record,fit,penalty};
 if(typeof module!=='undefined')module.exports=api;else window.XIPositions=api;
})();
