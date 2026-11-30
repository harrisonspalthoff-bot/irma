import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createV5SyntheticRepository} from '../src/data/v5Repository.js';
import {configuredRun} from '../src/v5/configuredRun.js';
import {boardProjection} from '../src/v5/boardMetrics.js';
import {POSTURE_IDS} from '../src/v5/posture.js';
import {EXAMPLE_PLANT_INPUTS as initialPlantInputs} from '../src/v5/plantProfiles.js';
import {RANSOMWARE_RECOVERY_SURVEY} from '../src/v5/publicCalibrationEvidence.js';
import {TIMING_ORDER,headlineSentence,headlineKpis,secondaryFigures,backlogSeries,metricsFor,cumulativeWithin,assumptionRows,backToNormalDay} from '../src/ui/scenarioPresentation.js';

const repo=createV5SyntheticRepository();
async function runs(path,{prepared=false,plant=initialPlantInputs}={}){
 const profile=await repo.getProfile(Object.fromEntries(POSTURE_IDS.map(k=>[k,prepared])));
 const board=boardProjection(profile,path,null,repo.levels);
 const base={assets:repo.assets,dependencies:repo.dependencies,levels:repo.levels,pathId:path,level:board.outcome.blast_radius_level,band:board.outcome.band_id,plant,scenarioKey:board.floorRunKey};
 return {board,summaries:Object.fromEntries(TIMING_ORDER.map(t=>[t,configuredRun({...base,timing:t})]))};
}

test('sentence and KPIs state the same numbers from one summary',async()=>{
 const {summaries}=await runs('IT_TO_OT');
 const s=summaries.outage;
 const kpis=headlineKpis(s,initialPlantInputs,summaries.outage);
 const sentence=headlineSentence(s,initialPlantInputs,{comparison:summaries});
 assert.equal(kpis.length,4);
 for(const k of kpis.filter(k=>k.id!=='normal'))assert.ok(sentence.includes(k.value.replace('Day ','')),k.id+' value missing from sentence: '+k.value);
 assert.ok(sentence.startsWith('Detected at outage: production down'));
 assert.match(sentence,/Detecting during disruption cuts downtime by/);
 assert.ok(kpis.every(k=>k.delta===null),'no deltas at outage');
});

test('the four timings give four different KPI sets with deltas against at outage (IT to OT)',async()=>{
 const {summaries}=await runs('IT_TO_OT');
 const sets=TIMING_ORDER.map(t=>headlineKpis(summaries[t],initialPlantInputs,summaries.outage));
 assert.equal(new Set(sets.map(k=>k.map(x=>x.value).join('|'))).size,4);
 for(const [i,t] of TIMING_ORDER.entries())if(t!=='outage')assert.ok(sets[i].some(k=>k.delta&&k.delta!=='Same as at outage'),t);
 assert.match(sets[0].find(k=>k.id==='down').delta,/^−/);
 assert.match(sets[3].find(k=>k.id==='down').delta,/^\+/);
});

test('incident types differ on the front page',async()=>{
 const values=[];
 for(const path of ['IT_ONLY','IT_TO_OT','OT_SEVERE']){const {summaries}=await runs(path);values.push(headlineKpis(summaries.outage,initialPlantInputs).map(k=>k.value).join('|'));}
 assert.equal(new Set(values).size,3);
});

test('no-impact and blocked states explain themselves once, with no placeholder words',async()=>{
 const {summaries}=await runs('IT_ONLY');
 const none=headlineSentence(summaries.early,initialPlantInputs,{comparison:summaries});
 assert.match(none,/^Detected with early warning: no production or delivery impact\./);
 assert.equal((none.match(/no production or delivery impact/gi)||[]).length,1);
 const blocked=headlineSentence(null,initialPlantInputs,{blocked:true});
 assert.match(blocked,/Plant readiness/);
 for(const text of [none,blocked])assert.doesNotMatch(text,/Unknown|Not supplied|v5\||Q_[A-Z]/);
});

test('prepared readiness keeps an explained, non-blank result on the default path',async()=>{
 const {summaries}=await runs('IT_ONLY',{prepared:true});
 const s=summaries.outage;
 assert.equal(s.state,'shipping-only');
 assert.ok(headlineSentence(s,initialPlantInputs,{comparison:summaries}).length>20);
 assert.equal(headlineKpis(s,initialPlantInputs).length,4);
});

test('secondary figures are never new cash; penalties are labeled opt-in and state the per-order cap',async()=>{
 const plant={...initialPlantInputs,penaltyPerOrderDay:50};
 const {summaries}=await runs('IT_TO_OT',{plant});
 const rows=secondaryFigures(summaries.outage,plant);
 assert.deepEqual(rows.map(r=>r.id),['idle','delayed','lost','penalty']);
 const penalty=rows.find(r=>r.id==='penalty');
 assert.match(penalty.note,/capped at \$1,000 per order \(100% of order value\)\./);
 const s0=summaries.outage;
 if(s0.penaltyCapBinding)assert.ok(penalty.note.includes('without it the exposure would be '+'$'+Math.round(s0.penaltyExposureUncappedUsd).toLocaleString('en-US')));
 else assert.ok(!/without it/.test(penalty.note));
 assert.ok(!/uncapped/i.test(penalty.note));
 const delayed=rows.find(r=>r.id==='delayed');
 assert.equal(delayed.value,'$'+Math.round(s0.contributionDelayedUsd).toLocaleString('en-US'));
 const noValue={...plant,orderValue:0};
 assert.match(secondaryFigures((await runs('IT_TO_OT',{plant:noValue})).summaries.outage,noValue).find(r=>r.id==='penalty').note,/no per-order cap because no order value is set/);
 assert.match(rows.find(r=>r.id==='penalty').note,/\$50 per late order per day/);
 const off=secondaryFigures(summaries.outage,initialPlantInputs).find(r=>r.id==='penalty');
 assert.equal(off.value,'Off');
});

test('backlog series peak matches the orders-late KPI and back to normal is the clearing day',async()=>{
 const {summaries}=await runs('IT_TO_OT');
 for(const t of TIMING_ORDER){
  const s=summaries[t];
  const peak=Math.max(0,...backlogSeries(s,initialPlantInputs).map(p=>p.orders));
  assert.equal(Math.round(peak),metricsFor(s,initialPlantInputs).ordersLate,t);
  const day=backToNormalDay(s);
  const series=backlogSeries(s,initialPlantInputs);
  assert.ok(series.filter(p=>p.day>=day).every(p=>p.orders<=0.01),t+' backlog left after back-to-normal day');
 }
});

test('survey context is computed from the published bins',()=>{
 assert.equal(cumulativeWithin(RANSOMWARE_RECOVERY_SURVEY,7),58);
});

test('assumptions carry basis and rationale, without the internal symbol R',async()=>{
 const {summaries}=await runs('IT_TO_OT');
 const rows=assumptionRows(summaries.outage);
 assert.ok(rows.length>=10);
 for(const r of rows){assert.ok(r.basis&&r.rationale,r.id);if(r.value)assert.doesNotMatch(r.value,/\bR\b/);}
});
