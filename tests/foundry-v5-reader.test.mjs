import test from 'node:test';
import assert from 'node:assert/strict';
import layout from '../src/v5/reference_floor.json' with {type:'json'};
import {readV5} from '../src/foundry/readV5.js';
import {BANDS, PATHS, profileKeyFromAnswers} from '../src/v5/posture.js';

const profileKey = profileKeyFromAnswers({});
const scenarioKey = 'v5|2|0|24';
const records = () => ({
 IrmaV5EvidenceClaim: Array.from({length:22}, (_,i)=>({claimId:String(i),$primaryKey:i})),
 IrmaV5PostureProfile: [{profileKey}],
 IrmaV5PathOutcome: PATHS.flatMap(pathId=>BANDS.map(bandId=>({
  profileKey, pathId, bandId, rowKey:pathId+'|'+bandId, floorRunKey:bandId==='BEYOND'?null:scenarioKey
 }))),
 IrmaV5AssetState: layout.assets.map(({id:assetId})=>({assetId,scenarioKey,backH:0})),
 IrmaV5RegulatoryItem: Array.from({length:6},(_,i)=>({scenarioKey,obligationId:String(i),costUsd:null})),
 IrmaV5ScenarioRun: [{scenarioKey,calculatedCostUsd:120,servicesRestoredH:0,productionBackH:null}],
 IrmaV5CostLine: Array.from({length:11},(_,i)=>({
  scenarioKey,lineId:String(i),amountUsd:i===0?120:i===1?450:null,inCalculatedSubtotal:i===0
 }))
});

const connect = (data, deny) => {
 const bind = (name, filter) => ({
  where: next=>bind(name,next),
  fetchOne: async () => data[name][0],
  async *asyncIter() {
   const rows = data[name];
   if (filter) assert.deepEqual(filter, name==='IrmaV5PathOutcome'
    ? {profileKey:{$eq:profileKey}} : {scenarioKey:{$eq:scenarioKey}});
   yield* rows.slice(0,7);
   if (name===deny) throw new Error('403 Forbidden on later page');
   yield* rows.slice(7);
  }
 });
 return readV5(bind,Object.fromEntries(Object.keys(data).map(key=>[key,key])),layout);
};

test('reads exact Foundry children across iterator boundaries and preserves unknown and zero',async()=>{
 const repo=await connect(records());
 assert.equal(repo.mode,'foundry');
 assert.equal(repo.levels.length,0);
 assert.equal(repo.claims.length,22);
 assert.equal((await repo.getProfile({})).outcomes.find(row=>row.band_id==='BEYOND').floor_run_key,null);
 assert.equal((await repo.getAssetStates(scenarioKey))[0].back_h,0);
 assert.equal((await repo.getRegulatoryItems(scenarioKey))[0].cost_usd,null);
 const {run,costs}=await repo.getRunDetails(scenarioKey);
 assert.equal(run.services_restored_h,0);
 assert.equal(run.production_back_h,null);
 assert.equal(run.calculated_cost_usd,costs.filter(row=>row.in_calculated_subtotal).reduce((sum,row)=>sum+row.amount_usd,0));
 assert.equal(costs[1].amount_usd,450);
});

test('propagates a later-page permission denial without partial data or fallback',async()=>{
 const repo=await connect(records(),'IrmaV5PathOutcome');
 await assert.rejects(repo.getProfile({}),/403 Forbidden/);
});

test('rejects missing assets, foreign regulatory rows, and duplicate cost lines',async()=>{
 const data=records();
 data.IrmaV5AssetState.pop();
 data.IrmaV5RegulatoryItem[5].scenarioKey='different-run';
 data.IrmaV5CostLine[10].lineId=data.IrmaV5CostLine[0].lineId;
 const repo=await connect(data);
 await assert.rejects(repo.getAssetStates(scenarioKey),/incomplete result/);
 await assert.rejects(repo.getRegulatoryItems(scenarioKey),/foreign scenario|mismatch/);
 await assert.rejects(repo.getRunDetails(scenarioKey),/duplicate identity/);
});

test('rejects a full-size path response that repeats a path and band',async()=>{
 const data=records();
 data.IrmaV5PathOutcome[0].bandId='WEEK';
 const repo=await connect(data);
 await assert.rejects(repo.getProfile({}),/invalid path and recovery band matrix/);
});

test('rejects cross-scenario asset rows even when array length and asset IDs appear complete',async()=>{
 const data=records();
 data.IrmaV5AssetState[4].scenarioKey='v5|other-run';
 const repo=await connect(data);
 await assert.rejects(repo.getAssetStates(scenarioKey),/foreign scenario/);
});

test('only a true generated V5 Order Impact type enables native order rows; no synthetic fallback',async()=>{
 const unavailable=await connect(records());
 assert.equal(unavailable.getOrderExamples,undefined);
 const data=records();
 data.IrmaV5OrderImpact=Array.from({length:119},(_,i)=>({
  scenarioKey,orderId:'O'+String(i+1).padStart(3,'0'),
  customer:'Reference Prime',dueH:48,baselineShipH:48,
  shipH:i<30?72:48,status:i<30?'LATE':'ON_TIME',shipDelayH:i<30?24:0,daysLate:i<30?1:0,
  valueUsd:1000,penaltyStatus:null
 }));
 const native=await connect(data);
 const result=await native.getOrderExamples(scenarioKey);
 assert.equal(result.totalOrders,119);
 assert.equal(result.lateOrders,30);
 assert.equal(result.rows.length,8);
 assert.equal(result.allRows.length,119);
 assert.equal(result.mode,'foundry-native-reference-orders');
 data.IrmaV5OrderImpact[118].scenarioKey='other-run';
 const bad=await connect(data);
 await assert.rejects(bad.getOrderExamples(scenarioKey),/foreign scenario/);
});

test('rejects a complete but unreconciled cost result',async()=>{
 const data=records();
 data.IrmaV5CostLine[0].amountUsd=80;
 const repo=await connect(data);
 await assert.rejects(repo.getRunDetails(scenarioKey),/subtotal does not reconcile/);
});

test('converts long path-outcome fields that OSDK returns as strings',async()=>{
 // 0.15.0 and 0.16.0 live: blast_radius_level arrived as "2" and the model
 // rejected the path ("The selected path has no blast-radius level").
 const data=records();
 data.IrmaV5PathOutcome.forEach(row=>Object.assign(row,{blastRadiusLevel:'2',lateOrdersMin:'0',lateOrdersMax:'46',productionBackMinH:'338'}));
 const outcomes=(await (await connect(data)).getProfile({})).outcomes;
 assert.equal(outcomes[0].blast_radius_level,2);
 assert.equal(outcomes[0].late_orders_max,46);
 assert.equal(outcomes[0].late_orders_min,0);
 assert.equal(outcomes[0].production_back_min_h,338);
 assert.equal(outcomes[0].production_back_max_h??null,null);
});
