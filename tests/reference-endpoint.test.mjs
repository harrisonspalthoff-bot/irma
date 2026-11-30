import test from 'node:test';
import assert from 'node:assert/strict';
import {referenceEndpoint} from '../src/v5/referenceEndpoint.js';
import {productionHeadline} from '../src/v5/boardPresentation.js';

const board=()=>({
 blocked:false,floorRunKey:'v5|scenario|slow',
 outcome:{floor_run_key:'v5|scenario|slow',band_id:'WEEK',
  cost_min_usd:1000,cost_max_usd:4400,
  late_orders_min:1,late_orders_max:6,
  production_back_min_h:8,production_back_max_h:72}
});
test('the executive example uses one coherent, explicitly slow-end source case',()=>{
 const p=referenceEndpoint(board());
 assert.equal(p.costUsd,4400);
 assert.equal(p.lateOrders,6);
 assert.equal(p.productionBackHours,72);
 assert.equal(p.productionText,'Day 3.0');
 assert.equal(p.costText,'$4,400');
 assert.equal(p.ordersText,'6');
 assert.equal(p.categoryMismatch,false);
 const h=productionHeadline(board(),null,'v5|scenario|slow','synthetic');
 assert.equal(h.value,'Day 3.0');
 assert.equal(h.available,true);
 assert.doesNotMatch(h.value,/–/);
});
test('unavailable source, mismatched identities and absent endpoints fail closed',()=>{
 assert.equal(referenceEndpoint({...board(),floorRunKey:null}).available,false);
 assert.equal(referenceEndpoint({...board(),floorRunKey:'other'}).available,false);
 const missing=board();missing.outcome.cost_max_usd=null;
 assert.equal(referenceEndpoint(missing).available,false);
 const inverted=board();inverted.outcome.late_orders_max=0;
 assert.equal(referenceEndpoint(inverted).available,false);
 assert.equal(productionHeadline(inverted,null,'v5|scenario|slow','synthetic').value,'No reference run');
});
test('30-day post-discovery restoration can legitimately produce hour-722 production return',()=>{
 const b=board();b.floorRunKey='v5|5|0|720';b.outcome.floor_run_key=b.floorRunKey;
 b.outcome.band_id='MONTH';b.outcome.production_back_max_h=722;
 const p=referenceEndpoint(b);
 assert.equal(p.categoryMismatch,false);
 assert.equal(p.restorationInputHours,720);
 assert.equal(p.productionText,'Day 30.1');
 assert.equal(productionHeadline(b,null,b.floorRunKey,'synthetic').available,true);
});
test('wrong restoration band remains blocked',()=>{
 const b=board();b.floorRunKey='v5|5|0|720';b.outcome.floor_run_key=b.floorRunKey;
 b.outcome.band_id='WEEK';b.outcome.production_back_max_h=722;
 assert.equal(referenceEndpoint(b).categoryMismatch,true);
 assert.equal(productionHeadline(b,null,b.floorRunKey,'synthetic').available,false);
});
test('an arbitrary midpoint is never fabricated from minimum and maximum values',()=>{
 const b=board();
 const p=referenceEndpoint(b);
 assert.notEqual(p.costUsd,(b.outcome.cost_min_usd+b.outcome.cost_max_usd)/2);
 assert.notEqual(p.lateOrders,(b.outcome.late_orders_min+b.outcome.late_orders_max)/2);
});
