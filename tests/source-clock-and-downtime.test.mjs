import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {referenceMachineDowntime} from '../src/v5/downtimePresentation.js';
import {restorationInputFromKey,sourceBandMismatch,RESTORE_INPUTS_BY_BAND} from '../src/v5/referenceEndpoint.js';
const require=createRequire(import.meta.url);
const source=require('../src/v5/v5_compact_reference.json');
test('worst affected reference machine scheduled hours never sum all machine downtime',()=>{
 const key='v5|5|0|720';
 const states=source.assets.map(a=>({scenario_key:key,asset_id:a.id,down_h:a.kind==='machine'&&a.id==='VMC1'?338:0}));
 const x=referenceMachineDowntime({assets:source.assets,assetStates:states,scenarioKey:key});
 assert.equal(x.assetId,'VMC1');
 assert.equal(x.hours,338);
 assert.equal(referenceMachineDowntime({assets:source.assets,assetStates:states.slice(0,-1),scenarioKey:key}),null);
 assert.equal(referenceMachineDowntime({assets:source.assets,assetStates:states.map(r=>({...r,scenario_key:'wrong'})),scenarioKey:key}),null);
 assert.equal(referenceMachineDowntime({assets:source.assets,assetStates:states.map(r=>r.asset_id==='VMC1'?{...r,down_h:null}:r),scenarioKey:key}),null);
});
test('every selected source restoration point matches its labeled source bracket',()=>{
 const index=source.columns.indexOf('floor_run_key');
 let matches=0;
 for(const rows of source.outcomes)for(let i=0;i<rows.length;i++){
  const key=rows[i][index],band=source.bands[i%source.bands.length];
  if(key===null){assert.equal(band,'BEYOND');continue;}
  const parsed=restorationInputFromKey(key);
  assert.ok(parsed,key);
  assert.ok(RESTORE_INPUTS_BY_BAND[band].includes(parsed.restoreHours),key);
  assert.equal(sourceBandMismatch(key,band),false);
  matches++;
 }
 assert.equal(matches,10240);
 assert.equal(sourceBandMismatch('v5|5|0|720','WEEK'),true);
});
