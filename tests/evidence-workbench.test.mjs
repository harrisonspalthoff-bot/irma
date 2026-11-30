import test from 'node:test';
import assert from 'node:assert/strict';
import {INCIDENTS,EVIDENCE_SOURCES,incidentById,evidenceForIncident,makeIncidentStages} from '../src/v5/incidentLibrary.js';
import {formatBandShare} from '../src/v5/posture.js';
import {ASSESSMENT_FIELDS,normalizeAssessment,assessmentStatus,contributionWorksheet,encodeAssessment,decodeAssessment} from '../src/v5/plantAssessment.js';
import {compareRecoveryBands,interventionEvidence} from '../src/v5/intervention.js';

test('eight researched narratives use only existing generalized pathways',()=>{
 assert.equal(INCIDENTS.length,8);
 const known=new Set(['IT_ONLY','IT_TO_OT','OT_SEVERE','IT_ONLY_DISCONNECT','WORST_CASE']);
 assert.equal(new Set(INCIDENTS.map(x=>x.id)).size,8);
 for(const incident of INCIDENTS){
  assert.ok(known.has(incident.pathId));
  assert.ok(incident.conditional.length>25);
  if(incident.observedExample){assert.ok(evidenceForIncident(incident.id).some(s=>s.id===incident.observedExample.sourceId));assert.match(incident.observedExample.summary,/2026/);}
  assert.ok(evidenceForIncident(incident.id).length>=2);
  for(const source of evidenceForIncident(incident.id)){
   assert.ok(source.url.startsWith('https://'));
   assert.ok(Object.hasOwn(EVIDENCE_SOURCES,source.id));
   assert.ok(source.kind);
  }
 }
 assert.equal(incidentById('not-existent'),null);
 assert.equal(incidentById('business-it-outage').pathId,'IT_ONLY');
 assert.equal(incidentById('business-it-outage').observedExample.sourceId,'boston_sec_2026');
 assert.equal(incidentById('precautionary-isolation').observedExample.role,'contrasting outcome');
});

test('timeline only promotes actual source-matched asset states and keeps timestamps unknown',()=>{
 const board={blocked:false,cost:{value:'$100–$200'},orders:{value:'2–3'},recovery:{available:false,value:'Not modeled'}};
 const incident=INCIDENTS[0];
 const unknown=makeIncidentStages(incident,board,null,null);
 assert.equal(unknown.length,5);
 assert.match(unknown[2].detail,/not established/);
 assert.match(unknown[4].detail,/not modeled/);
 const modeled=makeIncidentStages(incident,board,[{state:'DIRECT'},{state:'OK'},{state:'BLOCKED'}],{production_back_h:24});
 assert.match(modeled[2].detail,/2 source-matched/);
 assert.match(modeled[4].detail,/hour 24/);
 const blocked=makeIncidentStages(incident,{...board,blocked:true},[{state:'DIRECT'}],null);
 assert.match(blocked[2].detail,/blocked/);
});

test('plant assessment distinguishes customer statements from validated consequences',()=>{
 const v=normalizeAssessment({sector:' Precision machining ',shifts:'2',origin:'customer-stated'});
 assert.equal(v.sector,'Precision machining');
 assert.equal(v.shifts,'2');
 const status=assessmentStatus(v);
 assert.equal(status.completed,2);
 assert.equal(status.total,ASSESSMENT_FIELDS.length);
 assert.equal(status.canClaimCustomerSpecific,false);
 assert.throws(()=>normalizeAssessment({shifts:'0'}),/shifts/i);
 assert.throws(()=>normalizeAssessment({shifts:'3.5'}),/shifts/i);
 assert.throws(()=>normalizeAssessment({sector:'a'.repeat(161)}),/160/);
 assert.equal(normalizeAssessment({origin:'not-valid'}).origin,'unassessed');
});

test('intervention time never generates savings and checks invalid chronology',()=>{
 const early=interventionEvidence({detectedAtHours:0.5,containedAtHours:1,stoppageAtHours:4});
 const late=interventionEvidence({detectedAtHours:3,containedAtHours:9,stoppageAtHours:4});
 assert.equal(early.beforeConstraint,true);
 assert.equal(late.beforeConstraint,false);
 assert.equal(early.modeledAvoidedLossUsd,null);
 assert.equal(late.modeledAvoidedLossUsd,null);
 assert.equal(interventionEvidence().beforeConstraint,null);
 assert.throws(()=>interventionEvidence({detectedAtHours:8,containedAtHours:2}),/precede detection/);
 assert.throws(()=>interventionEvidence({detectedAtHours:-1}),/nonnegative/);
});

