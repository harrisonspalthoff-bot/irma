import test from 'node:test';
import assert from 'node:assert/strict';
import {productionHeadline} from '../src/v5/boardPresentation.js';

const open={blocked:false,recovery:{available:true,value:'2–722 h'},bandName:'1–7 days'};
const sample={...open,floorRunKey:'v5|123',outcome:{
 floor_run_key:'v5|123',band_id:'WEEK',
 production_back_min_h:8,production_back_max_h:80,
 cost_min_usd:1000,cost_max_usd:4000,
 late_orders_min:1,late_orders_max:4
}};
test('a broad band is never itself displayed as one production restart',()=>{
 const headline=productionHeadline(open,null,'v5|123');
 assert.equal(headline.value,'No reference run');
 assert.doesNotMatch(headline.value,/722/);
});
test('exact source scenario restoration milestone takes precedence over example endpoint',()=>{
 assert.equal(productionHeadline(open,{scenario_key:'v5|123',production_back_h:0},'v5|123').value,'Day 0.0');
 assert.equal(productionHeadline(open,{scenario_key:'v5|123',production_back_h:18},'v5|123').value,'Day 0.8');
 assert.equal(productionHeadline(open,{scenario_key:'other',production_back_h:18},'v5|123').value,'No reference run');
 assert.equal(productionHeadline(open,{scenario_key:'v5|123',production_back_h:-3},'v5|123').value,'No reference run');
});
test('blocked or unmodeled reference paths do not borrow neighboring results',()=>{
 assert.equal(productionHeadline({...open,blocked:true},null,'x').value,'Path blocked');
 assert.equal(productionHeadline({...open,recovery:{available:false,value:'Not modeled'}},null,null).value,'No reference run');
 assert.equal(productionHeadline(null,null,null).available,false);
});
test('reference recovery hour 722 remains a precise elapsed day but not a survey claim',()=>{
 const result=productionHeadline(open,{scenario_key:'v5|123',production_back_h:722},'v5|123');
 assert.equal(result.value,'Day 30.1');
 assert.match(result.detail,/hour 722/);
});
test('Foundry mode never borrows a synthetic reference endpoint',()=>{
 assert.equal(productionHeadline(sample,null,'v5|123','foundry').value,'Run not loaded');
 assert.equal(productionHeadline(sample,{scenario_key:'other',production_back_h:24},'v5|123','foundry').value,'Run not loaded');
 const absent=productionHeadline(sample,{scenario_key:'v5|123',production_back_h:null},'v5|123','foundry');
 assert.equal(absent.value,'Not established');
 assert.equal(absent.available,false);
 assert.equal(productionHeadline(sample,{scenario_key:'v5|123',production_back_h:20},'v5|123','foundry').value,'Day 0.8');
});
test('synthetic sample shows one keyed slow-end example, not the whole range',()=>{
 const result=productionHeadline(sample,null,'v5|123','synthetic');
 assert.equal(result.value,'Day 3.3');
 assert.equal(result.available,true);
 assert.doesNotMatch(result.value,/–/);
});
