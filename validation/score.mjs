// Holdout scorer for scale-free corporate targets (VALIDATION_PLAN.md Stage C).
//
// Usage:
//   node validation/score.mjs            print the baseline report to stdout
//   node validation/score.mjs --write    rewrite validation/REPORT_BASELINES.md
//
// Any predictor with the shape of validation/baselines.mjs can be scored with
// scorePredictor(). IRMA is wired through irmaPredict() below only after the
// freeze protocol in REPORT_BASELINES.md has been followed.
import {readFileSync, writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {dirname, join} from 'node:path';
import {intervalForecastError} from '../src/v5/publicCalibrationEvidence.js';
import {scoreHoldout} from '../src/v5/recoveryCalibration.js';
import {isDevelopmentCase} from '../src/v5/historicalCases.js';
import {BASELINES, N1_DAYS} from './baselines.mjs';

const here = dirname(fileURLToPath(import.meta.url));
export const SCOPE = 'scale-free-corporate';
export const TARGETS = Object.freeze({
  T1: {kind: 'continuous', label: 'In-period headwind ratio'},
  T2: {kind: 'continuous', label: 'Next-period recovered share'},
  T3: {kind: 'binary', label: 'Catch-up extends past restoration'},
  T4: {kind: 'binary', label: 'Permanent-loss flag'},
  T5: {kind: 'continuous', label: 'Lost production days / outage days'},
  NC: {kind: 'binary', label: 'Negative control: production disruption reported'},
});

/** Minimal RFC 4180 CSV reader (quoted fields, embedded commas and quotes). */
export function parseCsv(text) {
  const rows = []; let row = [], cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); cell = '';
      if (row.some(v => v !== '')) rows.push(row);
      row = [];
    } else cell += ch;
  }
  if (cell !== '' || row.length) { row.push(cell); if (row.some(v => v !== '')) rows.push(row); }
  const [header, ...body] = rows;
  return body.map((r, n) => {
    if (r.length !== header.length) throw new Error(`CSV row ${n + 2} has ${r.length} fields, expected ${header.length}`);
    return Object.fromEntries(header.map((h, i) => [h, r[i]]));
  });
}

export function loadLedger(dir = here) {
  const inputs = parseCsv(readFileSync(join(dir, 'holdout_inputs.csv'), 'utf8'));
  const outcomes = parseCsv(readFileSync(join(dir, 'holdout_outcomes.csv'), 'utf8'));
  const ids = new Set(inputs.map(r => r.incident_id));
  for (const r of [...inputs, ...outcomes]) {
    if (isDevelopmentCase(r.incident_id) || r.role === 'development')
      throw new Error('Development case cannot enter the holdout ledger: ' + r.incident_id);
  }
  for (const o of outcomes) {
    if (!ids.has(o.incident_id)) throw new Error('Outcome without inputs: ' + o.incident_id);
    if (!TARGETS[o.target]) throw new Error('Unknown target ' + o.target);
    if (!o.source_url.startsWith('https://')) throw new Error('Outcome needs a primary source URL: ' + o.incident_id);
  }
  return {inputs, outcomes};
}

const num = v => (v === '' || v === undefined || v === null ? null : Number(v));
const round = (x, d = 3) => (x === null || x === undefined || !Number.isFinite(x) ? null : Math.sign(x) * Math.round(Math.abs(x) * 10 ** d) / 10 ** d);

function scoreContinuous(prediction, o) {
  const observation = {lower: num(o.observed_lower), upper: num(o.observed_upper), upperExclusive: o.upper_exclusive === 'true',
    scope: SCOPE, metric: o.target, unit: o.unit, period: o.incident_id};
  const r = intervalForecastError({prediction: prediction.point, observation, modelScope: SCOPE, modelMetric: o.target,
    modelUnit: o.unit, modelPeriod: o.incident_id, independent: true, outcomeUsedAsInput: false});
  if (r.status !== 'within-reported-range' && r.status !== 'outside-reported-range') return {status: r.status};
  const signed = prediction.point < observation.lower ? -r.distance : r.distance;
  const lo = prediction.lower ?? prediction.point, hi = prediction.upper ?? prediction.point;
  const covered = lo <= observation.upper && hi >= observation.lower && !(observation.upperExclusive && lo >= observation.upper);
  return {status: r.status, error: r.distance, signed, covered, miss: r.status === 'outside-reported-range'};
}
function scoreBinary(prediction, o) {
  const observed = num(o.observed_value);
  const error = Math.abs(prediction.value - observed);
  return {status: 'scored', error, signed: prediction.value - observed, covered: null, miss: error !== 0};
}

