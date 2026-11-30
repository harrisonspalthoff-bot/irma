import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {configuredRun} from '../src/v5/configuredRun.js';
import {modelPlantImpact} from '../src/v5/plantImpactModel.js';
import {TEMPLATE_PROPAGATION_LEVELS} from '../src/v5/propagationLevels.js';
import {RESTORE_HOURS_BY_BAND} from '../src/v5/restorationClasses.js';
import {trueCost} from '../src/v5/trueCost.js';
import {EXAMPLE_PLANTS as plantProfiles,plantInputGroups,EXAMPLE_PLANT_INPUTS as initialPlantInputs} from '../src/v5/plantProfiles.js';
import {referenceProfile,POSTURE_IDS,PATHS} from '../src/v5/posture.js';
import {boardProjection} from '../src/v5/boardMetrics.js';

const ref=JSON.parse(fs.readFileSync(new URL('../src/v5/v5_compact_reference.json',import.meta.url),'utf8'));
const LEVEL={IT_ONLY:2,IT_ONLY_DISCONNECT:3,IT_TO_OT:5,OT_SEVERE:6,WORST_CASE:7};
const BANDS=['DAY','WEEK','MONTH','QUARTER'];
const ORDER=['early','during','outage','later'];
const run=(o={})=>configuredRun({assets:ref.assets,dependencies:ref.dependencies,levels:ref.levels,pathId:o.path??'IT_ONLY',level:o.level??LEVEL[o.path??'IT_ONLY'],
 band:o.band??'MONTH',timing:o.timing??'outage',effectiveResponse:o.effective??true,plant:{...plantProfiles[o.preset??'medium'].inputs,...(o.plant??{})},fallbacks:o.fallbacks??{},scenarioKey:'test'});
const outputs=r=>JSON.stringify([r.downtimeHours,r.restartHour,r.incrementalCashUsd,r.absorbedIdleLaborUsd,r.ordersBehindPeak,r.productionOrdersBehindPeak,r.queueClearedWorkingDays,r.penaltyExposureUsd,r.lostContributionUsd,r.contributionAtRiskUsd,r.shipmentValueDelayedUsd,r.state]);

test('template propagation levels copy matches the reference JSON levels',()=>{
 assert.deepEqual(JSON.parse(JSON.stringify(TEMPLATE_PROPAGATION_LEVELS)),ref.levels.map(l=>({level:l.level,label:l.label,declared_down:l.declared_down,contained:l.contained,...(l.damaged?{damaged:l.damaged}:{})})));
 const r=configuredRun({assets:ref.assets,dependencies:ref.dependencies,levels:[],pathId:'IT_TO_OT',level:5,band:'MONTH',plant:plantProfiles.medium.inputs});
 assert.equal(outputs(r),outputs(run({path:'IT_TO_OT'})));
});

test('IT-only, IT-to-OT and OT-only differ on downtime or orders for the medium preset at every band',()=>{
 for(const band of BANDS){
  const [a,b,c]=['IT_ONLY','IT_TO_OT','OT_SEVERE'].map(path=>run({path,band}));
  const key=r=>r.downtimeHours+'|'+r.ordersBehindPeak;
  assert.notEqual(key(a),key(b),band+' IT-only vs IT-to-OT');
  assert.notEqual(key(b),key(c),band+' IT-to-OT vs OT-only');
  assert.notEqual(key(a),key(c),band+' IT-only vs OT-only');
 }
 const m=['IT_ONLY','IT_TO_OT','OT_SEVERE','WORST_CASE'].map(path=>run({path}).downtimeHours);
 for(let i=1;i<m.length;i++)assert.ok(m[i]>m[i-1],'downtime rises with path severity at MONTH: '+m);
});

test('earlier detection never increases impact, and the four timings differ somewhere',()=>{
 for(const preset of Object.keys(plantProfiles))for(const path of PATHS)for(const band of BANDS){
  const r=run({preset,path,band});
  assert.deepEqual(r.comparison.map(c=>c.timing),ORDER);
  for(const metric of ['downtimeHours','ordersBehindPeak','productionOrdersBehindPeak','absorbedIdleLaborUsd','lateOrderDays']){
   const v=r.comparison.map(c=>c[metric]);
   for(let i=1;i<v.length;i++)assert.ok(v[i]>=v[i-1]-1e-6,`${preset} ${path} ${band} ${metric} ${v}`);
  }
  const keys=new Set(r.comparison.map(c=>c.downtimeHours+'|'+c.ordersBehindPeak));
  assert.ok(keys.size>=2,`${preset} ${path} ${band} all timings identical`);
 }
 const m=run({path:'IT_TO_OT'}).comparison.map(c=>c.downtimeHours);
 assert.ok(m[0]<m[1]&&m[1]<m[2]&&m[2]<m[3],'IT-to-OT medium MONTH strictly ordered: '+m);
});

