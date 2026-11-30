import {test} from 'node:test';import assert from 'node:assert/strict';
import {semanticForState,shouldHighlight} from '../src/scene/assetSemantics.js';
import {createV5SyntheticRepository} from '../src/data/v5Repository.js';
test('all eight backend state labels have explicit, defensible visual behavior',()=>{
 const expected={DIRECT:'direct',DAMAGED:'damaged',CONTAINED:'contained',BLOCKED:'constrained',DEPENDENT:'constrained',STOPPED:'constrained',ALTERNATE:'rerouted',OK:'available'};
 for(const [source,semantic] of Object.entries(expected))assert.equal(semanticForState(source),semantic);
 assert.equal(semanticForState('DID_NOT_EXIST'),'unknown');
 assert.equal(semanticForState(null),'unknown');
 assert.equal(shouldHighlight('available'),false);
 assert.equal(shouldHighlight('rerouted'),true);
 assert.equal(shouldHighlight('unknown'),false);
});
test('source scenario asset rows and regulatory scope are exact and complete',async()=>{
 const repo=createV5SyntheticRepository();const key='v5|5|0|720';
 const rows=await repo.getAssetStates(key);assert.equal(rows.length,21);assert.equal(new Set(rows.map(r=>r.asset_id)).size,21);
 assert.ok(rows.some(r=>r.state==='DIRECT'));
 assert.ok(rows.some(r=>r.state==='BLOCKED'||r.state==='DEPENDENT'||r.state==='STOPPED'));
 const reg=await repo.getRegulatoryItems(key);assert.equal(reg.length,6);assert.ok(reg.every(x=>x.scenario_key===key&&x.cost_usd===null));
 assert.equal(await repo.getRegulatoryItems('made_up_key'),null);
});
