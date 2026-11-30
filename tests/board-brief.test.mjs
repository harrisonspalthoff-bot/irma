import test from 'node:test';
import assert from 'node:assert/strict';
import {createBoardBrief} from '../src/v5/boardBrief.js';
test('board brief preserves modeled cost and conditional exposure without summing',()=>{
 const board={profileKey:'p',floorRunKey:'r',cost:{value:'$4–$8'},orders:{value:'3–5'},contract:{value:'$50–$90'}};
 const report=createBoardBrief({incidentId:'business-ransomware',board,production:{value:'1–7 days',detail:'reference'},assetStates:[{state:'DIRECT'},{state:'OK'},{state:'DEPENDENT'}],sourceMode:'synthetic'});
 assert.equal(report.fullIncidentCost,'Unknown');
 assert.equal(report.cost,'$4–$8');
 assert.match(report.conditionalContracts,/Not established/);
 assert.match(report.exclusions,/NOT added/);
 assert.match(report.assetStatus,/2 scenario-matched/);
 assert.ok(report.sources.some(x=>x.url.includes('attack.mitre.org')));
});
test('unavailable assets and hypothetical damage are disclosed, not silently inferred',()=>{
 const a=createBoardBrief({incidentId:null,board:{blocked:true,cost:{value:'Path blocked'}},production:null,assetStates:null,sourceMode:'foundry'});
 assert.match(a.assetStatus,/not loaded/);
 assert.equal(a.sources.length,0);
 assert.equal(a.cost,'Path blocked');
 assert.match(a.scenarioBasis,/stipulated/);
 assert.throws(()=>createBoardBrief({board:null}),/required/);
});
