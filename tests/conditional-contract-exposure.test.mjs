import test from 'node:test';
import assert from 'node:assert/strict';
import {conditionalContractExposure} from '../src/v5/conditionalContractExposure.js';

const schedule=()=>[
 {orderId:'A',dueHour:24,baselineShipHour:24,scenarioShipHour:74},
 {orderId:'B',dueHour:24,baselineShipHour:48,scenarioShipHour:72},
 {orderId:'C',dueHour:48,baselineShipHour:48,scenarioShipHour:48}
];
const terms=()=>({basis:'illustrative-assumption',description:'Hypothetical daily delivery credit',
 graceDays:0,rateUsdPerLateDay:100,capUsdPerOrder:250});
test('contract exposure uses exact covered orders and separates preexisting lateness',()=>{
 const r=conditionalContractExposure({orders:schedule(),clause:terms(),coveredOrderIds:['A','B']});
 assert.equal(r.coveredOrders,2);
 assert.equal(r.baselineConditionalUsd,100);
 assert.equal(r.scenarioConditionalUsd,450);
 assert.equal(r.incrementalConditionalUsd,350);
 assert.equal(r.items[0].scenarioConditionalUsd,250);
 assert.equal(r.items[1].incrementalConditionalUsd,100);
 assert.equal(r.legallyIncurredUsd,null);
 assert.equal(r.clauseBasis,'illustrative-assumption');
});
test('grace period and caps materially affect conditional cost',()=>{
 const withGrace=conditionalContractExposure({
  orders:schedule(),clause:{...terms(),graceDays:1,capUsdPerOrder:150},coveredOrderIds:['A','B']
 });
 assert.equal(withGrace.baselineConditionalUsd,0);
 assert.equal(withGrace.scenarioConditionalUsd,250);
 assert.equal(withGrace.incrementalConditionalUsd,250);
});
test('unshipped order has unknown final exposure, not invented zero',()=>{
 const orders=schedule();
 orders[0].scenarioShipHour=null;
 const r=conditionalContractExposure({orders,clause:terms(),coveredOrderIds:['A','B']});
 assert.equal(r.complete,false);
 assert.equal(r.scenarioConditionalUsd,null);
 assert.equal(r.incrementalConditionalUsd,null);
 assert.deepEqual(r.unknownShipmentOrderIds,['A']);
});
test('unverified coverage, undocumented terms and foreign order fail closed',()=>{
 assert.throws(()=>conditionalContractExposure({orders:schedule(),clause:terms()}),/covered/);
 assert.throws(()=>conditionalContractExposure({orders:schedule(),clause:{...terms(),basis:'document-verified'},coveredOrderIds:['A']}),/source reference/);
 assert.throws(()=>conditionalContractExposure({orders:schedule(),clause:terms(),coveredOrderIds:['X']}),/missing/);
 assert.throws(()=>conditionalContractExposure({orders:[...schedule(),schedule()[0]],clause:terms(),coveredOrderIds:['A']}),/Duplicate|duplicate/);
});
