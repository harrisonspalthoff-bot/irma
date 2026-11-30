import test from 'node:test';
import assert from 'node:assert/strict';
import {readV5} from '../src/foundry/readV5.js';

test('Foundry run and asset clocks preserve numeric strings, zero and missing milestones',async()=>{
 const key='v5|fixture';
 const assets=Array.from({length:21},(_,i)=>({id:'M'+i}));
 const objects={
  evidence:Array.from({length:22},(_,i)=>({claimId:'E'+i})),
  costs:Array.from({length:11},(_,i)=>({scenarioKey:key,lineId:'C'+i,inCalculatedSubtotal:true,amountUsd:1})),
  assets:assets.map(({id},i)=>({scenarioKey:key,assetId:id,downH:'0',backH:i===0?'722':null}))
 };
 const run=Object.create({
  scenarioKey:key,calculatedCostUsd:11,lateOrders:'0',restoreH:'720',
  servicesRestoredH:'722',productionBackH:'722',backlogClearedH:'902'
 });
 const client=type=>({
  where(){return this;},
  async *asyncIter(){yield* objects[type];},
  async fetchOne(id,options){
   assert.equal(id,key);
   assert.ok(options.$select.includes('productionBackH'));
   assert.ok(options.$select.includes('backlogClearedH'));
   return run;
  }
 });
 const repo=await readV5(client,{
  IrmaV5EvidenceClaim:'evidence',IrmaV5CostLine:'costs',IrmaV5AssetState:'assets',IrmaV5ScenarioRun:'run'
 },{assets});
 const {run:loaded}=await repo.getRunDetails(key);
 assert.equal(loaded.production_back_h,722);
 assert.equal(loaded.services_restored_h,722);
 assert.equal(loaded.backlog_cleared_h,902);
 assert.equal(loaded.late_orders,0);
 assert.equal(loaded.qa_released_h,undefined);
 const states=await repo.getAssetStates(key);
 assert.equal(states[0].down_h,0);
 assert.equal(states[0].back_h,722);
 assert.equal(states[1].back_h,null);
 run.productionBackH=' ';
 await assert.rejects(()=>repo.getRunDetails(key),/invalid numeric value for production_back_h/);
});