/**
 * Score any predictor on the ledger. Errors for continuous targets are the
 * distance from the predicted point to the reported range (0 inside it), never
 * against a fabricated midpoint. Coverage = predicted [lower, upper] overlaps
 * the reported range. Binary error = misclassification (MAE on 0/1).
 * @param {{predict:(row:any)=>any,label?:string}} predictor
 * @param {{filter?:(o:any)=>boolean}} [options]
 */
export function scorePredictor(predictor, {ledger = loadLedger(), filter = () => true} = {}) {
  const byId = Object.fromEntries(ledger.inputs.map(r => [r.incident_id, r]));
  const rows = [];
  for (const o of ledger.outcomes.filter(filter)) {
    const prediction = predictor.predict(byId[o.incident_id])?.[o.target] ?? null;
    if (!prediction) { rows.push({incident: o.incident_id, target: o.target, status: 'no-prediction'}); continue; }
    const s = TARGETS[o.target].kind === 'binary' ? scoreBinary(prediction, o) : scoreContinuous(prediction, o);
    rows.push({incident: o.incident_id, target: o.target, prediction, observed: o.observed_value || `[${o.observed_lower}, ${o.observed_upper}${o.upper_exclusive === 'true' ? ')' : ']'}`, confidence: o.confidence, ...s});
  }
  const metrics = Object.keys(TARGETS).map(target => {
    const scored = rows.filter(r => r.target === target && r.error !== undefined);
    const n = scored.length;
    const covered = scored.filter(r => r.covered !== null);
    return {target, label: TARGETS[target].label, kind: TARGETS[target].kind, n,
      notPredicted: rows.filter(r => r.target === target && r.status === 'no-prediction').length,
      mae: n ? round(scored.reduce((s, r) => s + r.error, 0) / n) : null,
      bias: n ? round(scored.reduce((s, r) => s + r.signed, 0) / n) : null,
      coverage: covered.length ? `${covered.filter(r => r.covered).length}/${covered.length}` : null,
      misses: scored.filter(r => r.miss).map(r => r.incident)};
  });
  return {label: predictor.label, rows, metrics};
}

/** Ledger rows in scoreHoldout format for point observations only (no fabricated midpoints). */
export function holdoutLedgerRows(predictor, {ledger = loadLedger(), modelVersion, frozenAt, outcomeAt}) {
  const byId = Object.fromEntries(ledger.inputs.map(r => [r.incident_id, r]));
  return ledger.outcomes.filter(o => o.observed_value !== '' && TARGETS[o.target].kind === 'continuous').flatMap(o => {
    const p = predictor.predict(byId[o.incident_id])?.[o.target];
    if (!p) return [];
    return [{siteId: o.incident_id, incidentId: o.incident_id, metric: o.target, unit: o.unit, period: o.incident_id, modelVersion,
      observationSource: o.source_url, predictionFrozenAt: frozenAt, outcomeAvailableAt: outcomeAt, independent: true, outcomeUsedAsInput: false,
      modelScope: o.incident_id, observationScope: o.incident_id, modelMetric: o.target, observationMetric: o.target, modelUnit: o.unit,
      observationUnit: o.unit, modelPeriod: o.incident_id, observationPeriod: o.incident_id, predicted: p.point, observed: num(o.observed_value)}];
  });
}

