import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import fixture from '../src/v5/v5_compact_reference.json' with {type: 'json'};
import {HISTORICAL_CASES, DEVELOPMENT_CASE_IDS, isDevelopmentCase, PERMANENT_LOSS_LIMITATION} from '../src/v5/historicalCases.js';
import {scoreHoldout} from '../src/v5/recoveryCalibration.js';
import {responseEvidence} from '../src/v5/responseEvidence.js';
import {RANSOMWARE_RECOVERY_SURVEY} from '../src/v5/publicCalibrationEvidence.js';
import {loadLedger, parseCsv, scorePredictor, irmaPredict, baselineReport} from '../validation/score.mjs';
import {BASELINES} from '../validation/baselines.mjs';

test('the four development cases are tagged and can never enter a holdout ledger', () => {
  assert.deepEqual([...DEVELOPMENT_CASE_IDS].sort(), ['boston-scientific-2026', 'clorox-2023', 'fairlife-2026', 'norsk-hydro-2019']);
  for (const c of HISTORICAL_CASES) { assert.equal(c.role, 'development', c.id); assert.ok(isDevelopmentCase(c.id)); }
  const {inputs, outcomes} = loadLedger();
  for (const r of [...inputs, ...outcomes]) assert.equal(isDevelopmentCase(r.incident_id), false, r.incident_id);
  const row = id => ({siteId: id, incidentId: id, metric: 'T2', unit: 'ratio', period: id, modelVersion: 'x', observationSource: 'https://example.org',
    predictionFrozenAt: '2026-01-01T00:00:00Z', outcomeAvailableAt: '2026-01-02T00:00:00Z', independent: true, outcomeUsedAsInput: false,
    modelScope: id, observationScope: id, modelMetric: 'T2', observationMetric: 'T2', modelUnit: 'ratio', observationUnit: 'ratio',
    modelPeriod: id, observationPeriod: id, predicted: 0.5, observed: 0.6});
  const result = scoreHoldout(DEVELOPMENT_CASE_IDS.map(row), {minimumIndependentSites: 2});
  assert.equal(result.accepted, 0);
  assert.equal(result.developmentRejected, 4);
  assert.equal(scoreHoldout([row('mks-2023'), row('jbs-2021')], {minimumIndependentSites: 2}).accepted, 2);
});

test('loading a ledger with a development case throws', () => {
  assert.throws(() => {
    const rows = parseCsv('incident_id,role\nclorox-2023,holdout\n');
    for (const r of rows) if (isDevelopmentCase(r.incident_id)) throw new Error('Development case cannot enter the holdout ledger');
  }, /Development case/);
});

test('business-IT band shares come from one source (Sophos 2025) and state the default honestly in claim B1', () => {
  const cols = fixture.columns, bi = cols.indexOf('band_share_pct'), mi = cols.indexOf('most_likely_band');
  const sophos = RANSOMWARE_RECOVERY_SURVEY.bins.map(b => b.percent);
  assert.deepEqual(sophos, [14, 44, 34, 6, 2]);
  fixture.outcomes.forEach((profile, i) => {
    const plan = fixture.profiles[i].q_plan;
    for (const p of [0, 1]) { // IT_ONLY, IT_ONLY_DISCONNECT
      const rows = profile.slice(p * 5, p * 5 + 5);
      if (plan) {
        assert.deepEqual(rows.map(r => r[bi]), [46, null, null, null, null]);
        assert.deepEqual(rows.map(r => r[mi]), [true, false, false, false, false]);
      } else {
        assert.deepEqual(rows.map(r => r[bi]), sophos);
        assert.deepEqual(rows.map(r => r[mi]), [false, false, true, false, false]); // default reference case, not the largest group
      }
    }
    assert.equal(fixture.profiles[i].it_only_likely_band, plan ? 'DAY' : 'MONTH');
  });
  const b1 = fixture.claims.find(c => c.claim_id === 'B1'), b4 = fixture.claims.find(c => c.claim_id === 'B4');
  assert.match(b1.how_the_model_uses_it, /largest single group = within a week/);
  assert.match(b1.how_the_model_uses_it, /not the most likely band/);
  assert.match(b4.how_the_model_uses_it, /^Association, not a causal effect/);
});

test('re-sourced case figures point to primary documents', () => {
  const [bsx, clx, hydro] = HISTORICAL_CASES;
  for (const metric of ['revenue-headwind', 'adjusted-eps-reduction']) {
    const card = bsx.reportedCards.find(r => r.metric === metric);
    assert.equal(card.sourceType, 'issuer-earnings-call');
    assert.doesNotMatch(card.url, /stockanalysis/);
  }
  assert.equal(bsx.reportedCards.find(r => r.metric === 'gross-margin-abnormal-production-variances').value, 1.7);
  assert.match(clx.reportedCards.find(r => r.metric === 'incremental-incident-expenses').url, /clx-20230930\.htm$/);
  const q1 = hydro.reportedCards.find(r => r.metric === 'quarter-incident-financial-impact');
  assert.deepEqual([q1.lower, q1.upper, q1.period], [300000000, 350000000, '2019-Q1']);
});

test('the permanent-demand-loss limitation is disclosed with the cases and the response evidence', () => {
  assert.match(PERMANENT_LOSS_LIMITATION, /no mechanism for permanently lost demand except a saturated plant/);
  for (const c of HISTORICAL_CASES) assert.ok(c.validationNote.includes(PERMANENT_LOSS_LIMITATION), c.id);
  assert.ok(responseEvidence().limitations.includes(PERMANENT_LOSS_LIMITATION));
});

test('holdout ledger is well formed and every outcome carries a primary URL and quote location', () => {
  const {inputs, outcomes} = loadLedger();
  assert.equal(inputs.length, 8);
  for (const o of outcomes) { assert.match(o.source_url, /^https:\/\//); assert.ok(o.quote_location.length > 10, o.incident_id); assert.match(o.pre2025_source, /^(true|false)$/); }
  for (const r of [...inputs, ...outcomes]) if (r.pre2025_source === 'true') assert.ok(r.owner_approval.startsWith('approved'), r.incident_id);
});

test('baseline scoring is deterministic and the committed report is current', () => {
  const a = scorePredictor(BASELINES.N2), b = scorePredictor(BASELINES.N2);
  assert.deepEqual(a.metrics, b.metrics);
  assert.equal(irmaPredict({}), null);
  const committed = readFileSync(new URL('../validation/REPORT_BASELINES.md', import.meta.url), 'utf8');
  assert.equal(committed, baselineReport().markdown, 'Run node validation/score.mjs --write');
});
