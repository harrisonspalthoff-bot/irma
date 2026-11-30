/**
 * Mechanistic plant impact for one incident scope on the 21-asset template.
 *
 * Scope (which assets are down) comes from a template blast-radius level.
 * Each affected asset gets a restoration hour from its asset class
 * (restorationClasses.js); service dependency edges then delay anything that
 * needs a restored provider. Production gates (job release, program load,
 * motion control, inspection record, ship release) come from the template's
 * PRODUCTION_GATE edges. Plant output at any hour is the share of route
 * machines whose gates are open, provided wash and inspection are open.
 *
 * Pure function: never mutates its inputs or any source row.
 */
import {ROUTES} from './routeCapacity.js';
import {RESTORATION_CLASSES,MODEL_ASSUMPTIONS,classForAsset} from './restorationClasses.js';

const HOUR_EPS=1e-9;
const finite=v=>typeof v==='number'&&Number.isFinite(v);
const nonneg=v=>finite(v)&&v>=0;
const round2=n=>Math.round((n+Number.EPSILON)*100)/100;
const REQUIRED_GATES=['NEW_JOB_RELEASE','PROGRAM_LOAD','INSPECTION_RECORD','SHIP_RELEASE'];

function merge(intervals){
 const sorted=intervals.filter(([a,b])=>b>a+HOUR_EPS).map(([a,b])=>[a,b]).sort((x,y)=>x[0]-y[0]);
 const out=[];
 for(const iv of sorted){const last=out.at(-1);if(last&&iv[0]<=last[1]+HOUR_EPS)last[1]=Math.max(last[1],iv[1]);else out.push(iv);}
 return out;
}
const closedAt=(intervals,t)=>intervals.some(([a,b])=>t>=a-HOUR_EPS&&t<b-HOUR_EPS);
const withLag=(intervals,lag)=>merge(intervals.map(([a,b])=>[a,b+lag]));

/**
 * @param {object} input
 * @param {Array<{id:string,kind:string,zone?:string,short?:string,label?:string}>} input.assets
 * @param {Array<{consumer:string,provider:string,relation:string,edge_kind:string}>} input.dependencies
 * @param {{level:number,declared_down:string[],contained?:string[],damaged?:string[],label?:string}} input.scope
 * @param {number} input.restoreHours Business IT restoration hour R.
 * @param {{paper?:boolean,resident?:boolean,independentQa?:boolean,manualShipping?:boolean}} [input.fallbacks]
 * @param {string} [input.routeFamily] 'single' (whole plant) or a ROUTES key.
 * @param {number} input.days Working days per week (1-7).
 * @param {number} input.shifts Shifts per working day (1-3), 8 h each.
 * @param {number} [input.alternateShare] Percent of lost in-house output covered by qualified alternate capacity.
 * @param {number} [input.releasedWorkDays] Working days of work already released in MES.
 * @param {number} [input.startWeekday]
 * @param {number} [input.horizonDays]
 */
