import test from 'node:test';
import assert from 'node:assert/strict';
import {compareResponseScenarios,examplePlant,responseCases} from '../src/v5/responseScenario.js';
import {productionHeadline} from '../src/v5/boardPresentation.js';

test('one schedule and queue produce three different operational outcomes',()=>{
 const cases=compareResponseScenarios(examplePlant,responseCases);
 assert.deepEqual(cases.map(r=>[r.restartHour,r.lateOrders,r.operatingCost]),[[null,1,1000],[4,4,2720],[24,8,8440]]);
 assert.deepEqual(cases[0].outputs.map(r=>r.dueHour),cases[2].outputs.map(r=>r.dueHour));
});
test('plant inventory and rates feed the relevant outputs',()=>{
 const original=compareResponseScenarios(examplePlant,responseCases);
 const changed=compareResponseScenarios({...examplePlant,inventory:320,idleCostPerHour:0},responseCases);
 assert.ok(changed[2].lateOrders<original[2].lateOrders);
 assert.equal(changed[2].operatingCost,7000);
 assert.throws(()=>compareResponseScenarios({...examplePlant,shiftHours:''},responseCases),/required/);
});
test('missing exact run must not present a wide cohort range as a restart',()=>{
 const board={outcome:{production_back_min_h:24,production_back_max_h:84},recovery:{available:true}};
 assert.equal(productionHeadline(board,{scenario_key:'run',production_back_h:null},'run').value,'No reference run');
});
