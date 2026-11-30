// Acceptance tests for the true cost redesign (docs/design/TRUE_COST_SPEC.md section 4, tests 1 to 12).
// Worked-example targets are fixed (section 3). EXAMPLE_PLANTS.medium is the spec's "medium preset".
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {configuredRun} from '../src/v5/configuredRun.js';
import {EXAMPLE_PLANTS,plantProfiles,plantInputGroups,PRESET_DERIVATION} from '../src/v5/plantProfiles.js';
import {MACHINE_SHOP_SIZE_CLASSES,averageEstablishment,MACHINE_SHOP_MANUFACTURING_2022} from '../src/v5/publicCalibrationEvidence.js';
import {calculatePlantScenario} from '../src/v5/plantScenario.js';
import {RESTORE_HOURS_BY_BAND,LATER_RESTORE_HOURS_BY_BAND} from '../src/v5/restorationClasses.js';
import {deriveRecoveryRange,SANS_2026_OT_SURVEY,SOPHOS_2025_SURVEY} from '../src/v5/recoveryRange.js';
import {trueCost,trueCostRange,TRUE_COST_ASSUMPTIONS} from '../src/v5/trueCost.js';
import {responseSpeedValue,speedCase,breakEven,validSpeedPct,DEFAULT_PRODUCT_LABEL,speedSensitivity,presenterLabelFrom} from '../src/v5/responseSpeedValue.js';
import {responseBenchmarkForRevenue,annualRevenueUsd} from '../src/v5/industryBenchmarks.js';
import {briefTrueCost} from '../src/v5/boardBrief.js';
import {trueCostView,speedView} from '../src/ui/trueCostPresentation.js';
import {createV5SyntheticRepository} from '../src/data/v5Repository.js';
import {boardProjection} from '../src/v5/boardMetrics.js';
import {POSTURE_IDS} from '../src/v5/posture.js';

const ref=JSON.parse(fs.readFileSync(new URL('../src/v5/v5_compact_reference.json',import.meta.url),'utf8'));
const LEVEL={IT_ONLY:2,IT_ONLY_DISCONNECT:3,IT_TO_OT:5,OT_SEVERE:6,WORST_CASE:7};
const PATHS=Object.keys(LEVEL);
const TIMINGS=['early','during','outage','later'];
const args=(plant,path='IT_TO_OT')=>({assets:ref.assets,dependencies:ref.dependencies,levels:ref.levels,pathId:path,level:LEVEL[path],plant,fallbacks:{},scenarioKey:'tc'});
const run=(plant,path,band,timing='outage',extra={})=>configuredRun({...args(plant,path),band,timing,...extra});
const medium=EXAMPLE_PLANTS.medium.inputs;
const near=(a,b,tol,msg)=>assert.ok(Math.abs(a-b)<=tol,`${msg??''} ${a} vs ${b}`);
const ui=['src/ui','src/components'].flatMap(d=>fs.readdirSync(d).filter(f=>/\.(tsx?|js)$/.test(f)).map(f=>d+'/'+f)).concat(['src/V5App.tsx']);
const read=f=>fs.readFileSync(f,'utf8');

// 24-plant grid (same shape as properties-monotone, non-overloaded) plus the presets.
const GRID=[];
for(const orders of [5,25])for(const spare of [10,50,100])for(const capacity of [300,2500])for(const calendar of ['5:1','7:3'])
 if(orders*10<=capacity)GRID.push({...medium,orders,spare,capacity,calendar});
const PRESETS=[...Object.values(EXAMPLE_PLANTS).map(p=>p.inputs),...Object.values(plantProfiles).map(p=>p.inputs)];

test('1. recovery is not an input: no band state, no recovery buttons, plant inputs cannot move the range',()=>{
 const hook=read('src/ui/useScenario.ts');
 for(const name of ['chooseBand','bandOverride','bandChoices'])assert.ok(!hook.includes(name),name);
 for(const f of ui)assert.ok(!read(f).includes('RECOVERY_CHOICES'),f);
 assert.ok(!/Business IT restored in/.test(read('src/ui/StepFlow.tsx')));
 // deriveRecoveryRange takes no plant input; only pathId selects the survey.
 for(const path of PATHS){
  const a=JSON.stringify(deriveRecoveryRange({pathId:path}));
  for(const plant of [...PRESETS,...GRID])assert.equal(JSON.stringify(deriveRecoveryRange({pathId:path,plant})),a);
 }
 assert.equal(deriveRecoveryRange({pathId:'IT_TO_OT'}).survey.id,'sophos-2025-manufacturing');
 assert.equal(deriveRecoveryRange({pathId:'OT_SEVERE'}).survey.id,'sans-2026-ot');
 assert.equal(GRID.length,24);
});