export function modelPlantImpact({assets,dependencies,scope,restoreHours,fallbacks={},routeFamily='single',days,shifts,
 alternateShare=0,releasedWorkDays=MODEL_ASSUMPTIONS.releasedWork.value,startWeekday=0,horizonDays=366}){
 const missing=[];
 if(!Array.isArray(assets)||!assets.length)missing.push('Template assets');
 if(!Array.isArray(dependencies)||!dependencies.length)missing.push('Template dependency edges');
 if(!scope||!Array.isArray(scope.declared_down))missing.push('Incident scope level');
 if(!nonneg(restoreHours))missing.push('Restoration duration');
 if(!Number.isInteger(days)||days<1||days>7||!Number.isInteger(shifts)||shifts<1||shifts>3)missing.push('Shift calendar');
 if(!nonneg(alternateShare)||alternateShare>100||!nonneg(releasedWorkDays)||releasedWorkDays>60)missing.push('Valid alternate share and released work');
 const gates=new Set((dependencies??[]).filter(e=>e?.edge_kind==='PRODUCTION_GATE').map(e=>e.consumer));
 for(const g of REQUIRED_GATES)if(!gates.has(g))missing.push('Production gate edges for '+g);
 const routeMachines=routeFamily==='single'?[...new Set(Object.values(ROUTES).flat())]:ROUTES[routeFamily];
 if(!routeMachines)missing.push('Known production route');
 const byId=new Map((assets??[]).map(a=>[a.id,a]));
 if(routeMachines&&routeMachines.some(id=>!byId.has(id)))missing.push('Route machines in asset list');
 if(missing.length)return {available:false,missing};

 const R=restoreHours,shiftHours=8*shifts;
 const declared=new Set(scope.declared_down),contained=new Set(scope.contained??[]),damaged=new Set(scope.damaged??[]);
 const dmg=RESTORATION_CLASSES.damaged_equipment,lag=MODEL_ASSUMPTIONS.restartLag.value;
 // 1. Own restoration hour per asset by class.
 const own=new Map(),assetClass=new Map();
 for(const a of assets){
  const cls=classForAsset(a,damaged.has(a.id));assetClass.set(a.id,cls);
  let h=0;
  if(damaged.has(a.id))h=Math.max(R,dmg.leadHours);
  else if(declared.has(a.id)||contained.has(a.id))h=R+(RESTORATION_CLASSES[cls]?.extraHours??0);
  own.set(a.id,h);
 }
 // 2. Service dependencies: nothing returns before what it needs.
 const service=(dependencies).filter(e=>e.edge_kind==='SERVICE_DEPENDENCY');
 const ready=new Map(),active=new Set();
 const readyHour=id=>{
  if(ready.has(id))return ready.get(id);
  if(active.has(id))throw new Error('Cycle in service dependencies at '+id);
  active.add(id);
  let h=own.get(id)??0;
  for(const e of service)if(e.consumer===id)h=Math.max(h,readyHour(e.provider));
  active.delete(id);ready.set(id,h);return h;
 };
 for(const a of assets)readyHour(a.id);
 const gateReady=(gate,relations=null)=>{
  const hs=dependencies.filter(e=>e.edge_kind==='PRODUCTION_GATE'&&e.consumer===gate&&(!relations||relations.includes(e.relation))).map(e=>readyHour(e.provider));
  return hs.length?Math.max(...hs):0;
 };
 // 3. Calendar helpers.
 const operating=d=>(d+startWeekday)%7<days;
 const windows=[];for(let d=0;d<horizonDays;d++)if(operating(d))windows.push([d*24,d*24+shiftHours]);
 let bufferEnd=0;{let left=releasedWorkDays*shiftHours;for(const [s,e] of windows){if(left<=HOUR_EPS)break;const take=Math.min(left,e-s);bufferEnd=s+take;left-=take;}}
 // 4. Gate closures.
 const jobCore=gateReady('NEW_JOB_RELEASE',['GATE_REQUIRES']);
 const jobFeed=gateReady('NEW_JOB_RELEASE',['GATE_REQUIRES_IF_NOT_IN_MES']);
 const jobClosed=fallbacks.paper?[]:merge([[0,jobCore],[bufferEnd,jobFeed]]);
 const programClosed=fallbacks.resident?[]:merge([[0,gateReady('PROGRAM_LOAD')]]);
 const motionProviders=dependencies.filter(e=>e.edge_kind==='PRODUCTION_GATE'&&e.consumer==='MOTION_CONTROL').map(e=>e.provider);
 const motionZones=new Set(motionProviders.map(id=>byId.get(id)?.zone).filter(Boolean));
 const motionClosed=merge([[0,gateReady('MOTION_CONTROL')]]);
 const machineClosed=new Map(),machineReason=new Map();
 for(const id of routeMachines){
  const reasons=[];const parts=[];
  if(jobClosed.length){parts.push(...jobClosed);reasons.push(jobCore>0?'no job release (MES traveler)':'no new job release (ERP order feed) after released work runs out');}
  if(programClosed[0]){parts.push(...programClosed);reasons.push('no CNC program delivery (DNC)');}
  if(motionZones.has(byId.get(id)?.zone)&&motionClosed[0]){parts.push(...motionClosed);reasons.push('no robot cell controller');}
  const ownH=own.get(id)??0;
  if(ownH>0){parts.push([0,ownH]);reasons.push(damaged.has(id)?'physical damage awaiting repair':'declared outage');}
  let iv=withLag(merge(parts),parts.length?lag:0);
  if(damaged.has(id)&&iv.length){iv=merge([...iv.slice(0,-1),[iv.at(-1)[0],iv.at(-1)[1]+dmg.requalHours]]);reasons.push('first-article requalification');}
  machineClosed.set(id,iv);machineReason.set(id,reasons);
 }
 const qaParts=[];if(!fallbacks.independentQa)qaParts.push([0,gateReady('INSPECTION_RECORD')]);if(byId.has('CMM1'))qaParts.push([0,readyHour('CMM1')]);
 const qaClosed=withLag(merge(qaParts),lag);
 const finClosed=byId.has('WASH1')?withLag(merge([[0,readyHour('WASH1')]]),lag):[];
 const shipGate=fallbacks.manualShipping?0:gateReady('SHIP_RELEASE');
 const shippingReadyHour=Math.max(shipGate,byId.has('SHIP')?readyHour('SHIP'):0);
 // 5. Integrate plant output over each working shift.
 const lastEnd=Math.max(0,...[...machineClosed.values(),qaClosed,finClosed].flat().map(([,b])=>b));
 const boundaries=[...new Set([...machineClosed.values(),qaClosed,finClosed].flat().flat())];
 const n=routeMachines.length,alt=alternateShare/100;
 let firstOutputHour=null,zeroOutputHours=0,lostInHouseHours=0;
 const limitingHours={machining:0,finishing:0,quality:0};
 const dayPlan=[];
 let normalOutputHour=null;
 for(const [s,e] of windows)if(e>lastEnd+HOUR_EPS){normalOutputHour=Math.max(s,lastEnd);break;}
 for(let d=0;d<horizonDays;d++){
  const open=operating(d);const s=d*24,e=s+shiftHours;
  let outputHours=0,inHouseHours=0;
  if(open){
   const cuts=[...new Set([s,e,...boundaries.filter(t=>t>s&&t<e)])].sort((a,b)=>a-b);
   for(let j=1;j<cuts.length;j++){
    const a=cuts[j-1],b=cuts[j],h=b-a;
    const qaOpen=!closedAt(qaClosed,a),finOpen=!closedAt(finClosed,a);
    const machining=routeMachines.filter(id=>!closedAt(machineClosed.get(id),a)).length/n;
    const inHouse=qaOpen&&finOpen?machining:0;
    const output=inHouse+(1-inHouse)*alt;
    outputHours+=output*h;inHouseHours+=inHouse*h;lostInHouseHours+=(1-inHouse)*h;
    if(inHouse<=HOUR_EPS)zeroOutputHours+=h;
    if(inHouse>HOUR_EPS&&firstOutputHour===null)firstOutputHour=a;
    if(inHouse<1-HOUR_EPS)limitingHours[!qaOpen?'quality':!finOpen?'finishing':'machining']+=h;
   }
  }
  // Catch-up (extra qualified) capacity is worked on the machines that can run that day,
  // during partial output as well as after full output returns, so the backlog is never
  // worked down by unpriced capacity only because restoration is staged (acceptance A9).
  const extraCatchupShare=open?Math.min(1,Math.max(0,Math.round(inHouseHours/shiftHours*1e6)/1e6)):0;
  dayPlan.push({dayIndex:d,operatingDay:open,orderIntakeDay:open,
   availableCapacityShare:open?Math.min(1,Math.max(0,Math.round(outputHours/shiftHours*1e6)/1e6)):0,
   extraEligible:open&&extraCatchupShare>0,extraCatchupShare,
   basis:'Template scope level '+scope.level+'; class restoration times and production gates; equal machine capacity (assumption)'});
 }
 // 6. Explainable per-asset states on the same template ids.
 const states=assets.map(a=>{
  const id=a.id,r=readyHour(id),mc=machineClosed.get(id);
  let state='OK',back=null,why='No modeled effect.';
  if(damaged.has(id)){state='DAMAGED';back=mc?.at(-1)?.[1]??r;why='Physical damage; repair needs a spare part, then requalification.';}
  else if(declared.has(id)){state='DIRECT';back=r;why='Outage declared in this incident scope; restored as '+RESTORATION_CLASSES[assetClass.get(id)]?.label+'.';}
  else if(contained.has(id)){state='CONTAINED';back=r;why='Disconnected by a containment decision, reconnected when business IT is clean.';}
  else if(r>0){state='DEPENDENT';back=r;why='Unavailable until a service it requires returns.';}
  else if(mc?.length){state=motionZones.has(a.zone)&&motionClosed[0]?'STOPPED':'BLOCKED';back=mc.at(-1)[1];why='Machine is healthy but has '+machineReason.get(id).join(' and ')+'.';}
  else if(id==='CMM1'&&qaClosed.length){state='BLOCKED';back=qaClosed.at(-1)[1];why='Cannot write inspection records (QMS).';}
  else if(id==='SHIP'&&shippingReadyHour>0){state='BLOCKED';back=shippingReadyHour;why='Cannot print packing lists, certificates or labels without ERP.';}
  return {asset_id:id,state,affected:state!=='OK',down_h:null,back_h:back,why,assetClass:assetClass.get(id)};
 });
 return {available:true,missing:[],level:scope.level,scopeLabel:scope.label??null,restoreHours:R,
  assetReadyHours:Object.fromEntries(ready),assetClass:Object.fromEntries(assetClass),
  gateReadyHours:{jobReleaseMes:jobCore,jobReleaseOrderFeed:jobFeed,programLoad:gateReady('PROGRAM_LOAD'),motionControl:gateReady('MOTION_CONTROL'),inspectionRecord:gateReady('INSPECTION_RECORD'),shipRelease:gateReady('SHIP_RELEASE')},
  releasedWorkEndsHour:bufferEnd,routeMachines:[...routeMachines],machineClosed:Object.fromEntries(machineClosed),qaClosed,finishingClosed:finClosed,
  shippingReadyHour,firstOutputHour,normalOutputHour,zeroOutputHours:round2(zeroOutputHours),
  lostInHouseHours:round2(lostInHouseHours),limitingHours:Object.fromEntries(Object.entries(limitingHours).map(([k,v])=>[k,round2(v)])),
  dayPlan,states,shiftHours};
}
