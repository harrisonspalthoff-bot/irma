// Illustrative serial flow for a single qualified product family. Source rows
// and edges are immutable; no inference of real routing or attacker reachability.
export const ROUTES={mill3:['VMC1','VMC2','VMC3'],mill5:['HMC1','HMC2'],turn:['LAT1','LAT2']};
const known=n=>typeof n==='number'&&Number.isFinite(n)&&n>=0;
const healthy=new Set(['OK','NONE','AVAILABLE','UNAFFECTED','ALTERNATE']);
const impaired=new Set(['DIRECT','DAMAGED','DEPENDENT','BLOCKED','STOPPED','CONTAINED']);
export function projectRouteCapacity({scenarioKey,assetStates,dependencies,routeFamily,capacity,days,shifts,spare=0,alternateShare=0,paper=0,resident=0,independentQa=0,manualShipping=0,override=null,horizonDays=366}){
 const machines=ROUTES[routeFamily];
 if(!machines||!scenarioKey||!Array.isArray(assetStates)||!Array.isArray(dependencies)||!known(capacity)||capacity<=0||
 !Number.isInteger(days)||days<1||days>7||!Number.isInteger(shifts)||shifts<1||shifts>3||!known(spare)||spare>100||!known(alternateShare)||alternateShare>100||!Number.isInteger(horizonDays)||horizonDays<1||horizonDays>366)return null;
 if(assetStates.some(r=>!r||r.scenario_key!==scenarioKey)||new Set(assetStates.map(r=>r.asset_id)).size!==assetStates.length)return null;
 const states=new Map(assetStates.map(r=>[r.asset_id,r]));
 const direct=new Map(),memo=new Map(),active=new Set();
 const missing=new Set(),usedEdges=[];
 function assetHour(id){
  if(direct.has(id))return direct.get(id);
  const r=states.get(id),s=String(r?.state??'').toUpperCase();
  let v=healthy.has(s)?0:impaired.has(s)&&known(r?.back_h)?r.back_h:null;
  if(override?.assetId===id&&known(override.availableAtHour)&&v!==null)v=Math.min(v,override.availableAtHour);
  if(v===null)missing.add('Source availability: '+id);
  direct.set(id,v);return v;
 }
 function serviceHour(id){
  if(memo.has(id))return memo.get(id);
  if(active.has(id)){missing.add('Service dependency cycle: '+id);return null}
  active.add(id);
  let h=assetHour(id);
  for(const edge of dependencies.filter(e=>e.consumer===id&&e.edge_kind==='SERVICE_DEPENDENCY')){
   usedEdges.push(edge);const p=serviceHour(edge.provider);
   h=h===null||p===null?null:Math.max(h,p);
  }
  active.delete(id);memo.set(id,h);return h;
 }
 function gate(id,bypass=false){
  const edges=dependencies.filter(e=>e.consumer===id&&e.edge_kind==='PRODUCTION_GATE');
  if(!edges.length){missing.add('Source gate: '+id);return null}
  if(bypass)return 0;
  const hours=edges.map(edge=>{usedEdges.push(edge);return serviceHour(edge.provider)});
  return hours.every(known)?Math.max(...hours):null;
 }
 // Newly received orders, approved existing programs, equal qualified machines.
 // Paper capability explicitly includes manual order intake and traveler release.
 const jobs=gate('NEW_JOB_RELEASE',paper===1),program=gate('PROGRAM_LOAD',resident===1);
 const quality=gate('INSPECTION_RECORD',independentQa===1);
 const motion=routeFamily==='mill5'?gate('MOTION_CONTROL'):0;
 const shipGate=gate('SHIP_RELEASE',manualShipping===1);
 const raw=machines.map(assetHour),wash=assetHour('WASH1'),cmm=assetHour('CMM1'),dock=assetHour('SHIP');
 if(![jobs,program,quality,motion,...raw,wash,cmm].every(known))return {available:false,missing:[...missing]};
 const ready=raw.map(h=>Math.max(h,jobs,program,motion));
 const qaReady=Math.max(cmm,quality);
 const shippingReadyHour=[dock,shipGate].every(known)?Math.max(dock,shipGate):null;
 // Nominal illustrative headroom: 25% machining, 10% finishing, no QA headroom.
 // Rates in units per scheduled hour; no WIP buffers, setup or transit delay.
 const shiftHours=8*shifts,rate=capacity/shiftHours;
 const stageAt=t=>({machining:rate*1.25*ready.filter(h=>h<=t).length/ready.length,finishing:wash<=t?rate*1.1:0,quality:qaReady<=t?rate:0});
 let firstOutputHour=null,normalOutputHour=null,zeroOutputHours=0,peakLoss=0,limitingHours={machining:0,finishing:0,quality:0};
 const dayPlan=[];
 for(let i=0;i<horizonDays;i++){
  const start=i*24,open=i%7<days,end=start+shiftHours;
  let units=0;
  if(open){
   const cuts=[...new Set([start,end,...[...ready,wash,qaReady].filter(t=>t>start&&t<end)])].sort((a,b)=>a-b);
   for(let j=1;j<cuts.length;j++){
    const a=cuts[j-1],b=cuts[j],h=b-a,stages=stageAt(a),min=Math.min(...Object.values(stages));
    // Alternate output is fully qualified outsourced end-to-end capacity,
    // available during constraint only, not a bypass of in-house QA.
    const output=Math.min(rate,min+Math.max(0,rate-min)*alternateShare/100);
    units+=output*h;
    if(output<=1e-9)zeroOutputHours+=h;
    if(output>1e-9&&firstOutputHour===null)firstOutputHour=a;
    if(output>=rate-1e-9&&normalOutputHour===null)normalOutputHour=a;
    if(min<rate-1e-9)for(const k of Object.keys(stages))if(Math.abs(stages[k]-min)<1e-9)limitingHours[k]+=h;
   }
  }
  const share=open?Math.min(1,Math.max(0,units/capacity)):0;
  if(open)peakLoss=Math.max(peakLoss,1-share);
  dayPlan.push({dayIndex:i,operatingDay:open,orderIntakeDay:open,availableCapacityShare:share,
   extraEligible:open&&normalOutputHour!==null&&start>=normalOutputHour,
   extraCatchupUnits:open&&normalOutputHour!==null&&start>=normalOutputHour?capacity*spare/100:0,
   basis:'Fictional equal-capacity qualified product family; typed source gates and elapsed returns'});
 }
 return {available:true,routeFamily,dayPlan,firstOutputHour,normalOutputHour,zeroOutputHours,limitingHours,shippingReadyHour,
  peakLoss,readiness:{jobRelease:jobs,programLoad:program,machining:ready,finishing:wash,quality:qaReady},
  stageNormalDailyUnits:{machining:capacity*1.25,finishing:capacity*1.1,quality:capacity},
  usedEdges:usedEdges.map(e=>({provider:e.provider,consumer:e.consumer,relation:e.relation})),
  missing:[...missing],sourceScenarioKey:scenarioKey};
}
// Exact graph reachability for explanation only; virtual gate nodes retained.
export function dependencyCascade(dependencies,assetId){
 const walk=direction=>{const seen=new Set([assetId]),queue=[assetId];while(queue.length){
  const x=queue.shift();for(const e of dependencies??[]){
   const from=direction==='up'?e.consumer:e.provider,to=direction==='up'?e.provider:e.consumer;
   if(from===x&&!seen.has(to)){seen.add(to);queue.push(to);}
  }
 }seen.delete(assetId);return [...seen]};
 return {upstream:walk('up'),downstream:walk('down')};
}