test('later detection beyond 1 to 3 months and recognition-only are labeled no modeled difference',()=>{
 const q=run({band:'QUARTER'}).comparison;
 assert.equal(q[3].noModeledDifference,true);assert.match(q[3].note,/no modeled difference/);
 assert.equal(q[3].downtimeHours,q[2].downtimeHours);
 const r=run({path:'IT_TO_OT',effective:false}).comparison;
 assert.equal(r[0].downtimeHours,r[2].downtimeHours);assert.equal(r[0].noModeledDifference,true);
 assert.ok(r[3].downtimeHours>r[2].downtimeHours);
});

test('every timing carries a visible basis and rationale, and every assumption names its basis',()=>{
 const r=run();
 for(const a of r.assumptions){assert.ok(['input','source','assumption'].includes(a.basis),a.id);assert.ok(a.rationale.length>40,a.id);assert.doesNotMatch(a.rationale,/\u2014/);}
 for(const t of ORDER)assert.ok(r.assumptions.some(a=>a.id==='timing-'+t));
 assert.ok(r.assumptions.some(a=>a.id==='timing-later'&&/association/.test(a.rationale)&&a.source));
});

test('cost is monotonic non-decreasing in every rate',()=>{
 const sweep={idle:[0,50,100,180.76,225.95,226,250,500,1000,2500],recoveryDayCost:[300,600,1500,3000],margin:[0,10,25,50,100,250],penaltyPerOrderDay:[0,25,50,100,500],
  orderValue:[0,100,1000,5000],technical:[0,1000,5000],scrap:[0,1000,5000],freight:[0,1000,5000]};
 // recoveryDayCost=0 means 'use the overtime benchmark'; a positive day rate overrides it, so it is swept over positive values.
 const money=r=>[r.incrementalCashUsd??0,r.absorbedIdleLaborUsd??0,r.lostContributionUsd??0,r.contributionAtRiskUsd??0,r.penaltyExposureUsd??0,r.shipmentValueDelayedUsd??0];
 for(const plant of [{},{orders:50},{orders:30}])for(const path of ['IT_ONLY','IT_TO_OT','WORST_CASE'])for(const [key,values] of Object.entries(sweep)){
  let prev=null;
  for(const v of values){const m=money(run({path,plant:{...plant,[key]:v}}));if(prev)m.forEach((x,i)=>assert.ok(x>=prev[i]-0.005,`${path} ${JSON.stringify(plant)} ${key}=${v} item ${i}: ${x} < ${prev[i]}`));prev=m;}
 }
 const a=run({plant:{idle:225.95}}),b=run({plant:{idle:250}});
 assert.ok(b.incrementalCashUsd>a.incrementalCashUsd,'D3: non-preset rate still prices catch-up');
 assert.equal(b.incrementalCashPartial,false);
});

test('idle labor uses the same hours as the downtime card on every route',()=>{
 for(const routeFamily of ['single','mill3','mill5','turn'])for(const path of PATHS)for(const band of BANDS){
  const r=run({path,band,plant:{routeFamily}});
  assert.ok(Math.abs(r.absorbedIdleLaborUsd-Math.round(r.downtimeHours*plantProfiles.medium.inputs.idle*100)/100)<0.011,`${routeFamily} ${path} ${band}`);
  if(r.state==='impact')assert.ok(r.downtimeHours>0);
 }
 const skip=run({plant:{idle:-1}});
 assert.equal(skip.absorbedIdleLaborUsd,null);assert.equal(skip.incrementalCashPartial,true);assert.deepEqual(skip.unpricedItems,['Incremental qualified catch-up']);
});

test('prepared posture gives an explicit, explained summary, never null',()=>{
 const answers=Object.fromEntries(POSTURE_IDS.map(k=>[k,true]));
 const profile=referenceProfile(ref,answers);
 let checked=0;
 for(const path of PATHS){
  const board=boardProjection(profile,path,null,ref.levels);
  if(board.blocked||!board.outcome.floor_run_key)continue;
  const r=configuredRun({assets:ref.assets,dependencies:ref.dependencies,levels:ref.levels,pathId:path,level:board.outcome.blast_radius_level,band:board.outcome.band_id,
   plant:plantProfiles.medium.inputs,fallbacks:{paper:true,resident:true},scenarioKey:board.floorRunKey});
  assert.ok(r&&r.available,path);
  assert.ok(['impact','shipping-only','none'].includes(r.state));
  if(r.state!=='impact')assert.ok(r.stateReason&&r.stateReason.length>40,path);
  checked++;
 }
 assert.ok(checked>=1);
});

