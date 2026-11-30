import test from 'node:test';
import assert from 'node:assert/strict';
import {operationalRecovery} from '../src/v5/operationalRecovery.js';

const key='v5|case';
const plant=()=>({
 scenarioKey:key,
 assetStates:[
  {scenario_key:key,asset_id:'ERP',state:'DIRECT',back_h:10},
  {scenario_key:key,asset_id:'MILL',state:'CONSTRAINED',back_h:12},
  {scenario_key:key,asset_id:'QMS',state:'AVAILABLE',back_h:null}
 ],
 requiredProductionAssets:['MILL'],
 requiredDependencies:[{consumer:'MILL',provider:'ERP'}],
 qaReleasedAtHour:14,
 shippingRestoredAtHour:12,
 productionWindows:[
  {startHour:0,endHour:8,unitsPerHour:10},
  {startHour:24,endHour:32,unitsPerHour:10},
  {startHour:48,endHour:56,unitsPerHour:10}
 ],
 orders:[
  {orderId:'A',units:40,dueHour:6},
  {orderId:'B',units:40,dueHour:30}
 ],
 horizonHour:72,
 finishedGoodsUnits:0,
 labor:{idleUsdPerScheduledHour:100,restorationCrewHours:10,restorationCrewUsdPerHour:80}
});
test('recovery uses the critical dependency, QA gate and next productive shift',()=>{
 const r=operationalRecovery(plant());
 assert.equal(r.technicalReadyHour,12);
 assert.deepEqual(r.limitingProductionAssets,['MILL']);
 assert.equal(r.assetReadyHours.ERP,10);
 assert.equal(r.assetReadyHours.MILL,12);
 assert.equal(r.restartHour,24);
 assert.equal(r.scheduledIdleHours,8);
 assert.equal(r.modeledLaborCostUsd,1600);
 assert.equal(r.baseline.lateOrders,0);
 assert.equal(r.intervention.lateOrders,2);
 assert.equal(r.incrementalNewlyLateOrders,2);
 assert.deepEqual(r.missing,[]);
 assert.equal(r.avoidedCyberLossUsd,null);
});
test('documented intervention assumptions actually change restart, shipping, orders and labor',()=>{
 const before=operationalRecovery(plant());
 const early=operationalRecovery({...plant(),
  qaReleasedAtHour:0,shippingRestoredAtHour:0,
  availabilityOverrides:[
   {assetId:'ERP',availableAtHour:0,basis:'operator-assumption',reason:'Preauthorized isolation preserves service'},
   {assetId:'MILL',availableAtHour:0,basis:'operator-assumption',reason:'Qualified manual production fallback'}],
  labor:{idleUsdPerScheduledHour:100,restorationCrewHours:0,restorationCrewUsdPerHour:80}
 });
 assert.equal(early.restartHour,0);
 assert.equal(early.intervention.lateOrders,0);
 assert.equal(early.incrementalNewlyLateOrders,0);
 assert.equal(early.modeledLaborCostUsd,0);
 assert.ok(before.restartHour>early.restartHour);
 assert.ok(before.modeledLaborCostUsd>early.modeledLaborCostUsd);
 assert.equal(early.assumedOverrides.length,2);
});
test('unknown dependencies and QA never become zero hour or invented savings',()=>{
 const p=plant();
 p.assetStates[0].back_h=null;
 p.qaReleasedAtHour=null;
 const r=operationalRecovery(p);
 assert.equal(r.technicalReadyHour,null);
 assert.equal(r.restartHour,null);
 assert.equal(r.intervention,null);
 assert.equal(r.modeledLaborCostUsd,null);
 assert.equal(r.incrementalNewlyLateOrders,null);
 assert.ok(r.missing.includes('Recovery time for ERP'));
 assert.ok(r.missing.includes('QA release time'));
});
test('missing shipping evidence leaves order consequence unknown without blocking technical restart',()=>{
 const r=operationalRecovery({...plant(),shippingRestoredAtHour:null});
 assert.equal(r.restartHour,24);
 assert.equal(r.intervention,null);
 assert.ok(r.missing.includes('Shipping gate restoration time'));
});
test('foreign state, duplicate, cycle, unproven override and overlapping shifts fail closed',()=>{
 const p=plant();
 assert.throws(()=>operationalRecovery({...p,assetStates:p.assetStates.map(x=>({...x,scenario_key:'other'}))}),/Foreign/);
 assert.throws(()=>operationalRecovery({...p,assetStates:[...p.assetStates,p.assetStates[0]]}),/Duplicate/);
 assert.throws(()=>operationalRecovery({...p,requiredDependencies:[...p.requiredDependencies,{consumer:'ERP',provider:'MILL'}]}),/Cycle/);
 assert.throws(()=>operationalRecovery({...p,availabilityOverrides:[{assetId:'ERP',availableAtHour:0,reason:'no evidence'}]}),/provenance/);
 assert.throws(()=>operationalRecovery({...p,productionWindows:[...p.productionWindows,{startHour:2,endHour:4,unitsPerHour:10}]}),/overlap/);
});
test('an asset that returns during an operating shift restarts within that shift',()=>{
 const r=operationalRecovery({...plant(),qaReleasedAtHour:2,
  assetStates:plant().assetStates.map(a=>({...a,back_h:a.asset_id==='ERP'?2:a.asset_id==='MILL'?3:null})),
  shippingRestoredAtHour:0});
 assert.equal(r.restartHour,3);
 assert.equal(r.scheduledIdleHours,3);
});

test('restart uses the first productive shift even when windows arrive out of order',()=>{
 const p=plant();
 p.productionWindows.reverse();
 p.productionWindows.push({startHour:16,endHour:20,unitsPerHour:0});
 const r=operationalRecovery(p);
 assert.equal(r.restartHour,24);
 assert.equal(r.scheduledIdleHours,8);
 assert.equal(r.modeledLaborCostUsd,1600);
});
test('a schedule without qualified output cannot restart production',()=>{
 const p=plant();
 p.productionWindows=p.productionWindows.map(w=>({...w,unitsPerHour:0}));
 const r=operationalRecovery(p);
 assert.equal(r.restartHour,null);
 assert.equal(r.modeledLaborCostUsd,null);
 assert.ok(r.missing.includes('Qualified production windows'));
});
test('an assumed mid-disruption recovery can reduce the exposure without erasing it',()=>{
 const p=plant();
 const outage=operationalRecovery(p);
 const during=operationalRecovery({...p,
  qaReleasedAtHour:6,shippingRestoredAtHour:6,
  availabilityOverrides:['ERP','MILL'].map(assetId=>({
   assetId,availableAtHour:6,basis:'operator-assumption',
   reason:'Exercise assumes a qualified fallback is available at hour six'
  }))
 });
 assert.equal(during.restartHour,6);
 assert.equal(during.incrementalNewlyLateOrders,1);
 assert.equal(outage.incrementalNewlyLateOrders,2);
 assert.equal(during.modeledLaborCostUsd,1400);
 assert.equal(during.avoidedCyberLossUsd,null);
});

import {rewindStaffedHours} from '../src/v5/operationalRecovery.js';
test('staffed shift acceleration crosses nights and weekends instead of subtracting elapsed time',()=>{assert.equal(rewindStaffedHours(72,5,1),48);assert.equal(rewindStaffedHours(168,5,1),96);assert.equal(rewindStaffedHours(28,5,1),4);assert.equal(rewindStaffedHours(4,5,1),0);assert.equal(rewindStaffedHours(100,5,2),84);});
