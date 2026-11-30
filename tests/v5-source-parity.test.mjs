import {test} from 'node:test';import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const src=require('../src/v5/v5_compact_reference.json');
const cents=(v)=>Math.round(Number(v)*100);
test('V5 backend source and dataset identities preserved',()=>{
 assert.equal(src.sourceSha256,'a5dec82f591bf677bb176f1736d567bc63bf6d3ef181e39068b1d65493039f67');
 assert.equal(src.sourceManifestDigests.v5_evidence_claim[0],22);
 assert.equal(src.sourceManifestDigests.v5_asset_state[0],14112);
 assert.equal(src.sourceManifestDigests.v5_regulatory_item[0],4032);
 assert.equal(Object.keys(src.regulatoryByScenario).length,672);
 assert.equal(Object.keys(src.assetStatesByScenario).length,672);
 assert.equal(src.claims.length,22);
});
test('all 672 run child groups are exact cardinality and regulation is unpriced',()=>{
 for(const [key,rows] of Object.entries(src.assetStatesByScenario)){
  assert.equal(rows.length,21,key);assert.equal(new Set(rows.map(x=>x[0])).size,21,key);
 }
 for(const [key,rows] of Object.entries(src.regulatoryByScenario)){
  assert.equal(rows.length,6,key);assert.equal(new Set(rows.map(x=>x[0])).size,6,key);
  for(const row of rows)assert.equal(row[src.regulatoryColumns.indexOf('cost_usd')],null,key);
 }
});
test('V5 breakdown never adds conditional contract exposure and subtotal components reconcile within a cent',()=>{
 const cols=src.columns;
 for(const profile of src.outcomes)for(const row of profile){
  const get=name=>row[cols.indexOf(name)];
  if(get('slow_end_total_usd')==null)continue;
  const sum=['slow_end_restore_usd','slow_end_idle_usd','slow_end_overtime_usd','slow_end_repair_scrap_usd','slow_end_cash_timing_usd'].reduce((a,k)=>a+Number(get(k)||0),0);
  assert.ok(Math.abs(cents(sum)-cents(get('slow_end_total_usd')))<=1,`${get('row_key')}: ${sum} != ${get('slow_end_total_usd')}`);
  assert.ok(!Number.isNaN(Number(get('penalty_exposure_max_usd'))));
 }
});