test('2. range derivation: Sophos WEEK/MONTH, SANS MONTH/QUARTER unverified, normalization-robust, Q_PLAN note only',()=>{
 const it=deriveRecoveryRange({pathId:'IT_TO_OT'});
 assert.deepEqual([it.typical.band,it.typical.restoreHours,it.typical.cumulativePct],['WEEK',168,58]);
 assert.deepEqual([it.bad.band,it.bad.restoreHours,it.bad.cumulativePct],['MONTH',720,92]);
 assert.equal(it.survey.verified,true);assert.equal(it.tail.band,'QUARTER');assert.equal(it.tail.pctSlowerThanBad,8);
 const ot=deriveRecoveryRange({pathId:'OT_SEVERE'});
 assert.deepEqual([ot.typical.band,ot.bad.band,ot.survey.verified,ot.tail.band],['MONTH','QUARTER',false,null]);
 for(const path of PATHS){
  const a=deriveRecoveryRange({pathId:path,normalizeBy:'sum'}),b=deriveRecoveryRange({pathId:path,normalizeBy:'hundred'});
  assert.deepEqual([a.typical.band,a.bad.band],[b.typical.band,b.bad.band],path);
 }
 const yes=deriveRecoveryRange({pathId:'IT_TO_OT',answers:{Q_PLAN:true}}),no=deriveRecoveryRange({pathId:'IT_TO_OT',answers:{Q_PLAN:false}});
 assert.deepEqual([yes.typical,yes.bad],[no.typical,no.bad]);
 assert.ok(yes.readinessNotes.some(n=>n.questionId==='Q_PLAN'&&/46%/.test(n.text)&&n.basis==='association'));
 assert.ok(!no.readinessNotes.some(n=>n.questionId==='Q_PLAN'));
 assert.equal(SOPHOS_2025_SURVEY.bins.reduce((s,b)=>s+b.pct,0),100);
 assert.equal(SANS_2026_OT_SURVEY.bins.reduce((s,b)=>s+b.pct,0),93);
});

test('3. range ordering: typical <= bad <= tail for presets x grid x paths x timings',()=>{
 let n=0;
 for(const plant of [...PRESETS,...GRID])for(const path of PATHS){
  const r=deriveRecoveryRange({pathId:path});
  assert.ok(r.typical.restoreHours<=r.bad.restoreHours);
  const t=run(plant,path,r.typical.band),b=run(plant,path,r.bad.band),q=run(plant,path,'QUARTER');
  for(const timing of TIMINGS){
   const pick=s=>s.comparison.find(c=>c.timing===timing);
   const ct=trueCost(pick(t),plant).trueCostUsd,cb=trueCost(pick(b),plant).trueCostUsd,cq=trueCost(pick(q),plant).trueCostUsd;
   assert.ok(ct<=cb+0.5&&cb<=cq+0.5,`${path} ${timing} ${ct} ${cb} ${cq}`);n++;
  }
 }
 assert.ok(n>=(PRESETS.length+GRID.length)*PATHS.length*4);
});

test('4. no double counting: sum to the cent, idle and delayed never included, quote replaces benchmark',()=>{
 for(const plant of [medium,{...medium,penaltyPerOrderDay:50},{...medium,capacity:250,spare:0},plantProfiles.medium.inputs])for(const band of ['WEEK','MONTH','QUARTER']){
  const s=run(plant,'IT_TO_OT',band),tc=trueCost(s,plant);
  const sum=tc.components.filter(c=>typeof c.amountUsd==='number').reduce((x,c)=>x+c.amountUsd,0);
  assert.equal(tc.trueCostUsd,Math.round(sum*100)/100);
  assert.ok(!tc.components.some(c=>c.id==='idle'||c.id==='delayed'));
  assert.deepEqual(tc.notAdded.map(n=>n.id),['idle','delayed']);
  // Each late unit is either recovered (profit delayed) or lost (profit lost), never both.
  if(plant.margin>0){near(tc.delayedProfitUsd,s.recoveredUnits*plant.margin,0.01);near(tc.components.find(c=>c.id==='lost').amountUsd,s.selected.lostUnits*plant.margin,0.01);}
 }
 // Margin changes nothing when no unit is lost.
 const base=run(medium,'IT_TO_OT','WEEK');assert.equal(base.selected.lostUnits,0);
 assert.equal(trueCost(run({...medium,margin:250},'IT_TO_OT','WEEK'),{...medium,margin:250}).trueCostUsd,trueCost(base,medium).trueCostUsd);
 // Idle rate moves the total by catchupHours x delta overtime rate.
 const hi={...medium,idle:500},r2=run(hi,'IT_TO_OT','WEEK');
 const rateA=base.detail.catchupBenchmark.rate,rateB=r2.detail.catchupBenchmark.rate;
 const exactHours=base.catchupUnits/medium.capacity*16;
 // Tolerance covers cent rounding of the reported catch-up units and rates.
 near(trueCost(r2,hi).trueCostUsd-trueCost(base,medium).trueCostUsd,exactHours*(rateB-rateA),0.5,'idle delta');
 // A quote replaces the benchmark: the total moves by Q - benchmark, never by Q.
 const q={...medium,responseQuoteUsd:100000},lq={...medium,legalQuoteUsd:10000};
 assert.equal(Math.round((trueCost(base,q).trueCostUsd-trueCost(base,medium).trueCostUsd)*100)/100,100000-41000);
 assert.equal(Math.round((trueCost(base,lq).trueCostUsd-trueCost(base,medium).trueCostUsd)*100)/100,10000-19000);
 // Penalty rate 0 contributes 0.
 assert.equal(trueCost(base,medium).components.find(c=>c.id==='penalty').amountUsd,0);
});