/**
 * IRMA adapter stub. The PM wires this after the model PR merges, following the
 * freeze protocol in REPORT_BASELINES.md: commit the model version and the
 * parameter hash first, then run the scorer. Until then it predicts nothing and
 * the scorer reports every target as 'no-prediction'.
 * @param {Record<string,string>} _row one holdout_inputs.csv row
 * @returns {null|Record<string, {point:number,lower:number,upper:number}|{value:0|1}>}
 */
export function irmaPredict(_row) {
  return null;
}
export const IRMA = Object.freeze({label: 'IRMA (not wired; awaiting frozen model version)', predict: irmaPredict, frozen: null});

const fmt = x => (x === null || x === undefined ? 'n/a' : String(x));
const predText = p => (p.value !== undefined ? String(p.value) : p.lower === p.upper ? String(round(p.point)) : `${round(p.point)} [${round(p.lower)}, ${round(p.upper)}]`);

export function baselineReport() {
  const ledger = loadLedger();
  const results = Object.values(BASELINES).map(b => scorePredictor(b, {ledger}));
  const unapproved = ledger.outcomes.filter(o => o.pre2025_source === 'true' && !o.owner_approval.startsWith('approved'));
  if (unapproved.length) throw new Error('Pre-2025 outcome rows without owner approval: ' + unapproved.map(o => o.incident_id).join(', '));
  const irma = scorePredictor(IRMA, {ledger});
  const guard = scoreHoldout([
    ...holdoutLedgerRows(BASELINES.N3, {ledger, modelVersion: 'baseline-N3', frozenAt: '2026-11-28T00:00:00Z', outcomeAt: '2026-11-28T00:00:01Z'}),
    {siteId: 'boston-scientific-2026', incidentId: 'boston-scientific-2026', role: 'development', metric: 'T2', unit: 'ratio', period: 'x', modelVersion: 'baseline-N3'},
  ], {minimumIndependentSites: 2});
  const L = [];
  L.push('# Baseline scores on the scale-free holdout ledger', '');
  L.push('Generated by `node validation/score.mjs --write`. Do not edit by hand. Ledger: `validation/holdout_inputs.csv`, `validation/holdout_outcomes.csv` (8 incidents, ' + ledger.outcomes.length + ' outcome rows). Sources accessed 2026-11-28.', '');
  L.push('These are rules of thumb, not IRMA. They set the bar IRMA has to clear. IRMA is not scored yet: `irmaPredict` is a stub until the model PR merges and the freeze protocol below is followed.', '');
  L.push('## How to read the table', '');
  L.push('- n: outcome rows the predictor addressed. Not predicted: rows where the disclosed inputs were not enough for that rule.');
  L.push('- MAE: continuous targets, mean distance from the predicted point to the reported range (0 when inside it; no midpoint is invented). Binary targets, misclassification rate.');
  L.push('- Bias: mean signed error (positive = predicts too high).');
  L.push('- Coverage: predicted low to high range overlaps the reported range (continuous only).');
  L.push('- With at most 3 observations per target, none of these numbers is an accuracy statistic. They show which rules fail and where.', '');
  L.push(`N1 rule detail: Sophos 2025 median bin "${N1_DAYS.bin}" gives ${N1_DAYS.lower} to ${N1_DAYS.upper} days, point ${N1_DAYS.point}; in-period loss is capped at the days left in the period.`, '');
  L.push('## All holdout rows', '');
  L.push('| Target | Baseline | n | Not predicted | MAE | Bias | Coverage | Misses |', '|---|---|---|---|---|---|---|---|');
  for (const r of results) for (const m of r.metrics)
    L.push(`| ${m.target} ${m.label} | ${r.label.split(' ')[0]} | ${m.n} | ${m.notPredicted} | ${fmt(m.mae)} | ${fmt(m.bias)} | ${fmt(m.coverage)} | ${m.misses.join(', ') || 'none'} |`);
  L.push('', '## Every scored row', '');
  L.push('| Incident | Target | Observed | Confidence | N1 | N2 | N3 |', '|---|---|---|---|---|---|---|');
  for (const [i, row] of results[0].rows.entries()) {
    const cell = r => (r.status === 'no-prediction' ? 'no prediction' : `${predText(r.prediction)}${r.miss ? ' (miss)' : ''}`);
    L.push(`| ${row.incident} | ${row.target} | ${row.observed ?? 'n/a'} | ${row.confidence ?? ''} | ${cell(results[0].rows[i])} | ${cell(results[1].rows[i])} | ${cell(results[2].rows[i])} |`);
  }
  L.push('', '## Source approval', '');
  L.push('Owner principle (2026-11-28): the 2025-or-later rule applies to website copy only; pre-2025 sources are allowed for validation data. Every pre-2025 row is marked approved-2026-11-28 and the pre2025_source flag is informational. The JBS source is a 2025 filing.');
  L.push('', '## IRMA', '');
  L.push(`Status: ${irma.rows.every(r => r.status === 'no-prediction') ? 'not scored; adapter is a stub' : 'scored'} (${irma.rows.length} rows, all no-prediction).`, '');
  L.push('## Ledger gate check (src/v5 scoreHoldout)', '');
  L.push(`Point-valued continuous rows fed to scoreHoldout: accepted ${guard.accepted}, rejected ${guard.rejected} (of which development cases ${guard.developmentRejected}). Status: ${guard.status}. Group statuses: ${guard.groups.map(g => g.key + ' = ' + g.status).join('; ') || 'none'}.`, '');
  L.push('Only MKS T2 is a single reported value, so scoreHoldout reports insufficient independent sites. Range-valued observations are scored above with intervalForecastError distances instead of invented midpoints.', '');
  L.push('## Findings', '');
  L.push('- N2 and N3 both put the whole gross at-risk amount into the period (T1 = 1). Mondelez and Brunswick reported about half of it (0.51 to 0.53, 0.44 to 0.47), so both rules overstate the in-period loss by about 0.5.');
  L.push('- N3 (full recovery) misses every permanent-loss row: Mondelez, Brunswick and Merck all reported some revenue as not recovered. N1 and N2 (no recovery) miss every catch-up row and the MKS and Mondelez recovery rows; they are right only for Brunswick, which recovered almost nothing in the next quarter.');
  L.push('- Observed next-period recovery runs from 0 to 0.06 (Brunswick) through 0.24 to 0.29 (Mondelez, net) to 0.75 (MKS). Neither 0 nor 1 is a good default, which is the gap a backlog and catch-up model has to fill.');
  L.push('- N1 lands inside the Brunswick T1 range only because its 4-day point divided by the 9-day outage happens to fall near the reported ratio. That match carries no information about recovery dynamics.');
  L.push('- The negative control (Johnson Controls) is missed by every baseline: none of them distinguishes a business-application incident from a production outage.', '');
  L.push('## Freeze protocol for scoring IRMA', '');
  L.push('1. Merge the model PR. Record the commit SHA as the model version.');
  L.push('2. Compute the parameter hash: `sha256sum src/v5/v5_compact_reference.json src/v5/plantProfiles.js src/v5/industryBenchmarks.js` plus every file the adapter reads; concatenate the digests in path order and hash again.');
  L.push('3. Write the adapter `irmaPredict` and the incident-to-input mapping, using only columns of holdout_inputs.csv. Do not open holdout_outcomes.csv while doing this.');
  L.push('4. Commit adapter, model SHA and parameter hash together in `validation/ledger_frozen_<sha>.json` before running the scorer. That commit timestamp is predictionFrozenAt.');
  L.push('5. Run `node validation/score.mjs --write`. Report every miss. Do not change parameters after seeing results; if you do, the touched incidents move to the development set and the count drops.');
  L.push('', 'Disclosure: the outcomes in this ledger are already committed, so the freeze cannot be blind for anyone who has read them. The scored report must say who wrote the adapter and whether they had read holdout_outcomes.csv first.', '');
  return {markdown: L.join('\n'), results, guard};
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const {markdown} = baselineReport();
  if (process.argv.includes('--write')) writeFileSync(join(here, 'REPORT_BASELINES.md'), markdown);
  else process.stdout.write(markdown);
}
