import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {profileForAsset} from '../src/v5/assetProfile.js';
import fixture from '../src/v5/v5_compact_reference.json' with {type:'json'};
const pick=(id)=>fixture.assets.find(a=>a.id===id);
const machine=pick('VMC1');
const controller=pick('PLC_R');

test('real plant fixture carries no invented manufacturer/model/firmware',()=>{
 const p=profileForAsset(machine,null,fixture.dependencies);
 assert.equal(p.id,'VMC1');
 for(const name of ['Manufacturer','Model','Serial / asset tag','Controller / firmware','Rated capacity / cycle'])assert.equal(p.specs.find(x=>x.label===name)?.value,null);
 assert.equal(p.status,'State not established');
});
test('model state and cause are separate from equipment cyber compromise',()=>{
 const p=profileForAsset(machine,{asset_id:'VMC1',state:'BLOCKED',affected:true,why:'No DNC program delivery',down_h:24,back_h:48},fixture.dependencies);
 assert.equal(p.status,'Work blocked');assert.equal(p.tone,'constrained');
 assert.match(p.explanation,/not established as compromised/);
 assert.equal(p.downHour,24);assert.equal(p.backHour,48);
});
test('running alternate is not falsely shown failed',()=>{
 const p=profileForAsset(machine,{asset_id:'VMC1',state:'ALTERNATE',affected:false,why:'Alternate available'},fixture.dependencies);
 assert.equal(p.tone,'rerouted');assert.match(p.status,/Running via alternate/);
});
test('template-only declared direct failure is not a real hacked machine',()=>{
 const p=profileForAsset(controller,null,fixture.dependencies,{declaredDown:true});
 assert.equal(p.tone,'direct');assert.match(p.explanation,/not proof that the asset was hacked/);
});
test('when path blocked, show unknown, not outage',()=>{
 const p=profileForAsset(machine,null,fixture.dependencies,{declaredDown:true,pathBlocked:true});
 assert.equal(p.tone,'unknown');
});
test('dependency trace keeps exact source keys and qualifications',()=>{
 const p=profileForAsset(pick('MES'),null,fixture.dependencies);
 assert(p.dependencies.requires.some(x=>x.id==='IDP'));
 assert(p.dependencies.serves.some(x=>x.id==='NEW_JOB_RELEASE'));
 assert(p.dependencies.requires.every(x=>x.basis.includes('TEMPLATE_ASSUMPTION')));
});
test('absence of dependencies is unknown and not classified as independent',()=>{
 const p=profileForAsset(machine,null,fixture.dependencies);
 assert.equal(p.dependencies.requires.length,0);assert.equal(p.dependencies.serves.length,0);
});
test('site-provided specs may appear only when supplied, never guessed',()=>{
 const p=profileForAsset({...machine,specs:{manufacturer:'OEM-REVIEWED',model:'MODEL-REVIEWED',firmware:'FW-REVIEWED'}},null,fixture.dependencies);
 assert.equal(p.specs.find(x=>x.label==='Model').value,'MODEL-REVIEWED');
 assert.equal(p.specs.find(x=>x.label==='Rated capacity / cycle').value,null);
});
test('mixed state keys are rejected',()=>{
 assert.throws(()=>profileForAsset(machine,{asset_id:'HMC2',state:'DAMAGED'},fixture.dependencies),/identity mismatch/);
});
test('recovery hour zero survives unlike unknown',()=>{
 const p=profileForAsset(machine,{asset_id:'VMC1',state:'OK',down_h:0,back_h:0},fixture.dependencies);
 assert.equal(p.downHour,0);assert.equal(p.backHour,0);
});
test('source is an on-demand drawer rather than a persistent card',()=>{
 const ui=fs.readFileSync(new URL('../src/ui/Drawers.tsx',import.meta.url),'utf8');
 const hook=fs.readFileSync(new URL('../src/ui/useScenario.ts',import.meta.url),'utf8');
 const floor=fs.readFileSync(new URL('../src/ui/FloorPanel.tsx',import.meta.url),'utf8');
 assert.match(hook,/\[drawer,setDrawer\]=useState<DrawerTab\|null>\(null\)/);
 assert.match(ui,/irma-detail-backdrop/);
 assert.match(ui,/role="dialog" aria-modal="true"/);
 assert.match(ui,/onClick=\{onClose\}/);
 assert.match(ui,/if\(e.key==='Escape'\)/);
 assert.doesNotMatch(ui,/AssetPreview|V5Floor/);
 assert.match(floor,/Find asset/);
 assert.equal(fs.existsSync(new URL('../src/scene/AssetPreview.tsx',import.meta.url)),false);
 assert.doesNotMatch(ui,/className="board-inspector"/);
 assert.doesNotMatch(ui,/className="inspector-nav"/);
});

test('synthetic repository exposes exactly the original V5 typed dependencies',async()=>{
 const {createV5SyntheticRepository}=await import('../src/data/v5Repository.js');
 const r=createV5SyntheticRepository();assert.equal(r.dependencies.length,fixture.dependencies.length);
 assert(r.dependencies.some(e=>e.consumer==='MES'&&e.provider==='IDP'));
});
test('live repository can supply exact dependency graph but never imports synthetic edges',async()=>{
 const {createV5RunRepository}=await import('../src/data/v5NativeRepository.js');
 const mk=(dependencies)=>createV5RunRepository({getProfile:async()=>null,getPathOutcomes:async()=>[],getAssetStates:async()=>null,assets:fixture.assets,questions:[],levels:[],claims:[],dependencies});
 assert.equal(mk([]).dependencies.length,0);
 assert.deepEqual(mk(fixture.dependencies).dependencies,fixture.dependencies);
 assert.throws(()=>mk([{consumer:'MES',provider:'IDP'}]),/typed source edges/);
});