test('5. monotone: both paths never fall for a later timing, higher level or longer band (presets, grid, penalties on and off)',()=>{
 const bad=[];let n=0;
 const plants=[...PRESETS,...GRID].flatMap(p=>[p,{...p,penaltyPerOrderDay:50}]);
 for(const plant of plants)for(const pathName of ['overtime','ship-late']){
  const cost=pathName==='overtime'?s=>trueCost(s,plant).trueCostUsd:s=>s.shipLate.trueCostUsd;
  const runs={};
  for(const lv of [2,3,4,5,6,7])for(const band of ['DAY','WEEK','MONTH','QUARTER'])runs[lv+band]=configuredRun({...args(plant,'TEMPLATE'),pathId:'TEMPLATE',level:lv,band}).comparison.map(cost);
  for(const band of ['DAY','WEEK','MONTH','QUARTER'])runs['OT'+band]=run(plant,'OT_SEVERE',band).comparison.map(cost);
  for(const L of ['2','3','4','5','6','7','OT'])for(const [k,band] of ['DAY','WEEK','MONTH','QUARTER'].entries()){
   const c=runs[L+band];
   for(let i=1;i<4;i++){n++;if(c[i]<c[i-1]-0.5)bad.push(`${pathName} timing ${L} ${band} ${c[i-1]}->${c[i]}`);}
   if(k>0)for(let i=0;i<4;i++){n++;const p=runs[L+['DAY','WEEK','MONTH','QUARTER'][k-1]][i];if(c[i]<p-0.5)bad.push(`${pathName} band ${L} ${band} ${p}->${c[i]}`);}
  }
  for(const band of ['DAY','WEEK','MONTH','QUARTER'])for(let i=0;i<4;i++)for(let lv=3;lv<=7;lv++){n++;if(runs[lv+band][i]<runs[(lv-1)+band][i]-0.5)bad.push(`${pathName} level ${lv} ${band}`);}
 }
 assert.ok(n>20000,String(n));
 assert.equal(bad.length,0,bad.slice(0,5).join('\n'));
});

test('6. override parity: R equal to the run R reproduces the run; the override is not a plant input',()=>{
 for(const path of PATHS)for(const band of ['DAY','WEEK','MONTH','QUARTER'])for(const timing of TIMINGS){
  const a=run(medium,path,band,timing);
  const r=timing==='later'?(LATER_RESTORE_HOURS_BY_BAND[band]??RESTORE_HOURS_BY_BAND[band]):RESTORE_HOURS_BY_BAND[band];
  if(timing==='later'&&LATER_RESTORE_HOURS_BY_BAND[band]===null)continue; // no longer band: the override would remove the "no modeled difference" note by design
  assert.deepEqual(run(medium,path,band,timing,{restoreHoursOverride:r}),a,`${path} ${band} ${timing}`);
 }
 assert.ok(!Object.values(plantInputGroups).flat().includes('restoreHoursOverride'));
 for(const f of ui)assert.ok(!read(f).includes('restoreHoursOverride'),f);
 assert.equal(run(medium,'IT_TO_OT','WEEK','outage',{restoreHoursOverride:-1}).available,false);
});

