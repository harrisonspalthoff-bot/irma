// Naive comparison baselines (VALIDATION_PLAN.md Stage B). Each is a rule of
// thumb, not a fitted model, so no parameter is tuned on holdout outcomes.
// A predictor maps one holdout_inputs.csv row to predictions per target:
//   continuous: {point, lower, upper}   binary: {value: 0|1}
// A predictor returns null for a target it cannot address from the inputs.
import {RANSOMWARE_RECOVERY_SURVEY} from '../src/v5/publicCalibrationEvidence.js';

const num = v => (v === '' || v === null || v === undefined ? null : Number(v));

// N1 survey median: Sophos 2025 manufacturing (n=332). The median falls in the
// 'up to a week' bin (14% cumulative before it, 58% after it), so the rule
// predicts a 1 to 7 day outage, point 4 days (bin midpoint), with no backlog
// dynamics and no recovery.
const bins = RANSOMWARE_RECOVERY_SURVEY.bins;
let cumulative = 0, medianBin = null, lowerEdge = 0;
for (const bin of bins) { if (cumulative + bin.percent >= 50) { medianBin = bin; break; } cumulative += bin.percent; lowerEdge = bin.upper; }
export const N1_DAYS = Object.freeze({lower: lowerEdge, upper: medianBin.upper, point: (lowerEdge + medianBin.upper) / 2, bin: medianBin.label, source: RANSOMWARE_RECOVERY_SURVEY.source});

export const BASELINES = Object.freeze({
  N1: {
    label: 'N1 survey median (Sophos 2025: 1 to 7 days, no recovery)',
    predict(row) {
      const d = num(row.in_period_outage_days), toEnd = num(row.days_incident_to_period_end);
      const cap = x => (toEnd === null ? x : Math.min(x, toEnd));
      const ratio = x => (d ? cap(x) / d : null);
      return {
        T1: d && num(row.prior_period_revenue_usd_m) ? {point: ratio(N1_DAYS.point), lower: ratio(N1_DAYS.lower), upper: ratio(N1_DAYS.upper)} : null,
        T2: {point: 0, lower: 0, upper: 0},
        T3: {value: 0},
        T4: {value: 1},
        T5: d ? {point: N1_DAYS.point / d, lower: N1_DAYS.lower / d, upper: N1_DAYS.upper / d} : null,
        NC: {value: 1},
      };
    },
  },
  N2: {
    label: 'N2 gross at-risk (days x daily revenue, nothing recovered)',
    predict(row) {
      const d = num(row.in_period_outage_days);
      return {
        T1: d && num(row.prior_period_revenue_usd_m) ? {point: 1, lower: 1, upper: 1} : null,
        T2: {point: 0, lower: 0, upper: 0},
        T3: {value: 0},
        T4: {value: 1},
        T5: d ? {point: 1, lower: 1, upper: 1} : null,
        NC: {value: 1},
      };
    },
  },
  N3: {
    label: 'N3 full timing shift (all delayed revenue recovered next period)',
    predict(row) {
      const d = num(row.in_period_outage_days);
      return {
        T1: d && num(row.prior_period_revenue_usd_m) ? {point: 1, lower: 1, upper: 1} : null,
        T2: {point: 1, lower: 1, upper: 1},
        T3: {value: 1},
        T4: {value: 0},
        T5: d ? {point: 0, lower: 0, upper: 0} : null,
        NC: {value: 1},
      };
    },
  },
});
