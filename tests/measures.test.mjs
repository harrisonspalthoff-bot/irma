// Protective measures ranked by avoided cost. Each row is a rerun of the same model.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {configuredRun} from '../src/v5/configuredRun.js';
import {plantProfiles} from '../src/v5/plantProfiles.js';
import {trueCost} from '../src/v5/trueCost.js';
import {rankMeasures,SEGMENTATION_LEVEL} from '../src/v5/measures.js';

const ref=JSON.parse(fs.readFileSync(new URL('../src/v5/v5_compact_reference.json',import.meta.url),'utf8'));
const LEVEL={IT_ONLY:2,IT_TO_OT:5,OT_SEVERE:6};
const args=(path,plant,fallbacks={})=>({assets:ref.assets,dependencies:ref.dependencies,levels:ref.levels,pathId:path,level:LEVEL[path],plant,fallbacks,scenarioKey:'m'});
const rank=(path,timing='outage',fallbacks={},plant=plantProfiles.medium.inputs)=>{const a=args(path,plant,fallbacks);const s=configuredRun({...a,band:'WEEK',timing});return {s,r:rankMeasures({runArgs:a,band:'WEEK',timing,plant,summary:s,speedAvoidedUsd:5000,speedPct:20})};};

test('sorted by avoided cost, every row a number',()=>{
 for(const path of Object.keys(LEVEL))for(const timing of ['during','outage','later']){
  const {r}=rank(path,timing);
  for(let i=1;i<r.rows.length;i++)assert.ok(r.rows[i-1].avoidedUsd>=r.rows[i].avoidedUsd,`${path} ${timing} order`);
  assert.ok(r.rows.every(x=>typeof x.avoidedUsd==='number'));
 }
});

test('segmentation only for IT to OT, equal to the level-3 rerun',()=>{
 assert.ok(!rank('IT_ONLY').r.rows.some(x=>x.id==='segmentation'));
 assert.ok(!rank('OT_SEVERE').r.rows.some(x=>x.id==='segmentation'));
 const plant=plantProfiles.medium.inputs,a=args('IT_TO_OT',plant);
 const {s,r}=rank('IT_TO_OT');
 const seg=r.rows.find(x=>x.id==='segmentation');
 const alt=configuredRun({...a,level:SEGMENTATION_LEVEL,band:'WEEK',timing:'outage'});
 assert.ok(Math.abs(seg.avoidedUsd-(trueCost(s,plant).trueCostUsd-trueCost(alt,plant).trueCostUsd))<0.02);
 assert.ok(seg.avoidedUsd>0);
});

test('fallbacks already in place are not offered; all-fallbacks row needs two or more missing',()=>{
 const {r}=rank('IT_TO_OT','outage',{paper:true,resident:true,independentQa:true});
 assert.ok(!r.rows.some(x=>['paper','resident','independentQa','allFallbacks'].includes(x.id)));
 assert.ok(r.rows.some(x=>x.id==='manualShipping'));
 assert.ok(rank('IT_TO_OT').r.rows.some(x=>x.id==='allFallbacks'));
});

test('restoration row mirrors the speed value; earlier row mirrors earlier containment; insurance never ranked',()=>{
 const {r}=rank('IT_TO_OT');
 assert.equal(r.rows.find(x=>x.id==='restore').avoidedUsd,5000);
 assert.ok(r.rows.some(x=>x.id==='earlier'));
 assert.ok(!rank('IT_TO_OT','early').r.rows.some(x=>x.id==='earlier'));
 assert.ok(!r.rows.some(x=>/insurance/i.test(x.label)));
 assert.match(r.insurance,/does not avoid it/);
});

test('no product names, no em dashes, measure costs never assumed',()=>{
 const src=fs.readFileSync(new URL('../src/v5/measures.js',import.meta.url),'utf8');
 assert.doesNotMatch(src,/atlas|—/i);
 for(const path of Object.keys(LEVEL))for(const x of rank(path).r.rows)assert.ok(!('costUsd' in x));
});
