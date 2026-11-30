// Ship-late break-even: the customer cancellation share and late-penalty rate at which shipping
// late costs the same as catch-up overtime. Pure model arithmetic; no new parameter.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {configuredRun} from '../src/v5/configuredRun.js';
import {EXAMPLE_PLANTS} from '../src/v5/plantProfiles.js';
import {trueCost,shipLateBreakEven,TRUE_COST_ASSUMPTIONS} from '../src/v5/trueCost.js';
import {shipLateLine,breakEvenClause} from '../src/ui/trueCostPresentation.js';

const ref=JSON.parse(fs.readFileSync(new URL('../src/v5/v5_compact_reference.json',import.meta.url),'utf8'));
const LEVEL={IT_ONLY:2,IT_TO_OT:5,OT_SEVERE:6};
const run=(plant,path,band,timing)=>configuredRun({assets:ref.assets,dependencies:ref.dependencies,levels:ref.levels,pathId:path,level:LEVEL[path],plant,fallbacks:{},scenarioKey:'be',band,timing});
const PLANTS=Object.values(EXAMPLE_PLANTS).map(p=>p.inputs);
const CASES=[];
for(const plant of PLANTS)for(const path of Object.keys(LEVEL))for(const band of ['WEEK','MONTH'])for(const timing of ['during','outage','later'])CASES.push({plant,path,band,timing});

test('cancellation share erases the saving exactly',()=>{
 let n=0;
 for(const {plant,path,band,timing} of CASES){
  const s=run(plant,path,band,timing);if(!s.available)continue;
  const ot=trueCost(s,plant).trueCostUsd,be=shipLateBreakEven(s,ot,plant);
  if(!be.shipLateCheaper||typeof be.lostSharePct!=='number')continue;n++;
  const withLoss=s.shipLate.trueCostUsd+s.shipLate.contributionDelayedUsd*be.lostSharePct/100;
  assert.ok(Math.abs(withLoss-ot)<=s.shipLate.contributionDelayedUsd*0.0005+0.01,`${path} ${band} ${timing}: ${withLoss} vs ${ot}`);
  assert.ok(be.lostSharePct>0&&be.lostSharePct<100);
 }
 assert.ok(n>20,`${n} cases checked`);
});

test('penalty rate at break-even makes both paths cost the same (no cap)',()=>{
 let n=0;
 for(const {plant,path,band,timing} of CASES){
  const s=run(plant,path,band,timing);if(!s.available)continue;
  const be=shipLateBreakEven(s,trueCost(s,plant).trueCostUsd,plant);
  if(typeof be.penaltyPerOrderDayUsd!=='number')continue;n++;
  const priced={...plant,penaltyPerOrderDay:be.penaltyPerOrderDayUsd,penaltyCapPct:1e9};
  const s2=run(priced,path,band,timing);
  const ot=trueCost(s2,priced).trueCostUsd,sl=s2.shipLate.trueCostUsd;
  assert.ok(Math.abs(ot-sl)<=Math.max(1,0.002*ot),`${path} ${band} ${timing} rate ${be.penaltyPerOrderDayUsd}: ${ot} vs ${sl}`);
  // With the rate entered, penalties are priced in both paths; no break-even rate is offered.
  assert.equal(shipLateBreakEven(s2,ot,priced).penaltyPerOrderDayUsd,null);
 }
 assert.ok(n>20,`${n} cases checked`);
});

test('no clause when shipping late is not cheaper, or when there is no incident',()=>{
 assert.equal(breakEvenClause(null),'');
 assert.equal(breakEvenClause({shipLateCheaper:false}),'');
 const fake={trueCostUsd:100,contributionDelayedUsd:1000,lateOrderDays:10,overtimeLateOrderDays:5};
 assert.equal(shipLateBreakEven({shipLate:fake},90,{}).shipLateCheaper,false);
 assert.equal(shipLateBreakEven({shipLate:fake},100.5,{}).shipLateCheaper,false);
});

test('clause wording: share, rate, and every-order cases',()=>{
 assert.equal(breakEvenClause({shipLateCheaper:true,lostSharePct:14.6,penaltyPerOrderDayUsd:2.419}),'. Overtime pays if over 14% of late orders cancel or penalties top $2.41 per order per day');
 assert.equal(breakEvenClause({shipLateCheaper:true,lostSharePct:0.4,penaltyPerOrderDayUsd:null}),'. Overtime pays if over 1% of late orders cancel');
 assert.equal(breakEvenClause({shipLateCheaper:true,everyOrder:true,penaltyPerOrderDayUsd:1250.5}),'. Overtime pays only if penalties top $1,250 per order per day');
 assert.doesNotMatch(breakEvenClause({shipLateCheaper:true,lostSharePct:14.6,penaltyPerOrderDayUsd:3}),/—/);
});

test('medium preset, IT to OT at outage: the page line carries the break-even',()=>{
 const plant=EXAMPLE_PLANTS.medium.inputs,s=run(plant,'IT_TO_OT','WEEK','outage');
 const ot=trueCost(s,plant).trueCostUsd,line=shipLateLine(s.shipLate,ot,shipLateBreakEven(s,ot,plant));
 assert.match(line,/^Shipping late: \$60,000, \$[\d,]+ less, but orders recover \d+ days later\. Overtime pays if over \d+% of late orders cancel or penalties top \$\d+\.\d\d per order per day$/);
 assert.ok(line.split(/\s+/).length<=28,'word budget: '+line);
});

test('the break-even is listed as an assumption and claims no customer-loss figure',()=>{
 const a=TRUE_COST_ASSUMPTIONS.find(x=>x.id==='ship-late-break-even');
 assert.ok(a&&a.source.startsWith('https://www.sec.gov/'));
 assert.match(a.rationale,/does not assume a number/);
});