test('recovery comparison does not mislabel a source band difference as detection savings',()=>{
 const profile={outcomes:['DAY','WEEK','MONTH','QUARTER','BEYOND'].map((band_id,i)=>({
  band_id,path_id:'IT_ONLY',path_open:true,profile_key:'sample',cost_min_usd:i?100*i:0,cost_max_usd:i?200*i:0,production_back_min_h:i,production_back_max_h:i*2,late_orders_min:i,late_orders_max:i*3
 }))};
 const result=compareRecoveryBands(profile,'IT_ONLY','DAY','WEEK');
 assert.equal(result.left.costs[0],0);
 assert.equal(result.right.costs[0],100);
 assert.equal(result.causalSavings,null);
 assert.throws(()=>compareRecoveryBands(profile,'IT_ONLY','NOT_A_BAND','WEEK'),/Unknown recovery band/);
 const beyond={...profile,outcomes:profile.outcomes.map(x=>x.band_id==='BEYOND'?{...x,cost_min_usd:null,cost_max_usd:null}:x)};
 assert.deepEqual(compareRecoveryBands(beyond,'IT_ONLY','DAY','BEYOND').right.costs,[null,null]);
});

test('customer-provided contribution worksheet is mathematically exact but never a total breach cost',()=>{
 const x=contributionWorksheet({unitsPerHour:'12',contributionPerUnit:'85',interruptedHours:'16',unrecoverableShare:'40',origin:'customer-stated'});
 assert.equal(x.complete,true);
 assert.equal(x.amountUsd,6528);
 assert.match(x.basis,/not verified/i);
 assert.equal(contributionWorksheet({unitsPerHour:'12'}).amountUsd,null);
 assert.equal(contributionWorksheet({unitsPerHour:'0',contributionPerUnit:'85',interruptedHours:'16',unrecoverableShare:'40'}).amountUsd,0);
 assert.equal(contributionWorksheet({unitsPerHour:'12',contributionPerUnit:'85',interruptedHours:'16',unrecoverableShare:'0'}).amountUsd,0);
 assert.throws(()=>contributionWorksheet({unrecoverableShare:'101'}),/0 to 100/);
 assert.throws(()=>contributionWorksheet({contributionPerUnit:'-1'}),/nonnegative/);
 assert.throws(()=>contributionWorksheet({unitsPerHour:'999999999',contributionPerUnit:'999999999',interruptedHours:'999999999',unrecoverableShare:'100'}),/range/);
});

// Keep the displayed incident count derived from the actual library to avoid stale labels.
import {readFileSync} from 'node:fs';
test('incident selector count is dynamic, not obsolete copy',()=>{const ui=readFileSync(new URL('../src/ui/StepFlow.tsx',import.meta.url),'utf8');assert.match(ui,/aria-label="Specific incident mechanism"/);assert.match(ui,/INCIDENTS\.map\(/);assert.match(ui,/PRIMARY_INCIDENTS\.map\(/);assert.doesNotMatch(ui,/experience-case-number/);});

test('browser discovery export/import round-trips without upgrading evidence provenance',()=>{
 const source={sector:'Machining',shifts:'2',unitsPerHour:'12',contributionPerUnit:'85',interruptedHours:'16',unrecoverableShare:'40',origin:'document-verified'};
 const encoded=encodeAssessment(source);
 const restored=decodeAssessment(encoded);
 assert.equal(restored.sector,'Machining');
 assert.equal(restored.unitsPerHour,'12');
 assert.equal(restored.unrecoverableShare,'40');
 assert.equal(restored.origin,'customer-stated');
 assert.equal(contributionWorksheet(restored).amountUsd,6528);
 assert.throws(()=>decodeAssessment('not json'),/valid JSON/);
 assert.throws(()=>decodeAssessment(JSON.stringify({schema:'irma-site-discovery',version:99,data:{}})),/Unsupported/);
 assert.throws(()=>decodeAssessment(JSON.stringify({schema:'irma-site-discovery',version:1,data:{unknownToken:'x'}})),/Unexpected/);
 assert.throws(()=>decodeAssessment(JSON.stringify({schema:'irma-site-discovery',version:1,data:{unrecoverableShare:'120'}})),/0 to 100/);
 assert.throws(()=>decodeAssessment(JSON.stringify({schema:'irma-site-discovery',version:1,data:{sector:'A'.repeat(161)}})),/160/);
});


test('recovery share display preserves missing values without inventing zero',()=>{
 assert.equal(formatBandShare(null),'Not published');
 assert.equal(formatBandShare(undefined),'Not published');
 assert.equal(formatBandShare(''),'Not published');
 assert.equal(formatBandShare('  '),'Not published');
 assert.equal(formatBandShare('not a number'),'Not published');
 assert.equal(formatBandShare(0),'0%');
 assert.equal(formatBandShare('37.5'),'37.5%');
 assert.equal(formatBandShare(100),'100%');
 assert.equal(formatBandShare(101),'Not published');
 assert.equal(formatBandShare(-1),'Not published');
});
