import test from 'node:test';
import assert from 'node:assert/strict';
import fixture from '../src/v5/v5_compact_reference.json' with {type:'json'};
import {referenceProfile,POSTURE_IDS,PATHS} from '../src/v5/posture.js';
import {boardProjection} from '../src/v5/boardMetrics.js';
import {referenceEndpoint} from '../src/v5/referenceEndpoint.js';
import {orderExamplesForScenario} from '../src/v5/orderSample.js';
const answers=Object.fromEntries(POSTURE_IDS.map(k=>[k,false]));
const profile=referenceProfile(fixture,answers);

test('selected slow-end examples correspond to exact keyed source cases, not invented midpoints',()=>{
 for(const path of PATHS){
  const board=boardProjection(profile,path,'MONTH',fixture.levels);
  const point=referenceEndpoint(board);
  if(board.blocked||!board.floorRunKey)continue;
  assert.equal(point.available,true,path);
  assert.equal(point.runKey,board.floorRunKey,path);
  assert.equal(point.costUsd,board.outcome.cost_max_usd,path);
  if(typeof board.outcome.slow_end_total_usd==='number')
   assert.ok(Math.abs(point.costUsd-board.outcome.slow_end_total_usd)<0.02,'Reference endpoint must reconcile to its slow-end modeled operating total: '+path);
  assert.equal(point.productionBackHours,board.outcome.production_back_max_h,path);
  assert.equal(point.lateOrders,board.outcome.late_orders_max,path);
  const sample=orderExamplesForScenario(board.floorRunKey);
  if(sample)assert.equal(point.lateOrders,sample.lateOrders,'Order impact must reconcile with source subset total: '+path);
 }
});
