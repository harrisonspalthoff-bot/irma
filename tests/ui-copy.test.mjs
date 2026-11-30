import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createV5SyntheticRepository} from '../src/data/v5Repository.js';
import {configuredRun} from '../src/v5/configuredRun.js';
import {boardProjection} from '../src/v5/boardMetrics.js';
import {POSTURE_IDS} from '../src/v5/posture.js';
import {EXAMPLE_PLANT_INPUTS as initialPlantInputs} from '../src/v5/plantProfiles.js';
import {incidentDescription,listText,secondaryFigures,headlineKpis} from '../src/ui/scenarioPresentation.js';
import {restoreLine} from '../src/ui/trueCostPresentation.js';
import {semanticForState,SEMANTIC_STYLE,legendEntries} from '../src/scene/assetSemantics.js';
import {HISTORICAL_CASES,historicalHeadlineCards} from '../src/v5/historicalCases.js';

const repo=createV5SyntheticRepository();
async function outage(path,plant=initialPlantInputs){
 const profile=await repo.getProfile(Object.fromEntries(POSTURE_IDS.map(k=>[k,false])));
 const board=boardProjection(profile,path,null,repo.levels);
 return configuredRun({assets:repo.assets,dependencies:repo.dependencies,levels:repo.levels,pathId:path,level:board.outcome.blast_radius_level,band:board.outcome.band_id,plant,scenarioKey:board.floorRunKey,timing:'outage'});
}
const describe=(path,states,businessItAffected=null)=>incidentDescription({pathId:path,assets:repo.assets,states,semanticOf:semanticForState,businessItAffected});

test('incident text names exactly the assets the floor draws as down',async()=>{
 for(const path of ['IT_ONLY','IT_TO_OT','OT_SEVERE']){
  const run=await outage(path);
  const text=describe(path,run.floorStates);
  const byId=new Map(repo.assets.map(a=>[a.id,a]));
  for(const row of run.floorStates){
   const a=byId.get(row.asset_id);const sem=semanticForState(row.state);
   const name=a.kind==='ot_controller'?a.label:a.short;
   if(sem==='direct'||sem==='damaged')assert.ok(text.includes(name),path+' omits '+name);
   else if(a.kind!=='machine')assert.ok(!new RegExp('Down:[^.]*\\b'+name.replace(/[()]/g,'\\$&')+'\\b').test(text),path+' lists '+name+' as down');
  }
 }
});

test('IT only does not say sign-in goes down and explains why machines stop',async()=>{
 const run=await outage('IT_ONLY');
 const text=describe('IT_ONLY',run.floorStates,run.businessItAffected);
 assert.ok(!/sign-in/i.test(text));
 assert.match(text,/Machines are not compromised; they stop for lack of the ERP order feed once released work runs out\./);
 assert.match(text,/Shipping waits for ERP\./);
});

test('IT to OT names each plant service the machines lack and the isolation',async()=>{
 const run=await outage('IT_TO_OT');
 const text=describe('IT_TO_OT',run.floorStates,run.businessItAffected);
 assert.match(text,/they stop for lack of the ERP order feed, job release \(MES\), verified CNC programs \(DNC\), and inspection records \(QMS\), with the plant isolated from the office network\./);
});

test('OT: business IT and shipping keep running, controller recommissioned, machines wait for DNC and isolation',async()=>{
 const run=await outage('OT_SEVERE');
 assert.equal(run.businessItAffected,false);
 const text=describe('OT_SEVERE',run.floorStates,run.businessItAffected);
 assert.match(text,/Business IT and shipping keep running\./);
 assert.match(text,/robot cell controller must be reloaded and recommissioned/);
 assert.match(text,/Other machines are not compromised; they stop for lack of verified CNC programs \(DNC\), with the plant isolated from the office network\./);
 assert.ok(!/released or shipped|ERP/.test(text));
});

test('recovery duration is labeled as plant systems declared clean for OT only',()=>{
 assert.equal(restoreLine('OT_SEVERE',720),'Plant systems clean in 30 days');
 assert.equal(restoreLine('IT_TO_OT',168),'IT back in 7 days');
 assert.equal(restoreLine('IT_ONLY',134.4),'IT back in 5.6 days');
});

test('Oxford-comma list',()=>{
 assert.equal(listText(['A']),'A');assert.equal(listText(['A','B']),'A and B');assert.equal(listText(['A','B','C']),'A, B, and C');
});

test('legend swatches use the same colors as the tiles',()=>{
 const entries=legendEntries(['direct','constrained']);
 assert.deepEqual(entries.map(e=>e.id),['direct','constrained','contained','rerouted','available']);
 for(const e of entries)assert.equal(e.color,SEMANTIC_STYLE[e.id].color);
 assert.equal(SEMANTIC_STYLE.constrained.label,'Blocked by a dependency');
 assert.ok(legendEntries(['damaged']).some(e=>e.id==='damaged'));
});

test('already-behind wording follows baselineAlreadyBehind, and profit delayed reads contributionDelayedUsd',async()=>{
 const plant={...initialPlantInputs,orders:50};
 const run=await outage('IT_TO_OT',plant);
 assert.equal(run.baselineAlreadyBehind,true);
 const normal=headlineKpis(run,plant).find(k=>k.id==='normal');
 if(normal.value==='Does not recover')assert.match(normal.detail,/already behind demand before the incident/);
 const normalRun=await outage('IT_TO_OT');
 assert.equal(normalRun.baselineAlreadyBehind,false);
 assert.ok(!/already behind/.test(headlineKpis(normalRun,initialPlantInputs).map(k=>k.detail).join(' ')));
 const fake={...normalRun,queueCannotClear:true,baselineAlreadyBehind:false,detail:{...normalRun.detail,fullQueueClearDay:null}};
 assert.ok(!/already behind/.test(headlineKpis(fake,initialPlantInputs).find(k=>k.id==='normal').detail));
 const delayed=secondaryFigures(run,plant).find(r=>r.id==='delayed');
 assert.equal(delayed.value,'$'+Math.round(run.contributionDelayedUsd).toLocaleString('en-US'));
 if(run.lostContributionUsd>0)assert.match(delayed.note,/Excludes the profit lost below/);
});

test('every Boston Scientific headline card links to an SEC filing or a stated issuer source',()=>{
 const bsx=HISTORICAL_CASES.find(c=>c.id==='boston-scientific-2026');
 for(const card of historicalHeadlineCards(bsx))assert.ok(!card.url.startsWith('https://news.bostonscientific.com/update-on-recent-cybersecurity-incident'),card.metric);
 assert.ok(!bsx.reportedCards.some(c=>c.url==='https://news.bostonscientific.com/update-on-recent-cybersecurity-incident'));
});

test('OT early warning: only the machines served by the controller stop',async()=>{
 const profile=await repo.getProfile(Object.fromEntries(POSTURE_IDS.map(k=>[k,false])));
 const board=boardProjection(profile,'OT_SEVERE',null,repo.levels);
 const run=configuredRun({assets:repo.assets,dependencies:repo.dependencies,levels:repo.levels,pathId:'OT_SEVERE',level:board.outcome.blast_radius_level,band:board.outcome.band_id,plant:initialPlantInputs,scenarioKey:board.floorRunKey,timing:'early'});
 const text=describe('OT_SEVERE',run.floorStates,run.businessItAffected);
 assert.match(text,/5-axis A and 5-axis B stop until it returns; the other machines keep running\./);
 assert.ok(!/released or shipped/.test(text));
});