test('no-impact and shipping-only states say why instead of showing zero',()=>{
 const early=run({timing:'early'});
 assert.equal(early.state,'none');assert.match(early.stateReason,/Laptops/);assert.equal(early.downtimeHours,0);
 const day=run({band:'DAY'});
 assert.equal(day.state,'shipping-only');assert.match(day.stateReason,/ERP/);assert.ok(day.ordersBehindPeak>0);
});

test('margin drives lost contribution when the queue cannot clear; penalty is opt-in and separate',()=>{
 const ok=run();assert.equal(ok.lostContributionUsd,0);assert.equal(ok.penaltyExposureUsd,null);
 const over=run({plant:{orders:50}});
 assert.equal(over.queueCannotClear,true);assert.ok(over.lostContributionUsd>0);
 assert.equal(run({plant:{orders:50,margin:0}}).lostContributionUsd,null);
 const pen=run({plant:{penaltyPerOrderDay:50}});
 assert.ok(pen.penaltyExposureUsd>0);assert.equal(pen.incrementalCashUsd,ok.incrementalCashUsd);
});

test('every Configure Plant and advanced input changes at least one output',()=>{
 const changed={orders:10,size:5,calendar:'6:2',capacity:500,spare:30,margin:100,idle:500,penaltyPerOrderDay:50,
  alternateShare:25,recoveryDayCost:600,releasedWorkDays:5,initialBacklogDays:3,inventoryDays:3,shippingHoldDays:30,orderValue:5000,
  technical:5000,scrap:5000,freight:5000,responseQuoteUsd:50000,legalQuoteUsd:50000,routeFamily:'mill5',paper:1,resident:1,independentQa:1,manualShipping:1,sharedItPlants:3};
 // Fallbacks only matter when the gate they bypass is the binding one, so each is tested where it binds:
 // at level 5 MES, DNC and QMS are all down, so resident programs need paper travelers and independent QA too.
 const scenario={routeFamily:{path:'OT_SEVERE'},shippingHoldDays:{band:'DAY'},inventoryDays:{path:'IT_TO_OT',band:'DAY'},
  resident:{path:'IT_TO_OT',fallbacks:{paper:true,independentQa:true}},independentQa:{path:'IT_TO_OT',fallbacks:{paper:true,resident:true}}};
 const fallbackKeys=['paper','resident','independentQa','manualShipping'];
 const keys=Object.values(plantInputGroups).flat();
 assert.ok(plantInputGroups.plant.length<=8);
 assert.deepEqual([...keys].sort(),Object.keys(initialPlantInputs).sort());
 for(const key of keys){
  const s=scenario[key]??{};const isFb=fallbackKeys.includes(key);
  const base=run({...s,fallbacks:{...(s.fallbacks??{})}});
  const alt=run({...s,plant:isFb?{}:{[key]:changed[key]},fallbacks:{...(s.fallbacks??{}),...(isFb?{[key]:true}:{})}});
  // Quotes and shared-IT plants change the true cost, not the plant run.
  const tc=key==='responseQuoteUsd'||key==='legalQuoteUsd'||key==='sharedItPlants';
  if(tc)assert.notEqual(trueCost(alt,{...initialPlantInputs,[key]:changed[key]}).trueCostUsd,trueCost(base,initialPlantInputs).trueCostUsd,'input '+key+' changes nothing');
  else assert.notEqual(outputs(alt),outputs(base),'input '+key+' changes nothing');
 }
});

