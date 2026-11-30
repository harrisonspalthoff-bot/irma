import {simulateOrderQueue} from './pairedProduction.js';

/**
 * Paired, dependency-aware recovery sensitivity for an explicitly configured
 * fictional or operator-assumption plant. This NEVER changes a Foundry source
 * run, and never turns a detection timestamp into a restoration duration.
 *
 * No QA clearance, dependency evidence, orders, shifts or shipping availability
 * may be guessed. Unknown inputs produce null effects with named blockers.
 */
const knownHour=(x,label)=>{
 if(typeof x!=='number'||!Number.isFinite(x)||x<0||x>1e9)throw new Error(label+' must be a finite nonnegative hour');
 return x;
};
const availableStatuses=new Set(['AVAILABLE','OK','UNAFFECTED']);
function asHour(value,label){return value==null?null:knownHour(value,label);}
function nonOverlap(windows){
 for(let i=1;i<windows.length;i++)if(windows[i].startHour<windows[i-1].endHour)
  throw new Error('Single-bottleneck production windows overlap');
}
export function operationalRecovery({
 scenarioKey,assetStates,requiredProductionAssets,requiredDependencies=[],
 availabilityOverrides=[],qaReleasedAtHour=null,productionWindows=[],
 shippingRestoredAtHour=null,orders=[],finishedGoodsUnits=0,
 horizonHour,labor=null
}){
 if(typeof scenarioKey!=='string'||!scenarioKey)throw new Error('Exact scenarioKey is required');
 if(!Array.isArray(assetStates)||!Array.isArray(requiredProductionAssets)||
    !requiredProductionAssets.length||!Array.isArray(requiredDependencies)||
    !Array.isArray(availabilityOverrides))throw new Error('Required asset/dependency arrays missing');
 const horizon=knownHour(horizonHour,'Horizon');
 if(horizon<=0)throw new Error('Horizon must exceed zero');
 const states=new Map();
 for(const row of assetStates){
  if(!row||row.scenario_key!==scenarioKey||typeof row.asset_id!=='string'||!row.asset_id)
   throw new Error('Foreign or invalid asset state');
  if(states.has(row.asset_id))throw new Error('Duplicate asset state identity');
  states.set(row.asset_id,row);
 }
 for(const id of requiredProductionAssets)if(!states.has(id))throw new Error('Missing required production asset '+id);
 const overrides=new Map();
 for(const row of availabilityOverrides){
  if(!row||!states.has(row.assetId)||overrides.has(row.assetId))throw new Error('Invalid/duplicate availability override');
  if(!['verified-exercise','operator-assumption'].includes(row.basis)||!String(row.reason??'').trim())
   throw new Error('Every intervention requires provenance basis and reason');
  overrides.set(row.assetId,{hour:knownHour(row.availableAtHour,'Override availability'),basis:row.basis,reason:row.reason});
 }
 const providers=new Map();
 for(const edge of requiredDependencies){
  if(!edge||!states.has(edge.consumer)||!states.has(edge.provider)||edge.consumer===edge.provider)
   throw new Error('Invalid required operational dependency');
  if(!providers.has(edge.consumer))providers.set(edge.consumer,[]);
  providers.get(edge.consumer).push(edge.provider);
 }
 const active=new Set(),computed=new Map(),missing=new Set();
 function ready(id){
  if(computed.has(id))return computed.get(id);
  if(active.has(id))throw new Error('Cycle in required operational dependencies');
  active.add(id);
  const row=states.get(id);
  const override=overrides.get(id);
  const nativeState=String(row.state??'').toUpperCase();
  let value=override?override.hour:availableStatuses.has(nativeState)?0:asHour(row.back_h,'Asset return time');
  if(value===null)missing.add('Recovery time for '+id);
  for(const p of providers.get(id)??[]){
   const dependency=ready(p);
   if(dependency===null){value=null;missing.add('Required dependency '+p+' for '+id)}
   else if(value!==null)value=Math.max(value,dependency);
  }
  active.delete(id);
  computed.set(id,value);
  return value;
 }
 const machineHours=requiredProductionAssets.map(ready);
 const technicalReadyHour=machineHours.every(x=>x!==null)?Math.max(...machineHours):null;
 const qa=asHour(qaReleasedAtHour,'QA release');
 if(qa===null)missing.add('QA release time');
 const scheduledWindows=productionWindows.map((w,i)=>{
  if(!w||typeof w!=='object')throw new Error('Invalid production window '+i);
  const startHour=knownHour(w.startHour,'Production start'),endHour=knownHour(w.endHour,'Production end'),
   unitsPerHour=knownHour(w.unitsPerHour,'Bottleneck rate');
  if(endHour<=startHour||endHour>horizon)throw new Error('Production window outside horizon');
  return {startHour,endHour,unitsPerHour};
 }).sort((a,b)=>a.startHour-b.startHour);
 nonOverlap(scheduledWindows);
 const windows=scheduledWindows.filter(w=>w.unitsPerHour>0);
 if(!windows.length)missing.add('Qualified production windows');
 const gate=asHour(shippingRestoredAtHour,'Shipping restoration');
 if(gate===null)missing.add('Shipping gate restoration time');
 let restartHour=null;
 if(technicalReadyHour!==null&&qa!==null&&windows.length){
  const candidate=Math.max(technicalReadyHour,qa);
  const next=windows.find(w=>w.endHour>candidate);
  if(next)restartHour=Math.max(candidate,next.startHour);
  else missing.add('No scheduled production capacity after technical and QA clearance');
 }
 let baseline=null,intervention=null,incrementalNewlyLateOrders=null;
 if(restartHour!==null&&gate!==null&&orders.length&&windows.length){
  const cases=[
   {id:'undisrupted',productionUnavailable:[],shippingUnavailable:[]},
   {id:'configured-recovery',
    productionUnavailable:restartHour>0?[{startHour:0,endHour:restartHour}]:[],
    shippingUnavailable:gate>0?[{startHour:0,endHour:gate}]:[]}
  ];
  const result=simulateOrderQueue({orders,productionWindows:windows,horizonHour:horizon,finishedGoodsUnits,cases}).results;
  [baseline,intervention]=result;
  const byId=new Map(baseline.outputs.map(row=>[row.orderId,row]));
  incrementalNewlyLateOrders=intervention.outputs.filter(row=>{
   const prior=byId.get(row.orderId);
   return prior?.late===false&&(row.late===true||(row.shipHour===null&&row.dueHour<=horizon));
  }).length;
 }else if(!orders.length)missing.add('Order quantities and due dates');
 let modeledLaborCostUsd=null,scheduledIdleHours=null;
 if(restartHour!==null&&windows.length){
  scheduledIdleHours=windows.reduce((sum,w)=>sum+Math.max(0,Math.min(w.endHour,restartHour)-w.startHour),0);
  if(labor!=null){
   const idle=knownHour(labor.idleUsdPerScheduledHour,'Idle labor rate');
   const active=knownHour(labor.restorationCrewHours,'Restoration crew hours');
   const rate=knownHour(labor.restorationCrewUsdPerHour,'Restoration labor rate');
   // P1: restoration crew hours are charged only when the bottleneck was actually
   // unavailable. A zero outage (ready and QA-released at hour 0) has nothing to restore.
   modeledLaborCostUsd=scheduledIdleHours*idle+(Math.max(technicalReadyHour,qa)>0?active*rate:0);
  }
 }
 return {
  sourceScenarioKey:scenarioKey,mode:'assumption-based-operational-recovery',
  technicalReadyHour,qaReleasedAtHour:qa,restartHour,shippingRestoredAtHour:gate,
  assetReadyHours:Object.fromEntries(computed),
  limitingProductionAssets:technicalReadyHour===null?[]:requiredProductionAssets.filter(id=>computed.get(id)===technicalReadyHour),
  scheduledIdleHours,modeledLaborCostUsd,baseline,intervention,
  incrementalNewlyLateOrders,
  assumedOverrides:[...overrides].map(([assetId,v])=>({assetId,...v})),
  missing:[...missing].sort(),
  avoidedCyberLossUsd:null,customerProductionForecast:false,
  limitations:'Required dependencies, production windows, QA, shipment rules, and effective interventions must be confirmed by site engineering. FIFO single-bottleneck model omits routing, batch changes, quality holds and customer penalties.'
 };
}

/** Rewind an elapsed return through actual staffed windows, not calendar time.
 * Fictional calendar: incident day zero starts the workweek; shifts contiguous.
 * @returns {number} */
export function rewindStaffedHours(returnHour,days,shifts,hours=8,startWeekday=0){
 if(!Number.isFinite(returnHour)||returnHour<0||!Number.isInteger(days)||days<1||days>7||!Number.isInteger(shifts)||shifts<1||shifts>3||!Number.isFinite(hours)||hours<0||!Number.isInteger(startWeekday)||startWeekday<0||startWeekday>6)throw new Error('Invalid staffed calendar rewind');
 if(hours===0)return returnHour;
 let left=hours;
 // No need to search more than the elapsed incident interval.
 for(let day=Math.floor(returnHour/24);day>=0;day--){
  if((day+startWeekday)%7>=days)continue;
  const start=day*24,end=Math.min(start+8*shifts,returnHour);
  if(end<=start)continue;
  if(left<=end-start)return end-left;
  left-=end-start;
 }
 return 0;
}
