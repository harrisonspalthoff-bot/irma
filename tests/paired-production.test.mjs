import test from 'node:test';
import assert from 'node:assert/strict';
import {simulateOrderQueue} from '../src/v5/pairedProduction.js';

const base={
 orders:[{orderId:'A',units:40,dueHour:4},{orderId:'B',units:40,dueHour:8}],
 productionWindows:[{startHour:0,endHour:16,unitsPerHour:10}],
 horizonHour:16,finishedGoodsUnits:0,
};
test('same plant and demand reveal conditional order effect of supplied production windows',()=>{
 const r=simulateOrderQueue({...base,cases:[
  {id:'intervention-success',productionUnavailable:[]},
  {id:'source-disruption',productionUnavailable:[{startHour:2,endHour:6}]}
 ]});
 assert.equal(r.results[0].lateOrders,0);
 assert.equal(r.results[0].outputs[0].shipHour,4);
 assert.equal(r.results[1].lateOrders,2);
 assert.equal(r.results[1].outputs[0].shipHour,8);
 assert.equal(r.results[1].outputs[1].shipHour,12);
 assert.equal(r.causalDetectionSavingsUsd,null);
 assert.equal(r.results[0].lostSalesUsd,null);
 assert.equal(r.results[1].avoidedLossUsd,null);
});
test('finished goods inventory and catch-up capacity change the order schedule without lost-revenue claims',()=>{
 const s=simulateOrderQueue({...base,finishedGoodsUnits:20,cases:[{id:'alternate',productionUnavailable:[{startHour:2,endHour:6}],additionalCapacity:[{startHour:6,endHour:10,unitsPerHour:10}]}]});
 assert.equal(s.results[0].outputs[0].shipHour,2);
 assert.equal(s.results[0].outputs[1].shipHour,8);
 assert.equal(s.results[0].lateOrders,0);
});
test('shipping documentation outage can delay ready-to-ship orders',()=>{
 const r=simulateOrderQueue({...base,cases:[{id:'erp-block',shippingUnavailable:[{startHour:0,endHour:7}]}]});
 assert.equal(r.results[0].outputs[0].shipHour,7);
 assert.equal(r.results[0].outputs[0].late,true);
 assert.equal(r.results[0].outputs[1].shipHour,8);
 assert.equal(r.results[0].lateOrders,1);
});
test('unfulfilled horizon is not mislabeled as zero loss or an on-time order',()=>{
 const r=simulateOrderQueue({...base,horizonHour:16,cases:[{id:'shutdown',productionUnavailable:[{startHour:0,endHour:16}]}]});
 assert.equal(r.results[0].unfulfilledByHorizon,2);
 assert.equal(r.results[0].outputs[0].late,null);
 assert.equal(r.results[0].lateOrders,0);
 assert.equal(r.results[0].lostSalesUsd,null);
});
test('invalid source records and impossible timing reject instead of silently extrapolating',()=>{
 assert.throws(()=>simulateOrderQueue({...base,orders:[base.orders[0],base.orders[0]],cases:[{id:'x'}]}),/Duplicate order IDs/);
 assert.throws(()=>simulateOrderQueue({...base,cases:[{id:'x',productionUnavailable:[{startHour:5,endHour:3}]}]}),/endHour/);
 assert.throws(()=>simulateOrderQueue({...base,cases:[{id:'x',productionUnavailable:[{startHour:5,endHour:17}]}]}),/beyond horizon/);
 assert.throws(()=>simulateOrderQueue({...base,finishedGoodsUnits:-1,cases:[{id:'x'}]}),/nonnegative/);
 assert.throws(()=>simulateOrderQueue({...base,cases:[{id:'x'},{id:'x'}]}),/Duplicate case IDs/);
});