test('hand checks from 01_model.md section 4 (IT-to-OT detected during disruption, level 4, 30-day restoration)',()=>{
 // Level 4 stops sign-in-dependent MES and QMS from hour 0 to 720, the same outage the audit hand-checked.
 const a=run({path:'IT_TO_OT',timing:'during'}).selected;
 assert.equal(a.scopeLevel,4);assert.equal(a.downtimeHours,354);assert.equal(a.productionOrdersBehindPeak,550);assert.equal(a.queueClearedWorkingDays,50);
 assert.equal(a.absorbedIdleLaborUsd,79986.3);
 // Catch-up (acceptance A9, workload pricing): 5,500 recovered units x 60 / (50 + 60) catch-up share
 // = 3,000 units = 160 h at 18.75 units/h, x overtime $251.16/h = $40,185.60. Overtime per crew-hour
 // (owner decision B): 1.5 x wage share (225.95 x 32.50/48.62) x (1 + legally required 3.53/32.50).
 // Was $48,235.20 at the earlier rate (full benefit loading plus a 50% premium on wages).
 assert.equal(a.recoveredUnits,5500);assert.equal(a.catchupShareOfRecovery,0.545);assert.equal(a.catchupHours,160);
 assert.equal(a.incrementalCashUsd,40185.6);
 const b=run({preset:'small',path:'IT_TO_OT',timing:'during'}).selected;
 assert.equal(b.downtimeHours,178);assert.equal(b.productionOrdersBehindPeak,110);assert.equal(b.queueClearedWorkingDays,16);assert.equal(b.absorbedIdleLaborUsd,13535.12);
 // 1,100 units x 20 / (50 + 20) = 314.29 units = 25.14 h x $84.52 overtime (was $2,550.74 at $101.45)
 assert.equal(b.incrementalCashUsd,2125.07);
 // IT-only now keeps running on two working days of released MES work: 354 - 2 x 16 = 322 h.
 assert.equal(run().downtimeHours,322);
 assert.equal(RESTORE_HOURS_BY_BAND.MONTH,720);
});

test('derived scope agrees with the native reference rows on which services are down',()=>{
 for(const level of [2,3,4,5,6,7]){
  const native=ref.assetStatesByScenario[`v5|${level}|0|720`];if(!native)continue;
  const impact=modelPlantImpact({assets:ref.assets,dependencies:ref.dependencies,scope:ref.levels.find(l=>l.level===level),restoreHours:720,days:5,shifts:2});
  const services=new Set(['WS','IDP','EMAIL','ERP','CUI','CAM','FW','MES','DNC','QMS','PLC_R']);
  for(const row of native)if(services.has(row[0])){
   const mine=impact.states.find(s=>s.asset_id===row[0]);
   assert.equal(mine.state!=='OK',row[2]===true,`level ${level} ${row[0]}`);
  }
 }
});

test('configuredRun is pure and never mutates template inputs',()=>{
 const before=JSON.stringify([ref.assets,ref.dependencies,ref.levels,plantProfiles.medium.inputs]);
 run({path:'WORST_CASE'});run({path:'IT_TO_OT',timing:'later'});
 assert.equal(JSON.stringify([ref.assets,ref.dependencies,ref.levels,plantProfiles.medium.inputs]),before);
 assert.equal(run({band:'BEYOND'}).available,false);
});

test('property fix repros: no-impact timing charges nothing; back-to-normal never falls with a longer band',()=>{
 // P3 repro (docs/VALIDATION.md)
 const p3=run({path:'IT_ONLY_DISCONNECT',band:'DAY',timing:'early',plant:{freight:2000}});
 assert.equal(p3.state,'none');assert.equal(p3.incrementalCashUsd,0);assert.equal(p3.absorbedIdleLaborUsd,0);
 assert.equal(run({timing:'early',plant:{technical:5000}}).incrementalCashUsd,0);
 assert.equal(run({plant:{technical:5000}}).incrementalCashUsd,run().incrementalCashUsd+5000,'entered costs still apply when there is an impact');
 // P4 repro: the after-restart figure falls, the headline measure does not
 const plant={orders:80,size:20,capacity:2000,calendar:'2:3',spare:0,alternateShare:25,initialBacklogDays:1};
 const day=run({band:'DAY',plant}),week=run({band:'WEEK',plant});
 assert.ok(week.backToNormalWorkingDays>=day.backToNormalWorkingDays,`${day.backToNormalWorkingDays} -> ${week.backToNormalWorkingDays}`);
 assert.ok(week.backToNormalElapsedDays>=day.backToNormalElapsedDays);
 // Medium default: 45 working days after restart (46 before catch-up could run during partial
 // output, acceptance A9); back to normal counts the outage too.
 const m=run();
 assert.equal(m.queueClearedWorkingDays,45);
 assert.ok(m.backToNormalWorkingDays>m.queueClearedWorkingDays);
 assert.equal(m.backToNormalWorkingDays,m.selected.backToNormalWorkingDays);
 assert.equal(run({timing:'early'}).backToNormalWorkingDays,0);
});
