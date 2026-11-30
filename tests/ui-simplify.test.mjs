// The simplified answer page shows one case at a time; these checks keep its per-case figures
// tied to the same trueCostView the board brief copies, and keep the page free of the old noise.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {configuredRun} from '../src/v5/configuredRun.js';
import {EXAMPLE_PLANTS} from '../src/v5/plantProfiles.js';
import {deriveRecoveryRange} from '../src/v5/recoveryRange.js';
import {trueCostRange} from '../src/v5/trueCost.js';
import {briefTrueCost} from '../src/v5/boardBrief.js';
import {trueCostView,shipLateLine} from '../src/ui/trueCostPresentation.js';

const ref=JSON.parse(fs.readFileSync(new URL('../src/v5/v5_compact_reference.json',import.meta.url),'utf8'));
const medium=EXAMPLE_PLANTS.medium.inputs;
const run=(band,timing='outage')=>configuredRun({assets:ref.assets,dependencies:ref.dependencies,levels:ref.levels,pathId:'IT_TO_OT',level:5,plant:medium,fallbacks:{},scenarioKey:'ui',band,timing});
const read=f=>fs.readFileSync(new URL('../'+f,import.meta.url),'utf8');

test('per-case figures equal the headline and the brief, delayed profit stays outside the total',()=>{
 const t=run('WEEK'),b=run('MONTH');
 const view=trueCostView({range:trueCostRange(t,b,null,medium),typicalSummary:t,badSummary:b,recovery:deriveRecoveryRange({pathId:'IT_TO_OT'}),plant:medium,pathId:'IT_TO_OT',timing:'outage'});
 const brief=briefTrueCost(view);
 assert.equal(view.cases.typical.value,view.headline.value);
 assert.equal(view.cases.bad.value,view.headline.bad.value);
 assert.equal(brief.trueCost.value,view.cases.typical.value);
 assert.ok(brief.trueCost.bad.includes(view.cases.bad.value));
 assert.deepEqual(view.cases.typical.supporting.map(k=>k.value),brief.supporting.map(k=>k.value));
 for(const k of brief.supporting)if(k.bad)assert.ok(k.bad.toLowerCase().includes(view.cases.bad.supporting.find(x=>x.id===k.id).value.split(' ')[0].toLowerCase()),k.id);
 assert.ok(view.delayed.value.startsWith(view.cases.typical.delayed));
 assert.ok(view.delayed.value.endsWith(view.cases.bad.delayed));
 for(const c of [view.cases.typical,view.cases.bad]){
  const sum=c.rows.filter(r=>r.included).reduce((x,r)=>x+r.amountUsd,0);
  assert.ok(Math.abs(sum-c.amountUsd)<1,'rows sum to the total');
  assert.ok(!c.rows.some(r=>r.id==='delayed'||r.id==='idle'));
  assert.doesNotMatch(c.plain,/\$/,'the plain sentence restates no amount');
 }
 assert.ok(!JSON.stringify(view).includes('·'),'no middle-dot meta strings');
});

test('ship-late line renders only when the model supplies it',()=>{
 assert.equal(shipLateLine(undefined),null);
 assert.equal(shipLateLine({}),null);
 assert.equal(shipLateLine({trueCostUsd:123456,backToNormalDay:30,extraDaysLate:13,penaltyUsd:0,lostProfitUsd:0}),'Shipping late: $123,500, and orders recover 13 days later');
 const t=run('WEEK'),b=run('MONTH');
 const v=trueCostView({range:trueCostRange(t,b,null,medium),typicalSummary:t,badSummary:b,recovery:deriveRecoveryRange({pathId:'IT_TO_OT'}),plant:medium,pathId:'IT_TO_OT',timing:'outage'});
 // Works before and after the model adds summary.shipLate.
 assert.equal(v.cases.typical.shipLate===null,!t.shipLate);
});

test('one flow, one method panel, no stepper or numbered section markers',()=>{
 const app=read('src/V5App.tsx'),answer=read('src/ui/Consequences.tsx'),choices=read('src/ui/StepFlow.tsx');
 assert.doesNotMatch(app+answer+choices,/m4-stepper|m4-step-num|Stepper/);
 assert.match(app,/<MethodPanel /);
 assert.doesNotMatch(answer,/<details className="m4-counted"/);
 assert.match(answer,/aria-label="Case"/);
 // Real incidents are chosen beside the incident types; no separate cases view.
 assert.match(choices,/id\('choice-case'\)/);
 assert.doesNotMatch(app,/setPage|ir-views/);
 assert.ok(!fs.existsSync(new URL('../src/ui/EvidenceStep.tsx',import.meta.url)));
 // The floor is on the main view, not behind a button.
 assert.match(answer,/<FloorPanel s=\{s\}\/>/);
 assert.doesNotMatch(answer,/See what stops on the floor/);
 assert.ok(!fs.existsSync(new URL('../src/ui/flow.css',import.meta.url)));
});