test('7. speed value math',()=>{
 const a=args(medium);
 const at=s=>responseSpeedValue({runArgs:a,typicalBand:'WEEK',badBand:'MONTH',timing:'outage',s,plant:medium});
 assert.equal(at(0).typical.avoidedUsd,0);assert.equal(at(0).bad.avoidedUsd,0);
 let prev=-1;for(let s=0;s<=50;s+=5){const v=at(s).bad.avoidedUsd;assert.ok(v>=prev-0.005,`s=${s}`);prev=v;}
 for(const s of [-5,55,NaN])assert.ok(at(s).error,String(s));
 assert.equal(validSpeedPct(50),50);assert.equal(validSpeedPct(50.1),null);
 const be=breakEven(2192.51,25000);
 assert.ok(Math.abs(be.yearsPerIncident-2192.51/25000)<1e-9&&Math.abs(be.incidentsPerYear-25000/2192.51)<1e-9);
 assert.equal(breakEven(2192.51,null),null);assert.equal(breakEven(2192.51,0),null);
 assert.deepEqual(breakEven(0,25000),{noEffect:true,yearsPerIncident:null,incidentsPerYear:null});
 const same=run(medium,'IT_TO_OT','WEEK');
 assert.equal(speedCase(same,same,medium).costPerDownDayUsd,null);
 // Rendering: no break-even without P, no-effect copy and no N when nothing is avoided.
 const v=at(20);
 assert.equal(speedView(v,{pathId:'IT_TO_OT',plant:medium,timing:'outage',annualCostUsd:null}).breakEven,null);
 const none={...v,typical:{...v.typical,avoidedUsd:0},bad:{...v.bad,avoidedUsd:0},noEffect:true,breakEven:{typical:breakEven(0,25000),bad:breakEven(0,25000)}};
 const nv=speedView(none,{pathId:'IT_TO_OT',plant:medium,timing:'outage',annualCostUsd:25000});
 assert.match(nv.noEffect,/does not change this plant's cost/);assert.doesNotMatch(nv.breakEven,/every \d/);
});

test('8. revenue band: $49.9M, $50M, missing order value',()=>{
 assert.deepEqual([responseBenchmarkForRevenue(49.9e6).forensicsUsd,responseBenchmarkForRevenue(49.9e6).legalUsd],[41000,19000]);
 assert.deepEqual([responseBenchmarkForRevenue(50e6).forensicsUsd,responseBenchmarkForRevenue(50e6).legalUsd],[71000,22000]);
 assert.equal(responseBenchmarkForRevenue(2.1e9),null);
 const s=run(medium,'IT_TO_OT','WEEK');
 const tc=trueCost(s,{...medium,orderValue:0});
 assert.equal(tc.components.find(c=>c.id==='response').amountUsd,41000);
 assert.match(tc.components.find(c=>c.id==='response').populationNote,/Revenue unknown; smallest-company benchmark used/);
 assert.equal(annualRevenueUsd(medium),6.5e6);
  // Presets follow their revenue: every Census-anchored preset is under $50M, so the nano band applies.
 assert.deepEqual(['small','medium','large'].map(k=>trueCost(s,plantProfiles[k].inputs).components.find(c=>c.id==='response').amountUsd),[41000,41000,41000]);
 assert.equal(trueCost(s,{...medium,orders:200}).components.find(c=>c.id==='response').amountUsd,71000);
});

// Spec section 3 targets moved with owner decision B (overtime = 1.5 x wage plus legally required
// benefits only); reasons in docs/MODEL.md section 3. Everything except overtime is unchanged.
test('9. golden numbers: medium (spec section 3), IT to OT, at outage',()=>{
 const t=run(medium,'IT_TO_OT','WEEK'),b=run(medium,'IT_TO_OT','MONTH'),q=run(medium,'IT_TO_OT','QUARTER');
 const r=trueCostRange(t,b,q,medium);
 assert.equal(r.typicalUsd,72786.33);assert.equal(r.badUsd,103838.84);assert.equal(r.tailUsd,180556.8);
 assert.deepEqual([r.delayedProfit.typical,r.delayedProfit.bad],[87500,300000]);
 assert.equal(r.typical.notAdded.find(n=>n.id==='idle').amountUsd,25758.3);assert.equal(r.bad.notAdded.find(n=>n.id==='idle').amountUsd,87216.7);
 assert.ok(!r.typical.components.some(c=>c.amountUsd===25758.3));
 assert.deepEqual([t.downtimeHours,b.downtimeHours,t.ordersBehindPeak,b.ordersBehindPeak,t.backToNormalElapsedDays,b.backToNormalElapsedDays],[114,386,175,600,32,109]);
 // 954.55 units = 50.9 h x $251.16 (225.95 x 0.6684 x 1.5 x 1.1086).
 assert.equal(t.catchupCashUsd,12786.33);
 // Ship-late path (owner decision A): no overtime, regular spare works the backlog, no penalties set.
 assert.deepEqual([t.shipLate.trueCostUsd,b.shipLate.trueCostUsd,t.shipLate.backToNormalDay,b.shipLate.backToNormalDay,t.shipLate.extraDaysLate,b.shipLate.extraDaysLate],[60000,60000,59,201,27,92]);
 assert.deepEqual([r.shipLate.typical.trueCostUsd,r.shipLate.bad.trueCostUsd],[60000,60000]);
 // Section 3.2 by timing.
 const byTiming=[[65480,96532],[69133,100186],[72786,103839],[81919,142198]];
 for(const [i,timing] of TIMINGS.entries()){
  near(trueCost(run(medium,'IT_TO_OT','WEEK',timing),medium).trueCostUsd,byTiming[i][0],1,timing);
  near(trueCost(run(medium,'IT_TO_OT','MONTH',timing),medium).trueCostUsd,byTiming[i][1],1,timing);
 }
 // Section 3.3 speed value at s = 20%.
 const sp=responseSpeedValue({runArgs:args(medium),typicalBand:'WEEK',badBand:'MONTH',timing:'outage',s:20,annualCostUsd:25000,plant:medium,typicalSummary:t,badSummary:b});
 near(sp.typical.avoidedUsd,1827,1);near(sp.bad.avoidedUsd,7306,1);
 assert.deepEqual([sp.typical.restoreHoursB,sp.bad.restoreHoursB],[134.4,576]);
 assert.deepEqual([sp.typical.downtimeHoursB,sp.bad.downtimeHoursB],[96,320]);
 near(sp.typical.costPerDownDayUsd,1624,1);near(sp.bad.costPerDownDayUsd,1771,1);
 // Spec table 3.3 lists $12,500 for both cases; the spec's own formula (delayed(A) - delayed(B)) / downDays gives
 // $12,500 / 1.125 and $50,000 / 4.125. Target changed with the reason in docs/MODEL.md.
 near(sp.typical.delayedPerDownDayUsd,11111,1);near(sp.bad.delayedPerDownDayUsd,12121,1);
 near(sp.earlier.typical.avoidedUsd,3653,1);near(sp.earlier.bad.avoidedUsd,3653,1);
 assert.equal(Math.round(sp.breakEven.typical.incidentsPerYear*10)/10,13.7);assert.equal(Math.round(sp.breakEven.bad.incidentsPerYear*10)/10,3.4);
 // Section 3.4 variants.
 const variant=(plant,tT,tB,aT,aB)=>{
  const vt=run(plant,'IT_TO_OT','WEEK'),vb=run(plant,'IT_TO_OT','MONTH');
  near(trueCost(vt,plant).trueCostUsd,tT,1);near(trueCost(vb,plant).trueCostUsd,tB,1);
  const v=responseSpeedValue({runArgs:args(plant),typicalBand:'WEEK',badBand:'MONTH',timing:'outage',plant,typicalSummary:vt,badSummary:vb,annualCostUsd:25000});
  near(v.typical.avoidedUsd,aT,1);near(v.bad.avoidedUsd,aB,1);return v;
 };
 const pen=variant({...medium,penaltyPerOrderDay:50},196361,651814,29452,109031);
 assert.equal(Math.round(pen.breakEven.bad.yearsPerIncident*10)/10,4.4);
 variant({...medium,capacity:250,spare:0},149063,361563,14063,51563);
 const large=variant(EXAMPLE_PLANTS.large.inputs,104648,216268,5581,27905);
 assert.equal(Math.round(large.breakEven.bad.yearsPerIncident*10)/10,1.1);
 variant(EXAMPLE_PLANTS.small.inputs,60676,62318,97,386);
});

test('9b. Census-anchored presets (PM review 2026-11-28): size classes, derivation and worked numbers, IT to OT at outage',()=>{
 const d=PRESET_DERIVATION;
 assert.deepEqual(['small','medium','large'].map(k=>d[k].sizeClass),['20 to 49 employees','50 to 99 employees','100 to 249 employees']);
 // The 250 to 499 class has a withheld establishment count, so it cannot be a preset.
 const withheld=MACHINE_SHOP_SIZE_CLASSES.find(r=>r.empszfe==='245');
 assert.equal(withheld.estabFlag,'D');assert.equal(averageEstablishment(withheld),null);
 // Each preset is the class average establishment.
 for(const k of ['small','medium','large']){
  const c=MACHINE_SHOP_SIZE_CLASSES.find(r=>r.empszfe===d[k].empszfe);
  assert.equal(d[k].receiptsUsd,Math.round(c.receiptsK*1000/c.establishments));
  assert.equal(d[k].employees,Math.round(c.employees/c.establishments*10)/10);
 }
 assert.deepEqual(['small','medium','large'].map(k=>d[k].receiptsUsd),[5894855,14351106,32986395]);
 assert.deepEqual(['small','medium','large'].map(k=>plantProfiles[k].inputs.orders),[23,55,106]);
 assert.deepEqual(['small','medium','large'].map(k=>d[k].crewPerScheduledHour),[22,24,43]);
 // Capacity = units a day / 81.4% (Census QPC 2026-Q2, NAICS 3327; owner decision C).
 assert.deepEqual(['small','medium','large'].map(k=>plantProfiles[k].inputs.capacity),[283,676,1302]);
 for(const k of ['small','medium','large'])assert.equal(d[k].utilizationPct,81.4);
 assert.deepEqual(['small','medium','large'].map(k=>plantProfiles[k].label),['About $5.9M, about 30 employees','About $14.4M, about 68 employees','About $33M, about 147 employees']);
 near(MACHINE_SHOP_MANUFACTURING_2022.derived.productionWorkerShare,0.7746,0.0001);
 // Catch-up capacity (spare) and penalties are unchanged.
 for(const k of ['small','medium','large']){assert.equal(plantProfiles[k].inputs.spare,EXAMPLE_PLANTS[k].inputs.spare);assert.equal(plantProfiles[k].inputs.penaltyPerOrderDay,0);}
 for(const k of ['small','medium','large'])for(const [f,b] of Object.entries(d[k].basis))assert.ok(['derived','source','assumption'].includes(b),k+' '+f);
 const want={small:[82192.77,135501.76,3377.83,12785.29],medium:[108055.08,224760.26,6865.02,27460.05],large:[158594.85,405081.99,12324.35,61621.79]};
 for(const k of ['small','medium','large']){
  const p=plantProfiles[k].inputs,t=run(p,'IT_TO_OT','WEEK'),b=run(p,'IT_TO_OT','MONTH');
  assert.equal(trueCost(t,p).trueCostUsd,want[k][0],k);assert.equal(trueCost(b,p).trueCostUsd,want[k][1],k);
  const sp=responseSpeedValue({runArgs:args(p),typicalBand:'WEEK',badBand:'MONTH',timing:'outage',plant:p,typicalSummary:t,badSummary:b});
  near(sp.typical.avoidedUsd,want[k][2],0.01,k);near(sp.bad.avoidedUsd,want[k][3],0.01,k);
  // Both paths reported; no preset has overtime cost per unit above contribution per unit.
  assert.ok(t.catchupCostPerUnitUsd<p.margin,k+' overtime '+t.catchupCostPerUnitUsd);
  assert.equal(t.shipLate.trueCostUsd,60000);assert.equal(b.shipLate.trueCostUsd,60000);
 }
});

test('two paths: overtime catch-up is always the headline; ship-late is always computed; no switching',()=>{
 let n=0,cheaper=0,dearer=0;
 const plants=[...PRESETS,...GRID,...[100,250,1000,5000].map(idle=>({...medium,idle})),...[10,32,33,250].map(margin=>({...medium,margin})),{...medium,penaltyPerOrderDay:50},{...medium,recoveryDayCost:3000}];
 for(const plant of plants)for(const path of PATHS)for(const band of ['WEEK','MONTH','QUARTER'])for(const timing of TIMINGS){
  const s=configuredRun({...args(plant,path),band,timing,lean:true});if(!s.available)continue;n++;
  const sl=s.shipLate;assert.ok(sl&&typeof sl.trueCostUsd==='number',path);
  // Ship-late carries no overtime; each unit priced once within the path.
  assert.equal(sl.catchupCashUsd,0);
  assert.equal(sl.trueCostUsd,trueCost(sl,plant).trueCostUsd);
  if(plant.margin>0&&typeof sl.lostProfitUsd==='number')near(sl.lostProfitUsd,sl.lostUnits*plant.margin,0.01);
  // The headline keeps the plant's recovery plan (catch-up) whatever the comparison says.
  if(plant.spare>0&&s.catchupUnits>0)assert.ok(s.catchupCashUsd>0);
  if(sl.trueCostUsd<trueCost(s,plant).trueCostUsd-0.5)cheaper++;else if(sl.trueCostUsd>trueCost(s,plant).trueCostUsd+0.5)dearer++;
  if(typeof sl.extraDaysLate==='number')assert.ok(sl.extraDaysLate>=0,`${path} ${band} ${timing} ship-late clears earlier`);
 }
 assert.ok(n>1000&&cheaper>0&&dearer>0,`${n} runs: ship-late cheaper ${cheaper}, dearer ${dearer}`);
});

test('no cliffs: true cost moves continuously with contribution and crew rate (both paths)',()=>{
 for(const path of ['IT_ONLY','IT_TO_OT','OT_SEVERE'])for(const band of ['WEEK','MONTH','QUARTER'])for(const pen of [0,50]){
  let prev=null;
  for(let margin=1;margin<=120;margin++){
   const p={...medium,margin,penaltyPerOrderDay:pen},s=run(p,path,band);
   const cur={ot:trueCost(s,p).trueCostUsd,sl:s.shipLate.trueCostUsd,lost:s.selected.lostUnits,slLost:s.shipLate.lostUnits};
   // A $1 contribution step can move true cost by at most the units lost at the horizon (plus cents).
   if(prev){assert.ok(Math.abs(cur.ot-prev.ot)<=Math.max(cur.lost,prev.lost)+0.05,`${path} ${band} pen ${pen} margin ${margin}: ${prev.ot} -> ${cur.ot}`);
    assert.ok(Math.abs(cur.sl-prev.sl)<=Math.max(cur.slLost,prev.slLost)+0.05,`ship-late ${path} ${band} margin ${margin}`);}
   prev=cur;
  }
  prev=null;let shipLate0=null;
  for(let k=0;k<=60;k++){
   const idle=Math.round(medium.idle*(0.3+k*0.05)*100)/100,p={...medium,idle,penaltyPerOrderDay:pen},s=run(p,path,band);
   const cur={ot:trueCost(s,p).trueCostUsd,cash:s.catchupCashUsd,idle};
   // A 5% crew-rate step moves the overtime path by about 5% of its overtime, never by a jump.
   if(prev)assert.ok(Math.abs(cur.ot-prev.ot)<=Math.max(prev.cash,cur.cash)*(Math.abs(cur.idle-prev.idle)/prev.idle)*1.02+1,`${path} ${band} idle ${idle}: ${prev.ot} -> ${cur.ot}`);
   // The ship-late path runs no overtime, so the crew rate does not move it at all.
   if(shipLate0===null)shipLate0=s.shipLate.trueCostUsd;else assert.equal(s.shipLate.trueCostUsd,shipLate0);
   prev=cur;
  }
 }
 // The cliff the verifier found is gone: contribution $32 and $33 give nearly the same headline.
 const a={...medium,margin:32},b={...medium,margin:33};
 near(trueCost(run(a,'IT_TO_OT','MONTH'),a).trueCostUsd,trueCost(run(b,'IT_TO_OT','MONTH'),b).trueCostUsd,1);
});

test('case replays keep catch-up whatever the crew rate (no switch in the legacy path)',()=>{
 const assetStates=[{asset_id:'machine',scenario_key:'t',state:'STOPPED',back_h:240}];
 const base={orders:25,size:10,capacity:300,days:5,shifts:2,margin:50,qa:240,crew:0,rate:0,baselineReturn:240,earlyEnabled:false,duringEnabled:false,spare:20};
 const dear=calculatePlantScenario({scenarioKey:'t',assetStates,assetId:'machine',response:'discovered',inputs:{...base,idle:5000}});
 assert.equal(dear.maxQualifiedUnitsPerOperatingDay,base.capacity*1.2);
 assert.equal(dear.catchupEconomics,undefined);
});

test('presenter label: plain text up to 40 characters, otherwise the generic label',()=>{
 assert.equal(presenterLabelFrom(null),DEFAULT_PRODUCT_LABEL);
 assert.equal(presenterLabelFrom('  Rapid   OT response  '),'Rapid OT response');
 assert.equal(presenterLabelFrom('x'.repeat(41)),DEFAULT_PRODUCT_LABEL);
 assert.equal(presenterLabelFrom('<img src=x onerror=alert(1)>'),DEFAULT_PRODUCT_LABEL);
 assert.equal(presenterLabelFrom('Save 90%!'),DEFAULT_PRODUCT_LABEL);
 assert.equal(presenterLabelFrom("Plant & IT team's plan (v2)"),"Plant & IT team's plan (v2)");
});

test('10. labels and sources: basis everywhere, https for sources, no product name in the model, no em dash or "saves" on the front page',()=>{
 const tc=trueCost(run(medium,'IT_TO_OT','WEEK'),medium);
 for(const c of tc.components){assert.ok(['input','source','assumption'].includes(c.basis),c.id);if(c.basis==='source')assert.match(c.source,/^https:\/\//,c.id);}
 for(const a of TRUE_COST_ASSUMPTIONS){assert.ok(['input','source','assumption'].includes(a.basis),a.id);if(a.basis==='source')assert.match(a.source,/^https:\/\//,a.id);}
 assert.equal(DEFAULT_PRODUCT_LABEL,'Faster incident response');
 const front=['src/ui/Consequences.tsx','src/ui/trueCostPresentation.js','src/ui/StepFlow.tsx','src/components/BoardBrief.tsx','src/v5/trueCost.js','src/v5/responseSpeedValue.js','src/v5/recoveryRange.js'].map(read).join('\n');
 assert.ok(!front.includes(String.fromCharCode(0x2014)),'em dash');
 assert.ok(!/\b(will save|saves)\b/i.test(front.replace(/\/\/.*$/gm,'')),'saves');
 // Every displayed number names its band.
 const t=run(medium,'IT_TO_OT','WEEK'),b=run(medium,'IT_TO_OT','MONTH');
 const view=trueCostView({range:trueCostRange(t,b,null,medium),typicalSummary:t,badSummary:b,recovery:deriveRecoveryRange({pathId:'IT_TO_OT'}),plant:medium,pathId:'IT_TO_OT',timing:'outage'});
 assert.match(view.headline.sub,/^Typical/);assert.match(view.headline.bad.line,/^Bad case/);
 for(const k of view.supporting)assert.match(k.bad,/^Bad case/);
 // OT-only renders the unverified tag.
 const ot=deriveRecoveryRange({pathId:'OT_SEVERE'});
 const to=run(medium,'OT_SEVERE','MONTH'),bo=run(medium,'OT_SEVERE','QUARTER');
 const ov=trueCostView({range:trueCostRange(to,bo,null,medium),typicalSummary:to,badSummary:bo,recovery:ot,plant:medium,pathId:'OT_SEVERE',timing:'outage'});
 assert.equal(ov.headline.unverified,'Unverified source data (SANS 2026 bins awaiting check)');
 assert.equal(view.headline.unverified,null);
 assert.equal(view.headline.value,'$72,800');assert.equal(view.headline.bad.value,'$103,800');
 assert.match(view.sentence,/^A typical IT-to-OT incident, detected at outage, costs this plant about \$72,800 for good, and up to \$103,800 in a bad case\./);
 assert.ok(view.cases.typical.shipLate.startsWith('Shipping late: $60,000, $12,800 less, but orders recover 27 days later. Overtime pays if over '),view.cases.typical.shipLate);
 assert.ok(view.cases.bad.shipLate.startsWith('Shipping late: $60,000, $43,800 less, but orders recover 92 days later. Overtime pays if over '),view.cases.bad.shipLate);
});

test('11. blocked and no-impact',async()=>{
 const blocked=trueCostView({blocked:true});
 assert.equal(blocked.available,false);assert.match(blocked.sentence,/does not reach production with your answers/);
 const repo=createV5SyntheticRepository();
 const profile=await repo.getProfile(Object.fromEntries(POSTURE_IDS.map(k=>[k,true])));
 const board=boardProjection(profile,'IT_TO_OT','WEEK',repo.levels);
 assert.equal(board.blocked,true,'prepared readiness closes IT to OT');
 // OT early warning with every fallback: no production impact.
 const p={...medium,paper:1,resident:1,independentQa:1,manualShipping:1};
 let none=null;
 for(const path of PATHS)for(const timing of TIMINGS){const s=configuredRun({...args(p,path),band:'WEEK',timing,fallbacks:{paper:true,resident:true,independentQa:true,manualShipping:true}});if(s.state==='none'){none=s;break;}}
 assert.ok(none,'a no-impact state exists');
 const tc=trueCost(none,p);
 assert.equal(tc.operatingCashUsd,0);
 assert.equal(tc.components.find(c=>c.id==='response').amountUsd,41000);assert.equal(tc.components.find(c=>c.id==='legal').amountUsd,19000);
 const v=trueCostView({range:trueCostRange(none,none,null,p),typicalSummary:none,badSummary:none,recovery:deriveRecoveryRange({pathId:none.pathId}),plant:p,pathId:none.pathId,timing:none.timing});
 assert.match(v.sentence,/does not affect production/);
});

test('12. board brief parity: the brief shows the dashboard view values',()=>{
 const t=run(medium,'IT_TO_OT','WEEK'),b=run(medium,'IT_TO_OT','MONTH');
 const view=trueCostView({range:trueCostRange(t,b,null,medium),typicalSummary:t,badSummary:b,recovery:deriveRecoveryRange({pathId:'IT_TO_OT'}),plant:medium,pathId:'IT_TO_OT',timing:'outage'});
 const brief=briefTrueCost(view);
 assert.equal(brief.sentence,view.sentence);
 assert.equal(brief.trueCost.value,view.headline.value);assert.equal(brief.trueCost.bad,view.headline.bad.line);
 assert.equal(brief.delayed.value,view.delayed.value);assert.equal(brief.delayed.value,'$87,500 to $300,000');
 assert.deepEqual(brief.supporting.map(k=>k.value),view.supporting.map(k=>k.value));
 assert.deepEqual(brief.breakdown.map(r=>r.display),view.breakdown.typical.rows.map(r=>r.display));
 const src=read('src/components/BoardBrief.tsx');assert.match(src,/briefTrueCost\(view\)/);
 assert.match(read('src/V5App.tsx'),/view=\{view\}/);
});

test('faster-response sentence never leads with $0: earlier detection leads when the cut avoids nothing',()=>{
 const p=plantProfiles.medium.inputs,a=args(p,'IT_ONLY');
 const t=configuredRun({...a,band:'WEEK'}),b=configuredRun({...a,band:'MONTH'});
 const sp=responseSpeedValue({runArgs:a,typicalBand:'WEEK',badBand:'MONTH',timing:'outage',plant:p,typicalSummary:t,badSummary:b});
 assert.equal(sp.typical.avoidedUsd,0,'IT only typical: the 20% cut ends on a non-working day');
 const v=speedView(sp,{pathId:'IT_ONLY',plant:p,timing:'outage',annualCostUsd:null});
 assert.match(v.earlierLead.typical.text,/^Detecting during disruption instead of at outage$/);
 assert.ok(v.earlierLead.typical.usd>0);assert.match(v.earlierLead.typical.value,/^\$[1-9]/);
 assert.ok(!/would avoid \$0\b/.test(read('src/ui/Consequences.tsx')));
});

test('speed sensitivity strip is non-decreasing from 10% to 50%',()=>{
 const strip=speedSensitivity({runArgs:args(medium),band:'MONTH',timing:'outage',plant:medium});
 assert.deepEqual(strip.map(x=>x.pct),[10,20,30,40,50]);
 for(let i=1;i<strip.length;i++)assert.ok(strip[i].avoidedUsd>=strip[i-1].avoidedUsd-0.005);
});
