import test from 'node:test';
import assert from 'node:assert/strict';
import {HISTORICAL_CASES,historicalCaseById,scoreComparableBenchmark} from '../src/v5/historicalCases.js';

test('documented incidents are sourced and cannot be mislabeled as company twins',()=>{
 assert.deepEqual(HISTORICAL_CASES.map(c=>c.id),['boston-scientific-2026','clorox-2023','norsk-hydro-2019']);
 for(const c of HISTORICAL_CASES){
  assert.ok(/^https:\/\//.test(c.source));
  assert.equal(c.pathId,'IT_ONLY');
  assert.equal(c.observationScope,'company-wide');
  assert.ok(c.observed.length>=3);
  for(const fact of c.observed){assert.ok(fact.label&&fact.value&&fact.basis);assert.ok(fact.url.startsWith('https://'))}
 }
 assert.match(historicalCaseById('boston-scientific-2026').boundary,/SCADA/);
 assert.equal(historicalCaseById('not-a-case'),null);
});

test('different scope or endpoint fails closed before any percentage claim',()=>{
 const p={modeled:10,observed:15,modelScope:'single-reference-plant',observationScope:'company-wide',modelMetric:'production-restart',observationMetric:'company-fulfillment-restored'};
 assert.equal(scoreComparableBenchmark(p).status,'not-comparable');
 assert.equal(scoreComparableBenchmark({...p,observationScope:p.modelScope}).status,'not-comparable');
 assert.equal(scoreComparableBenchmark({...p,observationMetric:p.modelMetric}).status,'not-comparable');
 assert.equal(scoreComparableBenchmark({...p,observationMetric:p.modelMetric,observationScope:p.modelScope,observed:null}).status,'insufficient-data');
});

test('a matching independent observation supports a transparent screening error, not certified MOE',()=>{
 const p={modeled:120,observed:100,modelScope:'single-plant',observationScope:'single-plant',modelMetric:'return-hours',observationMetric:'return-hours'};
 const result=scoreComparableBenchmark(p);
 assert.equal(result.status,'within-screening-tolerance');
 assert.ok(Math.abs(result.absolutePercentageError-.2)<1e-12);
 assert.equal(result.tolerance,.25);
 assert.equal(scoreComparableBenchmark({...p,modeled:126}).status,'outside-screening-tolerance');
 assert.equal(scoreComparableBenchmark({...p,observed:0}).status,'insufficient-data');
 assert.equal(scoreComparableBenchmark({...p,tolerance:0}).status,'insufficient-data');
});

import {caseReplayWindow} from '../src/v5/historicalCases.js';
import {INDUSTRY_BENCHMARKS,MANUFACTURING_SIZE_COMPENSATION,benchmarkCrewRate,delayedShipmentValue} from '../src/v5/industryBenchmarks.js';
import {profileInputs,EXAMPLE_PLANTS,PRESET_DERIVATION,PRODUCTION_CREW_RATE_USD} from '../src/v5/plantProfiles.js';
import {calculatePlantScenario} from '../src/v5/plantScenario.js';

test('reported company outcomes have distinct scope, unit, period and source; replay dates are not observed idle hours',()=>{
 const [b,c,h]=HISTORICAL_CASES;
 assert.deepEqual([b,c,h].map(s=>caseReplayWindow(s).days),[15,38,7]);
 assert.deepEqual([b,c,h].map(s=>s.reportedCards[1].value),[150000000,24000000,800000000]);
 assert.deepEqual([b,c,h].map(s=>s.reportedCards[1].metric),['revenue-headwind','incremental-incident-expenses','total-incident-cost']);
 assert.equal(h.reportedCards[1].unit,'NOK');
 assert.equal(h.reportedCards[2].scope,'three-extrusion-business-units');
 for(const s of HISTORICAL_CASES)for(const card of s.reportedCards){
  assert.ok(card.scope&&card.metric&&card.period&&card.unit&&card.basis&&card.url.startsWith('https://'));
 }
});

test('BLS compensation is wages plus benefits, not a fictional establishment cost; assumed crew rates feed actual presets',()=>{
 const v=INDUSTRY_BENCHMARKS.manufacturingLabor;
 assert.equal(Math.round((v.wages+v.benefits)*100)/100,v.total);
 assert.deepEqual([2,5,20].map(crew=>benchmarkCrewRate(crew)),[97.24,243.1,972.4]);
 assert.deepEqual(['small','medium','large'].map(k=>EXAMPLE_PLANTS[k].inputs.idle),[76.04,225.95,1255.2]);
 // Census-anchored presets: production-worker crew at the Census production wage plus BLS benefit loading.
 // $28.39 Census wage per hour worked x 32.50/36.14 (paid leave out) = $25.53, x 48.62/32.50 = $38.19.
 assert.equal(PRODUCTION_CREW_RATE_USD,38.19);
 assert.deepEqual(['small','medium','large'].map(k=>profileInputs(k).idle),['small','medium','large'].map(k=>Math.round(PRESET_DERIVATION[k].crewPerScheduledHour*PRODUCTION_CREW_RATE_USD*100)/100));
 assert.equal(MANUFACTURING_SIZE_COMPENSATION.large.total,62.76);
 assert.equal(benchmarkCrewRate(5,'unknown'),null);
 assert.equal(benchmarkCrewRate(-1),null);
 assert.equal(benchmarkCrewRate(1.5),null);
});

test('nominal shipment value uses incremental unshipped units, never sums with expense or invents permanent loss',()=>{
 assert.equal(delayedShipmentValue({fulfillment:{peakIncrementalUnshipped:125},unitsPerOrder:10,orderValue:1000}),12500);
 assert.equal(delayedShipmentValue({fulfillment:{peakIncrementalUnshipped:0},unitsPerOrder:10,orderValue:1000}),0);
 assert.equal(delayedShipmentValue({fulfillment:null,unitsPerOrder:10,orderValue:1000}),null);
 assert.equal(delayedShipmentValue({fulfillment:{peakIncrementalUnshipped:125},unitsPerOrder:0,orderValue:1000}),null);
 const p=profileInputs('medium');
 const assetStates=[{asset_id:'machine',scenario_key:'test',state:'STOPPED',back_h:72}];
 const inputs={...p,orders:10,size:10,capacity:120,days:5,shifts:1,qa:72,crew:0,rate:0,baselineReturn:72,earlyEnabled:false,duringEnabled:false,orderValue:1000};
 const run=overrides=>calculatePlantScenario({scenarioKey:'test',assetStates,assetId:'machine',response:'discovered',inputs:{...inputs,...overrides}});
 const a=run({}),b=run({orderValue:2000}),stock=run({inventoryDays:3});
 assert.equal(a.delayedShipmentValueUsd,30000);
 assert.equal(b.delayedShipmentValueUsd,60000);
 assert.equal(a.economics.subtotal,b.economics.subtotal);
 assert.equal(a.economics.completeIncidentCost,null);
 assert.equal(stock.delayedShipmentValueUsd,0);
 assert.equal(a.rolling.permanentLostMarginUsd,null);
});

import {historicalHeadlineCards} from '../src/v5/historicalCases.js';
test('executive view has three sourced relevant cards per incident, while retaining all evidence',()=>{for(const study of HISTORICAL_CASES){const headline=historicalHeadlineCards(study);assert.equal(headline.length,3);assert.equal(new Set(headline.map(r=>r.metric)).size,3);assert.ok(study.reportedCards.length>=4);for(const fact of headline){assert.ok(fact.headlineNote);assert.ok(study.reportedCards.some(r=>r.metric===fact.metric&&r.url===fact.url));}}assert.equal(historicalHeadlineCards(null).length,0);});

// Case vs your plant: documented rows come only from facts already in the case record.
import {caseComparison} from '../src/v5/historicalCases.js';
test('case comparison rows are sourced facts from each case record',()=>{
 for(const c of HISTORICAL_CASES){
  const cmp=caseComparison(c);
  assert.ok(cmp,c.id);
  for(const [row,f] of Object.entries(cmp)){
   if(f===null)continue;
   assert.match(f.url,/^https:\/\//,c.id+' '+row);
   assert.doesNotMatch(f.text,/\u2014/);
  }
  assert.ok(cmp.recovery&&cmp.cost&&cmp.reach,c.id);
  const sources=new Set([...c.reportedCards.map(r=>r.url),...c.observed.map(o=>o.url),c.source,c.replay.source]);
  for(const f of Object.values(cmp))if(f)assert.ok(sources.has(f.url),c.id+': '+f.url+' not among the case sources');
 }
 assert.equal(caseComparison(null),null);
});
