import test from 'node:test';
import assert from 'node:assert/strict';
import {capacityExposure} from '../src/v5/capacityExposure.js';
import {responseEvidence,formatMilestoneHours} from '../src/v5/responseEvidence.js';

test('capacity sensitivity does not ask for a subjective permanent-loss percentage',()=>{
  const a=capacityExposure({unitsPerHour:'12',interruptedHours:'16',contributionPerUnit:'85'});
  assert.equal(a.missedUnits,192);
  assert.equal(a.contributionAtRisk,16320);
  assert.equal(a.unitsNeedingRecovery,null);
  assert.equal(a.permanentLostUnits,null);
  assert.equal(a.permanentLostContributionUsd,null);
  assert.equal(a.lateOrders,null);
  assert.equal(a.avoidedLossUsd,null);
});
test('inventory and catch-up are arithmetic capacity, not an order prediction',()=>{
  const a=capacityExposure({unitsPerHour:12,interruptedHours:16,inventoryCoverUnits:36,catchUpExtraUnitsPerHour:6,catchUpProductionHours:20});
  assert.equal(a.unitsNeedingRecovery,156);
  assert.equal(a.extraUnits,120);
  assert.equal(a.backlogAfterCatchUp,36);
  assert.equal(a.lateOrders,null);
  assert.equal(capacityExposure({unitsPerHour:12,interruptedHours:0,inventoryCoverUnits:100}).unitsNeedingRecovery,0);
  assert.equal(capacityExposure({unitsPerHour:0,interruptedHours:12}).missedUnits,0);
});
test('unknown is distinct from zero, invalid/overflow amounts are rejected',()=>{
  assert.equal(capacityExposure({unitsPerHour:12}).missedUnits,null);
  assert.equal(capacityExposure({unitsPerHour:'',interruptedHours:0}).missedUnits,null);
  assert.throws(()=>capacityExposure({unitsPerHour:-1,interruptedHours:2}),/nonnegative/);
  assert.throws(()=>capacityExposure({unitsPerHour:1e10,interruptedHours:1}),/billion/);
  assert.throws(()=>capacityExposure({unitsPerHour:1e9,interruptedHours:1e9}),/range/);
});
test('no detection time or purported avoided loss enters the comparison',()=>{
  const ref=responseEvidence({board:{floorRunKey:'v5|demo',cost:{available:true,value:'$10–$20'},orders:{available:true,value:'2–4'},recovery:{available:true,value:'12–24 h'}},run:{scenario_key:'v5|demo',services_restored_h:10,production_back_h:24,backlog_cleared_h:30},assetStates:[{scenario_key:'v5|demo',state:'DIRECT',down_h:5},{scenario_key:'v5|demo',state:'OK',down_h:0},{scenario_key:'v5|demo',state:'BLOCKED',down_h:6}]});
  assert.equal(ref.firstConstraintHour,null); // scheduled down_h is a duration, not a timestamp
  assert.equal(ref.milestones.find(m=>m.name==='Production resumes').hours,24);
  assert.equal(ref.comparison.length,3);
  assert.equal(ref.causalAvoidedLossUsd,null);
  assert.ok(ref.comparison.every(x=>x.loss===null));
  assert.doesNotMatch(JSON.stringify(ref),/8 minutes|8 hours/);
  assert.match(formatMilestoneHours(722),/day 30.1/);
});
test('source identities fail closed, null milestones do not become zero',()=>{
  const board={floorRunKey:'v5|a',cost:{value:'$1',available:true}};
  const wrong=responseEvidence({board,run:{scenario_key:'v5|b',production_back_h:5},assetStates:[{scenario_key:'v5|b',down_h:0}]});
  assert.equal(wrong.firstConstraintHour,null);
  assert.equal(wrong.milestones.find(m=>m.name==='Production resumes').hours,null);
  assert.equal(formatMilestoneHours(null),'Not established');
  assert.equal(formatMilestoneHours(-2),'Not established');
  assert.equal(formatMilestoneHours(0),'Hour 0 (day 0.0 elapsed)');
});

test('shift overlap excludes idle hours and counts overlapping scheduled windows only once',()=>{
 const result=capacityExposure({unitsPerHour:12,interruptedHours:99,plannedProductionWindows:'6-14, 12-22, 30-38',interruptionWindow:'10-33'});
 assert.equal(result.interruptedProductionHours,15);
 assert.equal(result.missedUnits,180);
 assert.equal(capacityExposure({unitsPerHour:12,plannedProductionWindows:'6-14',interruptionWindow:'20-30'}).missedUnits,0);
});
