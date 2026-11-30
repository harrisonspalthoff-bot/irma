import test from 'node:test';
import assert from 'node:assert/strict';
import {orderExamplesForScenario} from '../src/v5/orderSample.js';
import source from '../src/v5/reference_order_examples.json' with {type:'json'};
import {createV5SyntheticRepository} from '../src/data/v5Repository.js';
test('reference order snapshot is bounded, exact-key-only and source-attributed',()=>{
 assert.match(source.sourceZipSha256,/^[a-f0-9]{64}$/);
 assert.equal(Object.keys(source.runs).length,5);
 assert.equal(source.sourceZipSha256,'a5dec82f591bf677bb176f1736d567bc63bf6d3ef181e39068b1d65493039f67');
 for(const key of Object.keys(source.runs)){
  const page=orderExamplesForScenario(key);
  assert.equal(page.scenarioKey,key);
  assert.equal(page.rows.length,8);
  assert.equal(page.totalOrders,119);
  assert.ok(page.lateOrders>=page.rows.length);
  assert.equal(new Set(page.rows.map(r=>r.order_id)).size,8);
  for(const row of page.rows){
   assert.equal(row.ship_delay_h,row.ship_h-row.baseline_ship_h);
   assert.ok(row.days_late>=0);
   assert.ok(row.value_usd>=0);
  }
 }
 assert.equal(orderExamplesForScenario('v5|2|1|720'),null);
 assert.equal(orderExamplesForScenario(null),null);
 assert.equal(orderExamplesForScenario('v5|2|0|24'),null);
});
test('unprepared IT-only examples are recorded fictional orders, not calculated customer loss',async()=>{
 const data=await createV5SyntheticRepository().getOrderExamples('v5|2|0|720');
 assert.equal(data.lateOrders,30);
 assert.equal(data.rows[0].order_id,'O105');
 assert.equal(data.rows[0].days_late,31);
 assert.equal(data.rows[0].ship_delay_h,751);
 assert.equal(data.rows[0].value_usd,71000);
 assert.equal(data.rows[0].penalty_status,'CONDITIONAL_SYNTHETIC_CLAUSE');
 assert.equal(Object.hasOwn(data,'lostMarginUsd'),false);
 assert.equal(Object.hasOwn(data,'totalBreachCost'),false);
});
