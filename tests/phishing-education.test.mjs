import test from 'node:test';
import assert from 'node:assert/strict';
import {incidentById,evidenceForIncident,makeIncidentStages} from '../src/v5/incidentLibrary.js';

test('phishing-to-production teaches conditional, evidence-linked transitions',()=>{
 const caseStudy=incidentById('phishing-to-production');
 assert.equal(caseStudy.pathId,'IT_TO_OT');
 assert.match(caseStudy.conditional,/does not prove.*reachable/);
 const links=evidenceForIncident(caseStudy.id);
 assert.ok(links.some(s=>s.url==='https://attack.mitre.org/techniques/T1566/'));
 assert.ok(links.some(s=>s.url==='https://attack.mitre.org/techniques/T0822/'));
 assert.ok(links.some(s=>s.url==='https://attack.mitre.org/techniques/T0843/'));
 const stages=makeIncidentStages(caseStudy,{blocked:false},{},null);
 assert.equal(stages.length,5);
 assert.match(stages[2].detail,/OT bridge is NOT automatic/);
 assert.match(stages[3].detail,/Direct OT effects require separate evidence/);
});
test('blocked pathway cannot be presented as direct PLC compromise',()=>{
 const c=incidentById('phishing-to-production');
 const stages=makeIncidentStages(c,{blocked:true},{},null);
 assert.match(stages[4].detail,/blocked hypothetical path/);
 assert.doesNotMatch(stages[3].detail,/verified compromise/i);
});
