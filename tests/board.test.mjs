import {test} from 'node:test';import assert from 'node:assert/strict';
import {createV5SyntheticRepository} from '../src/data/v5Repository.js';
import {boardProjection} from '../src/v5/boardMetrics.js';
import {POSTURE_IDS,PATHS,BANDS} from '../src/v5/posture.js';
const repo=createV5SyntheticRepository();
const empty=Object.fromEntries(POSTURE_IDS.map(k=>[k,false]));
test('board strip uses exact V5 outcomes, not invented dashboard numbers',async()=>{
 const p=await repo.getProfile(empty),x=boardProjection(p,'IT_TO_OT',null,repo.levels);
 assert.equal(x.outcome.floor_run_key,'v5|5|0|720');
 assert.equal(x.cost.value,'$53,906–$118,817');
 assert.equal(x.orders.value,'23–46');
 assert.equal(x.recovery.value,'338–722 h');
 assert.equal(x.contract.value,'$121,000–$253,000');
 assert.equal(x.fullIncidentCost.value,'Unknown');
 assert.equal(x.directAssetIds.includes('VMC1'),false);
});
test('business IT scenario can delay orders without controller breach claim',async()=>{
 const p=await repo.getProfile(empty),x=boardProjection(p,'IT_ONLY',null,repo.levels);
 assert.equal(x.orders.value,'14–30');
 assert.match(x.narrative.body,/without any claim/);
 assert.equal(x.directAssetIds.includes('VMC1'),false);
});
test('blocked route never displays a fake $0',async()=>{
 const p=await repo.getProfile(Object.fromEntries(POSTURE_IDS.map(k=>[k,true])));
 const x=boardProjection(p,'IT_TO_OT',null,repo.levels);
 assert.equal(x.blocked,true);assert.equal(x.cost.value,'Path blocked');assert.equal(x.recovery.available,false);assert.equal(x.floorRunKey,null);
});
test('beyond three months is explicitly not modeled',async()=>{
 const p=await repo.getProfile(empty),x=boardProjection(p,'OT_SEVERE','BEYOND',repo.levels);
 assert.equal(x.cost.value,'Not modeled');assert.equal(x.orders.available,false);assert.equal(x.floorRunKey,null);
});
test('penalty exposure and subtotal remain distinct fields',async()=>{
 const p=await repo.getProfile(empty),x=boardProjection(p,'OT_SEVERE',null,repo.levels);
 assert.notEqual(x.contract.value,x.cost.value);assert.equal(x.fullIncidentCost.value,'Unknown');
});
test('source band selection preserves exact context',async()=>{
 const p=await repo.getProfile(empty);
 for(const path of PATHS)for(const band of BANDS){const x=boardProjection(p,path,band,repo.levels);assert.equal(x.outcome.band_id,band);assert.equal(x.pathId,path)}
});
test('invalid source input rejected',async()=>{
 const p=await repo.getProfile(empty);assert.throws(()=>boardProjection(p,'INVENTED',null,repo.levels),/Unknown/);assert.throws(()=>boardProjection(p,'IT_ONLY','FIVE_YEAR',repo.levels),/Unknown/);
});
test('switching posture changes selected existing source record',async()=>{
 const a=await repo.getProfile(empty),b=await repo.getProfile({...empty,Q_SEG:true});
 assert.notEqual(boardProjection(a,'IT_TO_OT',null,repo.levels).profileKey,boardProjection(b,'IT_TO_OT',null,repo.levels).profileKey);
});
test('all 12,800 V5 presentations preserve source identity, missingness and cost separation',async()=>{
 for(let mask=0;mask<512;mask++){
  const answers=Object.fromEntries(POSTURE_IDS.map((k,i)=>[k,Boolean(mask&(1<<i))]));
  const profile=await repo.getProfile(answers);
  for(const path of PATHS)for(const band of BANDS){
   const x=boardProjection(profile,path,band,repo.levels);
   assert.equal(x.profileKey,profile.profileKey);
   assert.equal(x.outcome.band_id,band);
   assert.equal(x.fullIncidentCost.available,false);
   if(x.blocked){assert.equal(x.floorRunKey,null);assert.equal(x.cost.available,false)}
   else if(band==='BEYOND'){assert.equal(x.cost.available,false);assert.equal(x.floorRunKey,null)}
   else if(x.outcome.cost_min_usd!=null){assert.equal(x.cost.available,true)}
  }
 }
});
