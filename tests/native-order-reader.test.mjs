import test from 'node:test';
import assert from 'node:assert/strict';
import {sourceMatchedOrderExamples} from '../src/v5/nativeOrders.js';

const key='v5|2|0|720';
const make=()=>Array.from({length:119},(_,i)=>({
  scenario_key:key,order_id:'O'+String(i+1).padStart(3,'0'),
  customer:'Fictional Prime',due_h:48,baseline_ship_h:48,ship_h:i<30?72:48,
  status:i<30?'LATE':'ON_TIME',ship_delay_h:i<30?24:0,days_late:i<30?1:0,value_usd:1000,penalty_status:null
}));
test('complete native order list gives truthful late counts and only top eight examples',()=>{
  const v=sourceMatchedOrderExamples(key,make());
  assert.equal(v.totalOrders,119);
  assert.equal(v.lateOrders,30);
  assert.equal(v.rows.length,8);
  assert.equal(v.rows[0].order_id,'O001');
  assert.equal(v.sourceZipSha256,null);
  assert.equal(v.mode,'foundry-native-reference-orders');
  assert.equal(v.rows[0].value_usd,1000);
});
test('invalid scenario, row count, duplicate identity and non-reconciling delays fail closed',()=>{
  const rows=make();
  assert.throws(()=>sourceMatchedOrderExamples('different-run',rows),/Foreign/);
  assert.throws(()=>sourceMatchedOrderExamples(key,rows.slice(0,118)),/Incomplete/);
  const d=make();d[118].order_id=d[0].order_id;
  assert.throws(()=>sourceMatchedOrderExamples(key,d),/Duplicate/);
  const shifted=make();shifted[4].ship_delay_h=8;
  assert.throws(()=>sourceMatchedOrderExamples(key,shifted),/does not reconcile/);
  const late=make();late[4].days_late=0;
  assert.throws(()=>sourceMatchedOrderExamples(key,late),/late days/);
  const missing=make();missing[4].value_usd=null;
  assert.throws(()=>sourceMatchedOrderExamples(key,missing),/Missing native V5/);
});

test('unshipped late orders retain unknown timing and early shipments have zero delay',()=>{
  const rows=make();
  Object.assign(rows[0],{ship_h:null,ship_delay_h:null,days_late:null});
  rows[118].ship_h=24;
  const result=sourceMatchedOrderExamples(key,rows);
  assert.equal(result.lateOrders,30);
  assert.equal(result.unshippedOrders,1);
  assert.ok(result.rows.every(row=>row.ship_h!==null));
  rows[0].days_late=0;
  assert.throws(()=>sourceMatchedOrderExamples(key,rows),/Unshipped/);
});

test('baseline-late orders are not falsely attributed to the disruption',()=>{
 const rows=make();
 Object.assign(rows[40],{due_h:24,baseline_ship_h:48,ship_h:48,ship_delay_h:0,days_late:1,status:'LATE'});
 Object.assign(rows[41],{due_h:24,baseline_ship_h:48,ship_h:72,ship_delay_h:24,days_late:2,status:'LATE'});
 const result=sourceMatchedOrderExamples(key,rows);
 assert.equal(result.lateOrders,32);
 assert.equal(result.baselineLateOrders,2);
 assert.equal(result.newlyLateOrders,30);
 assert.equal(result.additionallyDelayedOrders,31);
});
