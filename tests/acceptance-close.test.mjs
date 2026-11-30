// Acceptance rerun on cb99013 (2026-11-28), minor items a, b, c and e.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {configuredRun} from '../src/v5/configuredRun.js';
import {EXAMPLE_PLANTS as plantProfiles} from '../src/v5/plantProfiles.js';
import {headlineKpis,headlineSentence,horizonCashNote,assumptionRows} from '../src/ui/scenarioPresentation.js';
import {buildCommit} from '../tools/build-stamp.mjs';

const ref=JSON.parse(fs.readFileSync(new URL('../src/v5/v5_compact_reference.json',import.meta.url),'utf8'));
const run=(plant,pathId,level,band,timing)=>configuredRun({assets:ref.assets,dependencies:ref.dependencies,levels:ref.levels,pathId,level,band,timing,plant,fallbacks:{},scenarioKey:'acceptance-close'});
const kpi=(s,plant,id,r=null)=>headlineKpis(s,plant,r).find(k=>k.id===id);

test('(a) back to normal with no orders behind is the day full output returns, not a queue clearing',()=>{
 for(const [preset,band] of [['large','QUARTER'],['medium','WEEK'],['medium','MONTH']]){
  const plant=plantProfiles[preset].inputs;
  const s=run(plant,'OT_SEVERE',6,band,'early');
  assert.ok(s.downtimeHours>0&&s.ordersBehindPeak<=0.01,preset+' '+band+' should stop output with no orders late');
  const day=Math.ceil(s.restartHour/24);
  const normal=kpi(s,plant,'normal');
  assert.equal(normal.value,'Day '+day.toLocaleString('en-US'));
  assert.equal(normal.detail,'Full output returns on this day; no orders fall behind.');
  const sentence=headlineSentence(s,plant);
  assert.ok(sentence.includes('full output from day '+day.toLocaleString('en-US')),sentence);
  assert.ok(!/back to normal on day/.test(sentence));
 }
 // With orders behind, the queue wording stays.
 const plant=plantProfiles.medium.inputs,s=run(plant,'IT_TO_OT',5,'MONTH','outage');
 assert.ok(s.ordersBehindPeak>0);
 assert.match(kpi(s,plant,'normal').detail,/Day the order queue clears/);
 assert.match(headlineSentence(s,plant),/back to normal on day/);
});

test('(b) penalty cap assumption names no raw field and states the 100% default as an assumption',()=>{
 const s=run(plantProfiles.medium.inputs,'IT_TO_OT',5,'MONTH','outage');
 const text=assumptionRows(s).map(a=>[a.label,a.value,a.rationale].join(' ')).join(' ');
 assert.ok(!/penaltyCap|editable as/.test(text));
 const cap=assumptionRows(s).find(a=>a.id==='penalty-cap');
 assert.match(cap.rationale,/capped for each order at 100% of its order value\. The cap is an IRMA assumption/);
});

test('(c) cash card explains the one-year horizon exception only where it applies',()=>{
 // Verifier repro: orders 100, capacity 1,000, 20% catch-up, IT to OT, 90 days.
 const plant={...plantProfiles.medium.inputs,orders:100,capacity:1000,spare:20};
 const during=run(plant,'IT_TO_OT',5,'QUARTER','during'),outage=run(plant,'IT_TO_OT',5,'QUARTER','outage');
 assert.ok(during.incrementalCashUsd>outage.incrementalCashUsd,'repro no longer shows the exception');
 assert.ok(outage.lostContributionUsd>during.lostContributionUsd&&outage.backToNormalElapsedDays===null);
 const cash=kpi(during,plant,'cash',outage);
 assert.match(cash.delta,/^\+/);
 assert.ok(cash.detail.endsWith('New cash is lower with detection at outage because more output is not made up within a year; that output is counted in Profit lost instead of as catch-up overtime.'),cash.detail);
 assert.equal(horizonCashNote(outage,during),horizonCashNote(during,outage),'note does not depend on argument order');
 // Ordinary case: later detection costs more, no note.
 const m=plantProfiles.medium.inputs,md=run(m,'IT_TO_OT',5,'MONTH','during'),mo=run(m,'IT_TO_OT',5,'MONTH','outage');
 assert.equal(horizonCashNote(md,mo),'');
 assert.ok(!/Profit lost/.test(kpi(md,m,'cash',mo).detail));
 assert.equal(horizonCashNote(mo,mo),'');
});

test('(e) version stamp appends -dirty when the build tree has uncommitted changes',()=>{
 const fake=(status,{failStatus=false,sha='cb99013'}={})=>(cmd)=>{
  if(cmd.startsWith('git rev-parse'))return sha+'\n';
  if(failStatus)throw new Error('no status');
  return status;
 };
 assert.equal(buildCommit({exec:fake('')}),'cb99013');
 assert.equal(buildCommit({exec:fake(' M src/ui/buildInfo.ts\n')}),'cb99013-dirty');
 assert.equal(buildCommit({exec:fake('?? notes.txt\n')}),'cb99013-dirty');
 assert.equal(buildCommit({exec:fake('',{failStatus:true})}),'cb99013-dirty');
 assert.equal(buildCommit({exec:()=>{throw new Error('no git')}}),'dev');
 assert.equal(buildCommit({exec:fake('',{sha:''})}),'dev');
});
