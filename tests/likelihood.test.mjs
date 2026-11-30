// How often: listed-victim floor and expected annual cost at that floor.
import test from 'node:test';
import assert from 'node:assert/strict';
import {likelihoodFloor,LISTED_ANNUAL_RATE,US_MANUFACTURING_RANSOMWARE_2025,US_MANUFACTURING_ESTABLISHMENTS,LIKELIHOOD_ASSUMPTION} from '../src/v5/likelihood.js';
import {TRUE_COST_ASSUMPTIONS} from '../src/v5/trueCost.js';
import {likelihoodLine} from '../src/ui/trueCostPresentation.js';

test('rate is incidents over establishments, about 1 in 400',()=>{
 assert.equal(US_MANUFACTURING_ESTABLISHMENTS.count,286626);
 assert.equal(US_MANUFACTURING_RANSOMWARE_2025.incidents,713);
 assert.ok(Math.abs(LISTED_ANNUAL_RATE-713/286626)<1e-12);
 assert.equal(likelihoodFloor(1).oneIn,400);
 // Cross-check source is the same order of magnitude when annualized.
 const annualized=US_MANUFACTURING_RANSOMWARE_2025.crossCheck.incidents*12/7;
 assert.ok(annualized/US_MANUFACTURING_RANSOMWARE_2025.incidents>0.5&&annualized/US_MANUFACTURING_RANSOMWARE_2025.incidents<2);
});

test('expected annual cost and ten-year chance',()=>{
 const f=likelihoodFloor(108100);
 assert.ok(Math.abs(f.expectedAnnualCostUsd-108100*713/286626)<1e-6);
 assert.ok(Math.abs(f.chanceOverYears-(1-Math.pow(1-713/286626,10)))<1e-12);
 assert.ok(f.chanceOverYears>0.024&&f.chanceOverYears<0.025);
 assert.equal(likelihoodFloor(null).expectedAnnualCostUsd,null);
 assert.equal(likelihoodFloor(0).expectedAnnualCostUsd,null);
 // Monotonic in cost.
 assert.ok(likelihoodFloor(200000).expectedAnnualCostUsd>f.expectedAnnualCostUsd);
});

test('page line states the floor, both biases, and no em dash',()=>{
 const line=likelihoodLine(108100);
 assert.match(line,/^How often: at least 1 in 400 US manufacturing sites a year is a publicly listed ransomware victim \(713 incidents in 2025 across 286,626 sites\)\. At that rate this plant expects \$270 a year in true cost and a 2\.5% chance of at least one incident in 10 years\./);
 assert.match(line,/Unlisted incidents push the real rate up; listed ones that did not stop production push it down\.$/);
 assert.doesNotMatch(line,/—/);
 assert.equal(likelihoodLine(null),null);
});

test('listed as a sourced assumption, not a forecast',()=>{
 assert.ok(TRUE_COST_ASSUMPTIONS.includes(LIKELIHOOD_ASSUMPTION));
 assert.equal(LIKELIHOOD_ASSUMPTION.basis,'source');
 assert.match(LIKELIHOOD_ASSUMPTION.source,/^https:\/\//);
 assert.match(LIKELIHOOD_ASSUMPTION.rationale,/Not this plant's forecast/);
});
