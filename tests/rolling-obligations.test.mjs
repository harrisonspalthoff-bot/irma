import test from 'node:test';
import assert from 'node:assert/strict';
import {projectRollingObligations} from '../src/v5/rollingObligations.js';

const casePlan=(length=20,outageDays=3)=>Array.from({length},(_,i)=>({
 dayIndex:i,operatingDay:true,orderIntakeDay:true,
 availableCapacityShare:i<outageDays?0:1,extraCatchupUnits:0,
 basis:i<outageDays?'Assumed exercise disruption':'Declared normal production shift'
}));
const inputs=()=>({
 activeCustomers:50,ordersPerIntakeDay:10,unitsPerOrder:10,
 normalCapacityUnitsPerOperatingDay:120,
 initialUnproducedBacklogUnits:0,
 contributionPerUnitUsd:40,dayPlan:casePlan()
});

test('a 3-day halt creates 300 units of backlog and takes 15 operating days to catch up',()=>{
 const result=projectRollingObligations(inputs());
 assert.equal(result.dailyIncomingUnits,100);
 assert.equal(result.productiveDaysConstrained,3);
 assert.equal(result.newOrdersDuringConstraint,30);
 assert.equal(result.peakIncrementalBacklogUnits,300);
 assert.equal(result.rows[2].baselineBacklogUnits,0);
 assert.equal(result.rows[2].scenarioBacklogUnits,300);
 assert.equal(result.rows[2].backlogOrderEquivalents,30);
 assert.equal(result.rows[2].contributionDelayedUsd,12000);
 assert.equal(result.rows[3].incrementalBacklogUnits,280);
 assert.equal(result.fullyRecoveredDayIndex,17);
 assert.equal(result.fullyRecoveredWithinHorizon,true);
 assert.equal(result.finalIncrementalBacklogUnits,0);
 assert.equal(result.lateOrders,null);
 assert.equal(result.permanentLostMarginUsd,null);
 assert.equal(result.avoidedCyberLossUsd,null);
});
test('order inflow exceeding capacity prevents catch-up without additional qualified production',()=>{
 const v=projectRollingObligations({...inputs(),ordersPerIntakeDay:13});
 assert.equal(v.fullyRecoveredDayIndex,null);
 assert.equal(v.fullyRecoveredWithinHorizon,false);
 assert.equal(v.additionalCapacityNeededToRecover,true);
 assert.ok(v.finalIncrementalBacklogUnits>0);
});
test('qualifying extra shifts actually clears backlog sooner',()=>{
 const p=casePlan();
 for(let i=3;i<p.length;i++)p[i].extraCatchupUnits=80;
 const v=projectRollingObligations({...inputs(),dayPlan:p});
 assert.equal(v.fullyRecoveredDayIndex,5);
 assert.equal(v.rows[2].incrementalBacklogUnits,300);
 assert.equal(v.rows[3].incrementalBacklogUnits,200);
});
test('customer count alone never fabricates affected orders or costs',()=>{
 const a=projectRollingObligations(inputs());
 const b=projectRollingObligations({...inputs(),activeCustomers:500});
 assert.deepEqual(a.rows,b.rows);
 assert.equal(a.lateOrders,null);
});
test('no disruption has no special recovery day and no incremental backlog',()=>{
 const v=projectRollingObligations({...inputs(),dayPlan:casePlan(20,0)});
 assert.equal(v.peakIncrementalBacklogUnits,0);
 assert.equal(v.fullyRecoveredDayIndex,null);
 assert.equal(v.fullyRecoveredWithinHorizon,null);
});
test('unknown margin remains unknown rather than zero',()=>{
 const v=projectRollingObligations({...inputs(),contributionPerUnitUsd:null});
 assert.equal(v.rows[2].contributionDelayedUsd,null);
});
test('nonoperating days cannot pretend to produce; no silent calendar or source basis',()=>{
 const p=casePlan(6);
 p[3]={...p[3],operatingDay:false,availableCapacityShare:0,extraCatchupUnits:0};
 const v=projectRollingObligations({...inputs(),dayPlan:p});
 assert.equal(v.rows[3].availableCapacityUnits,0);
 assert.equal(v.rows[3].newUnits,100);
 assert.equal(v.rows[3].incrementalBacklogUnits,300);
 assert.throws(()=>projectRollingObligations({...inputs(),dayPlan:casePlan(0)}),/documented/);
 assert.throws(()=>projectRollingObligations({...inputs(),dayPlan:casePlan(7).map(row=>({...row,basis:''}))}),/basis/);
 assert.throws(()=>projectRollingObligations({...inputs(),dayPlan:casePlan(7).map(row=>({...row,availableCapacityShare:1.1}))}),/share/);
 assert.throws(()=>projectRollingObligations({...inputs(),unitsPerOrder:0}),/exceed zero/);
 assert.throws(()=>projectRollingObligations({...inputs(),activeCustomers:4.5}),/integer/);
});
