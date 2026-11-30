import test from 'node:test';
import assert from 'node:assert/strict';
import {calculatePlantScenario} from '../src/v5/plantScenario.js';

const inputs={orders:10,size:10,capacity:120,days:5,shifts:1,margin:10,qa:0,idle:20,crew:2,rate:100,
 investment:null,baselineReturn:72,earlyReturn:0,duringReturn:24,earlyEnabled:true,duringEnabled:true};
const assetStates=[{asset_id:'machine',scenario_key:'reference',state:'STOPPED',back_h:72}];
const run=(response,overrides={})=>calculatePlantScenario({
 scenarioKey:'reference',assetStates,assetId:'machine',response,inputs:{...inputs,...overrides}
});
test('three missed workdays create 300 units and require fifteen operating days to recover',()=>{
 const result=run('discovered');
 assert.equal(result.recovery.restartHour,72);
 assert.equal(result.rolling.newOrdersDuringConstraint,30);
 assert.equal(result.rolling.peakIncrementalBacklogUnits,300);
 assert.equal(result.backlogAtRestart,300);
 assert.equal(result.operatingDaysToClear,15);
 assert.equal(result.recovery.modeledLaborCostUsd,680);
 assert.equal(result.rolling.lateOrders,null);
});
test('only effective authorization changes availability and downstream outcomes',()=>{
 const early=run('actionable');
 assert.equal(early.recovery.restartHour,0);
 assert.equal(early.rolling.peakIncrementalBacklogUnits,0);
 // P1 (docs/VALIDATION.md): a preserved bottleneck has no outage, so no idle hours and no
 // restoration crew are charged. Was 200 (crew 2 x rate 100) before the property fix.
 assert.equal(early.recovery.modeledLaborCostUsd,0);
 assert.equal(run('degraded').rolling.peakIncrementalBacklogUnits,100);
 assert.deepEqual(run('actionable',{earlyEnabled:false}),run('discovered'));
 assert.equal(assetStates[0].back_h,72);
});
test('quality gates are required and full utilization prevents clearance',()=>{
 assert.equal(run('actionable',{qa:null}).recovery.restartHour,null);
 assert.equal(run('actionable',{qa:48}).rolling.peakIncrementalBacklogUnits,200);
 assert.equal(run('discovered',{capacity:100}).operatingDaysToClear,null);
 assert.equal(run('discovered',{capacity:0}).rolling,null);
 assert.equal(run('discovered',{orders:null}),null);
});

test('qualified catch-up affects backlog only after restart, not demand intake or source asset rows',()=>{
 const baseline=run('discovered',{spare:0});
 const extra=run('discovered',{spare:20});
 assert.equal(extra.rolling.peakIncrementalBacklogUnits,baseline.rolling.peakIncrementalBacklogUnits);
 assert.equal(extra.rolling.newOrdersDuringConstraint,baseline.rolling.newOrdersDuringConstraint);
 assert.ok(extra.operatingDaysToClear<baseline.operatingDaysToClear);
 assert.equal(assetStates[0].back_h,72);
});
test('configured production requires a matched source asset identity and viable calendar',()=>{
 assert.equal(calculatePlantScenario({scenarioKey:'foreign',assetStates,assetId:'machine',response:'discovered',inputs}),null);
 assert.equal(run('discovered',{capacity:0}).rolling,null);
 assert.equal(run('discovered',{spare:-1}),null);
});

test('a response only changes outcomes when effective action is explicitly enabled',()=>{
 const unchanged=run('actionable',{earlyEnabled:false,baselineReturn:72,earlyReturn:0});
 const baseline=run('discovered');
 assert.equal(unchanged.recovery.restartHour,baseline.recovery.restartHour);
 assert.equal(unchanged.rolling.peakIncrementalBacklogUnits,baseline.rolling.peakIncrementalBacklogUnits);
 const documentedHypothesis=run('actionable',{earlyEnabled:true,baselineReturn:72,earlyReturn:0,qa:0});
 assert.equal(documentedHypothesis.recovery.restartHour,0);
 assert.equal(documentedHypothesis.rolling.peakIncrementalBacklogUnits,0);
 assert.equal(documentedHypothesis.recovery.avoidedCyberLossUsd,null);
});

test('an overloaded baseline cannot be described as full customer-order recovery',()=>{
 const v=run('discovered',{orders:50,size:10,capacity:300,spare:30});
 assert.equal(v.rolling.dailyIncomingUnits,500);
 assert.equal(v.maxQualifiedUnitsPerOperatingDay,390);
 assert.equal(v.baselineOverloaded,true);
 assert.equal(v.continuingCapacityDeficit,true);
 assert.ok(v.operatingDaysToClear>0); // only the incremental incident gap vs an already overloaded baseline
 assert.equal(v.operatingDaysToClearQueue,null); // total unfinished queue still grows
 assert.ok(v.rolling.rows.at(-1).scenarioBacklogUnits>v.rolling.rows[0].scenarioBacklogUnits);
});
test('a feasible queue-clear case preserves exact 15-day recovery count',()=>{
 const v=run('discovered',{orders:10,size:10,capacity:120,spare:0});
 assert.equal(v.baselineOverloaded,false);
 assert.equal(v.continuingCapacityDeficit,false);
 assert.equal(v.operatingDaysToClearQueue,15);
 assert.equal(v.operatingDaysToClear,15);
});

test('explicit qualified alternate output reduces backlog without changing source bottleneck idle time',()=>{const a=run('discovered',{alternateShare:0});const b=run('discovered',{alternateShare:50});assert.equal(a.recovery.scheduledIdleHours,b.recovery.scheduledIdleHours);assert.equal(a.recovery.modeledLaborCostUsd,b.recovery.modeledLaborCostUsd);assert.equal(b.rolling.peakIncrementalBacklogUnits,120);assert.ok(b.operatingDaysToClear<a.operatingDaysToClear);assert.equal(assetStates[0].back_h,72);assert.equal(run('discovered',{alternateShare:101}),null);});
