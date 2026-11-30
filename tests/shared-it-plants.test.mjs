// Plants sharing business IT: plant costs scale with the plant count when the incident
// reaches business IT; outside response is one engagement on the combined revenue; OT-only stays one plant.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {configuredRun} from '../src/v5/configuredRun.js';
import {EXAMPLE_PLANTS,plantProfiles,plantInputGroups,initialPlantInputs} from '../src/v5/plantProfiles.js';
import {trueCost,plantMultiplier,shipLateBreakEven,MAX_SHARED_IT_PLANTS} from '../src/v5/trueCost.js';
import {trueCostRange} from '../src/v5/trueCost.js';
import {trueCostView} from '../src/ui/trueCostPresentation.js';
import {deriveRecoveryRange} from '../src/v5/recoveryRange.js';
import {responseBenchmarkForRevenue,annualRevenueUsd} from '../src/v5/industryBenchmarks.js';

const ref=JSON.parse(fs.readFileSync(new URL('../src/v5/v5_compact_reference.json',import.meta.url),'utf8'));
const LEVEL={IT_ONLY:2,IT_TO_OT:5,OT_SEVERE:6};
const run=(plant,path,band='WEEK',timing='outage')=>configuredRun({assets:ref.assets,dependencies:ref.dependencies,levels:ref.levels,pathId:path,level:LEVEL[path],plant,fallbacks:{},scenarioKey:'sh',band,timing});
const near=(a,b,msg)=>assert.ok(Math.abs(a-b)<=0.05,`${msg} ${a} vs ${b}`);

test('input exists, defaults to one plant, sits outside the eight primary inputs',()=>{
 assert.equal(initialPlantInputs.sharedItPlants,1);
 assert.deepEqual(plantInputGroups.company,['sharedItPlants']);
 assert.ok(!plantInputGroups.plant.includes('sharedItPlants'));
});

test('one plant is identical to the input being absent',()=>{
 const p=plantProfiles.medium.inputs;
 for(const path of Object.keys(LEVEL)){const s=run(p,path);
  const {sharedItPlants,...without}=p;
  assert.equal(trueCost(s,p).trueCostUsd,trueCost(s,without).trueCostUsd,path);}
});

test('plant costs scale by the count; outside response does not, except through the revenue band',()=>{
 for(const key of ['small','medium','large']){
  const one=plantProfiles[key].inputs,three={...one,sharedItPlants:3};
  const s=run(one,'IT_TO_OT');assert.equal(s.businessItAffected,true);
  const a=trueCost(s,one),b=trueCost(s,three);
  assert.equal(b.plants,3);
  for(const id of ['catchup','lost','rebuild','scrap','freight']){
   const ca=a.components.find(c=>c.id===id),cb=b.components.find(c=>c.id===id);
   if(typeof ca.amountUsd==='number')near(cb.amountUsd,ca.amountUsd*3,key+' '+id);
  }
  near(b.idleWagesUsd,a.idleWagesUsd*3,key+' idle');near(b.delayedProfitUsd,a.delayedProfitUsd*3,key+' delayed');
  const bench=responseBenchmarkForRevenue(annualRevenueUsd(one)*3);
  assert.equal(b.components.find(c=>c.id==='response').amountUsd,bench.forensicsUsd,key+' response on combined revenue');
  assert.equal(b.components.find(c=>c.id==='legal').amountUsd,bench.legalUsd,key+' legal on combined revenue');
 }
});

test('OT-only incidents stay at one plant',()=>{
 const p={...plantProfiles.medium.inputs,sharedItPlants:5};
 const s=run(p,'OT_SEVERE');
 if(s.businessItAffected===false){assert.equal(plantMultiplier(s,p),1);assert.equal(trueCost(s,p).trueCostUsd,trueCost(s,{...p,sharedItPlants:1}).trueCostUsd);}
 else assert.fail('OT_SEVERE reached business IT; the OT-only rule needs a different test');
});

test('monotonic in the plant count, capped',()=>{
 const base=plantProfiles.medium.inputs,s=run(base,'IT_TO_OT');let prev=-1;
 for(const n of [1,2,3,5,10,20]){const v=trueCost(s,{...base,sharedItPlants:n}).trueCostUsd;assert.ok(v>prev,`n=${n}`);prev=v;}
 assert.equal(plantMultiplier(s,{sharedItPlants:1000}),MAX_SHARED_IT_PLANTS);
 assert.equal(plantMultiplier(s,{sharedItPlants:-3}),1);
});

test('ship-late path and its break-even scale consistently',()=>{
 const p={...plantProfiles.medium.inputs,sharedItPlants:3};
 const s=run(p,'IT_TO_OT');
 const sl1=run(plantProfiles.medium.inputs,'IT_TO_OT').shipLate;
 assert.ok(s.shipLate.trueCostUsd>=sl1.trueCostUsd,'ship-late never falls with more plants');
 const ot=trueCost(s,p).trueCostUsd,be=shipLateBreakEven(s,ot,p);
 if(typeof be.lostSharePct==='number'){
  const withLoss=s.shipLate.trueCostUsd+s.shipLate.contributionDelayedUsd*3*be.lostSharePct/100;
  assert.ok(Math.abs(withLoss-ot)<=s.shipLate.contributionDelayedUsd*3*0.0005+0.01,`${withLoss} vs ${ot}`);
 }
});

test('the page names the plants and scales late orders',()=>{
 const p={...plantProfiles.medium.inputs,sharedItPlants:3},one=plantProfiles.medium.inputs;
 const t=run(p,'IT_TO_OT','WEEK'),b=run(p,'IT_TO_OT','MONTH');
 const view=trueCostView({range:trueCostRange(t,b,null,p),typicalSummary:t,badSummary:b,recovery:deriveRecoveryRange({pathId:'IT_TO_OT'}),plant:p,pathId:'IT_TO_OT',timing:'outage'});
 const view1=trueCostView({range:trueCostRange(t,b,null,one),typicalSummary:t,badSummary:b,recovery:deriveRecoveryRange({pathId:'IT_TO_OT'}),plant:one,pathId:'IT_TO_OT',timing:'outage'});
 assert.match(view.sentence,/costs these 3 plants about \$/);
 assert.match(view.sentence,/ at each/);
 assert.match(view1.sentence,/costs this plant about \$/);
 const o=view.supporting.find(k=>k.id==='orders'),o1=view1.supporting.find(k=>k.id==='orders');
 assert.equal(Number(o.value.replace(/,/g,'')),Math.round(Number(o1.value.replace(/,/g,''))*3));
 assert.match(view.likelihood,/these 3 plants expect \$/);
});

test('case replay marks business IT in scope, so plants sharing it stop together',()=>{
 const src=fs.readFileSync(new URL('../src/v5/configuredRun.js',import.meta.url),'utf8');
 // Documented cases are IT incidents: the case replay sets businessItAffected from the case path,
 // and nothing later in the result overwrites it.
 assert.match(src,/pathId:pathId\?\?board\?\.pathId\?\?null/);
 assert.match(src,/scopeLadder:'case-replay',businessItAffected:base\.pathId!=='OT_SEVERE'&&base\.pathId!==null/);
 assert.doesNotMatch(src,/scopeLadder:'case-replay',businessItAffected:null/);
});
