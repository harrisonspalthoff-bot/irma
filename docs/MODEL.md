# Model

How IRMA turns an incident into plant consequences.

## Purpose and scope

IRMA is a scenario calculator. The user describes a plant and chooses an incident path and a detection timing. Recovery time is not a user choice: IRMA derives a typical and a bad case from published survey distributions and shows how each outage moves through restart, backlog, catch-up, shipping, and the true cost of the disruption on a 21-asset reference floor.

It is not a forecast of downtime, a probability of attack, a measure of what detection or security spending saves, or an engineering, safety, or legal assessment.

## Data layers

| Layer | What it is | Where |
| --- | --- | --- |
| V5 reference template | Fictional machine-shop template (`TP1_DIB_TIER2_MACHINE_SHOP`): 21 assets, 16 dependency edges, blast-radius levels 0 to 7, 512 posture profiles, 672 precomputed scenario runs with order examples | Foundry datasets; synthetic snapshot `src/v5/v5_compact_reference.json` (source package SHA-256 `a5dec82f591bf677bb176f1736d567bc63bf6d3ef181e39068b1d65493039f67`) |
| Plant inputs | Eight primary inputs: orders per day, units per order, schedule, capacity, extra capacity for catch-up, contribution per unit, idle crew cost, penalty rate (opt-in). Advanced inputs behind disclosures, including outside response and legal quotes. Presets: the average 2022 Economic Census machine shop (NAICS 332710) with 20 to 49, 50 to 99, and 100 to 249 employees | `src/v5/plantProfiles.js`, Configure plant drawer |
| Restoration classes and assumptions | Ready hour per asset class relative to business IT restoration | `src/v5/restorationClasses.js` |
| Rates and benchmarks | BLS ECEC June 2026 manufacturing compensation; V5 F1 machine-shop rates; NetDiligence 2025 forensics and legal averages by revenue band | `src/v5/industryBenchmarks.js` |
| Recovery surveys | Sophos 2025 manufacturing (IT paths) and SANS 2026 OT (OT path, unverified) recovery bins | `src/v5/recoveryRange.js` |
| Public evidence | Company case figures, survey recovery distributions, Census and Fed context | `src/v5/historicalCases.js`, `src/v5/publicCalibrationEvidence.js` |

## Calculation path

`configuredRun` (`src/v5/configuredRun.js`) is the one calculation behind every configured number in the UI. The UI calls it once per detection timing at the typical band, once at the bad band for the selected timing, and in lean form for the 90-day case and the faster-response scenario. `trueCost` (`src/v5/trueCost.js`) and `responseSpeedValue` (`src/v5/responseSpeedValue.js`) read those summaries.

0. Recovery range (`deriveRecoveryRange`). Typical = the survey band that holds the median incident; bad case = the band that holds the 90th percentile; both capped at 90 days and set to the slow end of the band. IT only, plant disconnect, IT to OT, and physical damage use Sophos 2025 manufacturing (n=332): typical 1 week (58% recovered within a week), bad case 30 days (92% within a month). OT uses SANS 2026 containment to remediation: typical 30 days, bad case 90 days, tagged "Unverified source data" until the owner checks the bins. Plant inputs cannot change the range. IT to OT uses Sophos, not SANS, because R there is business IT restoration and the class offsets add plant servers and controllers; the compact reference and Foundry `band_share_pct` for that path still carry SANS shares and are not read for the range.

1. Scope. IT only uses template blast-radius level 2 (laptops, email, file share, ERP). IT to OT uses level 5 (adds identity and the plant servers MES, DNC, and QMS, with the IT/OT firewall contained). OT uses a separate OT-only ladder (`OT_ONLY_PROPAGATION_LEVELS`): the robot cell controller program is changed, then the plant network is isolated from business IT, then the CNC program server (DNC) is quarantined. Business IT stays up on the OT path, so orders are taken, finished goods ship, and invoices post (`businessItAffected` is false). Template level 6 is kept only as a non-UI ladder (`scopeLadder:'template'`).
2. Detection timing. Early warning stops two propagation steps short of full scope, during disruption one step short, at outage is full scope, and later detection is full scope with the fast end of the next longer restoration category. At 90 days there is no longer category, so later detection shows "no modeled difference" and says so. Earlier detection narrows scope only; it does not shorten R (assumption `detection-restoration`).
3. Restoration. Each affected asset gets a ready hour from its class, relative to R, the derived restoration hour (1 day 24 h, 1 week 168 h, 30 days 720 h, 90 days 2,160 h; an internal `restoreHoursOverride` replaces R for the faster-response scenario only). For IT paths R is business IT restoration; for OT it is the time until the affected plant systems are declared clean. Plant servers return at R + 48 h, controllers at R + 216 h, damaged equipment after a 14-day spare and requalification. Nothing returns before what it needs.
4. Gates. Job release needs MES, plus ERP and the firewall for orders not already released. Program load needs DNC, robot-loaded mills need the cell controller, inspection needs QMS and the CMM, and shipping needs ERP. Paper travelers, resident programs, independent QA records, and manual shipping each bypass one gate.
5. Output and backlog. In-house output at each hour is the share of route machines with all gates open. Downtime hours are scheduled hours times the lost share. A daily backlog engine (`rollingObligations.js`) keeps orders arriving and works the incident backlog with regular slack first, then with catch-up capacity on the machines that can run, during partial output as well as after full output returns. If normal demand already uses part of the catch-up capacity, that part is committed to demand in both cases and only the remaining headroom recovers incident backlog.
6. Money. Two recovery paths are computed for every run. The headline is the plant's recovery plan, catch-up overtime. The ship-late path (`shipLate`) uses no catch-up overtime on the incident backlog: regular spare capacity works it off, and penalties (when a rate is set) and profit lost at the one-year horizon apply. Neither is chosen automatically. Catch-up is priced on the recovery workload: every unit the incident takes out of regular production and that is made up within the 366-day horizon, times headroom / (regular spare + headroom), at the overtime crew-hour cost of 1.5 x wage plus legally required benefits (idle rate x 66.8% wage share x 1.5 x 1.109; BLS ECEC June 2026). New cash cost is that catch-up plus entered technical, scrap, and freight costs. Idle wages, profit delayed (`contributionDelayedUsd`, units recovered later), profit lost (`lostContributionUsd`, units not made up within the horizon), and penalties are separate fields; each late unit is counted once, as delayed or lost.

7. True cost. Catch-up overtime + entered scrap, freight, and IT/OT rebuild + outside incident response and legal guidance (NetDiligence 2025: $41,000 and $19,000 under $50M revenue, $71,000 and $22,000 from $50M to $2B; an entered quote replaces the benchmark) + profit lost for good + late-delivery penalties when a rate is entered. Idle wages and profit delayed are shown next to it and never added. With no production impact, response and legal are still counted.
8. Faster response (presenter scenario, default 20%, capped at 50%): avoided true cost when R is cut by s, cost per working day down, the earlier-containment difference, and a break-even line against an annual cost the presenter types in. No product name, price, or effect size is in the model.

Every assumption is returned in `summary.assumptions` (plus `TRUE_COST_ASSUMPTIONS`) with its basis (input, published source, or model assumption) and rationale, and the UI lists them under "What is and isn't counted".

### True cost worked figures (IT to OT, at outage, typical / bad case)

| Plant | True cost, overtime path (headline) | Ship-late path | Profit delayed (not added) | 20% faster restoration avoids |
| --- | --- | --- | --- | --- |
| Spec example medium (25 orders a day, 5 idle crew) | $72,786 / $103,839 | $60,000 / $60,000 | $87,500 / $300,000 | $1,827 / $7,306 |
| About $5.9M, 30 employees (Census 20 to 49 class) | $82,193 / $135,502 | $60,000 / $60,000 | $80,500 / $276,000 | $3,378 / $12,785 |
| About $14.4M, 68 employees (50 to 99) | $108,055 / $224,760 | $60,000 / $60,000 | $192,500 / $660,000 | $6,865 / $27,460 |
| About $33M, 147 employees (100 to 249) | $158,595 / $405,082 | $60,000 / $60,000 | $424,000 / $1,484,000 | $12,324 / $61,622 |

Presets are the average 2022 Economic Census machine shop in each employee-size class, with a production-worker idle crew and capacity at the Census QPC 81.4% utilization for NAICS 3327 (2026 Q2). Overtime costs $22 to $26 per unit against $50 contribution. With no penalty rate the ship-late path costs only response and legal ($60,000) because a late delivery is not a cost; it clears 21 to 77 days later. Per-path, per-incident numbers: MODEL_CHANGES_TRUE_COST.md section 0.

### Worked figures (spec example medium plant, 30-day restoration, at outage)

| Path | Downtime | Orders late at peak | Back to normal (calendar day) | New cash cost |
| --- | --- | --- | --- | --- |
| IT only | 322 h (20 working days) | 550 | 94 | $36,532 |
| IT to OT | 386 h (24 working days) | 600 | 109 | $43,839 |
| OT (OT-only) | 409 h (26 working days) | 603 | 116 | $45,339 |

By detection timing (early, during, at outage, later): IT to OT 322, 354, 386, and 720 h; OT 133, 363, 409, and 743 h. With early warning the OT path stops only the robot cell; catch-up on the running machines covers demand, so no orders fall behind and the back-to-normal card shows the day full output returns.

Hand checks (revision 2 overtime rate): medium IT only, 5,000 units x 60/110 = 2,727 catch-up units = 145.5 h x $251.16 = $36,532; large IT to OT, 28,000 x 300/800 = 10,500 units = 112 h x $1,395.25 = $156,268. Before revision 2 these were $43,850 and $187,566 at the earlier overtime rate.

### Monotonicity and the one horizon exception

`tests/properties-monotone.test.mjs` sweeps the three presets and 24 grid plants that are not overloaded, template levels 2 to 7 plus the OT-only ladder, four restoration bands, and four timings. Downtime, orders late at peak, back-to-normal day, and new cash cost must not fall for a later timing, a higher template level, or a longer band. OT-only is not a superset of IT to OT, so OT can be smaller than IT to OT with early warning or detection during disruption; at outage and later it is not smaller on downtime or orders late.

The one exception is new cash cost when a 1 to 3 month restoration leaves the queue open at day 366. A worse incident leaves fewer catch-up days inside the horizon, so less overtime is spent and more output is counted as profit lost. Nothing is double counted and cash plus profit lost rises. Verifier repro (medium inputs with orders 100, capacity 1,000, 20% catch-up; IT to OT, 90 days):

| Timing | New cash | Profit lost | Queue clears |
| --- | --- | --- | --- |
| During disruption | $158,331 | $1,280,000 | Not within a year |
| At outage | $157,427 | $1,347,500 | Not within a year |

The test allows the exception only when the worse case has more lost units, no queue clear within the year, and a 90-day band. The cash card adds one line when it applies: new cash is lower for the later timing because that output is counted in Profit lost instead of as catch-up overtime.

### Overloaded plants

Medium plant, IT to OT, 30 days, at outage, capacity 300 units a day. At 50 orders a day the plant is already behind demand before the incident (`baselineAlreadyBehind`): 724 orders late at every catch-up level, $0 new cash, $0 profit delayed, $361,875 profit lost, and the back-to-normal card says the plant was already behind demand. At 30 orders a day (demand equals capacity) 20% and 50% catch-up both give $96,948 of new cash and no profit lost.

## Cost and timing categories

| Category | Treatment |
| --- | --- |
| True cost | Catch-up on the recovery workload, entered technical (IT and OT rebuild), scrap, and freight, outside response and legal benchmark or quote, profit lost, and penalties when a rate is entered. The headline number |
| Operating cash (formerly new cash cost) | Catch-up plus entered technical, scrap, and freight (`incrementalCashUsd`); part of the true cost |
| Idle wages | Downtime hours x idle crew cost. Already in payroll; shown separately, not added |
| Profit delayed | Profit on late units that are made up within the horizon. A timing shift; not added |
| Profit lost | Profit on output not made up within 366 days. Never overlaps profit delayed |
| Late-delivery penalties | Opt-in rate per late order per day, no grace period, capped per order at 100% of order value by assumption. With no order value the exposure is shown uncapped and labeled. Spec example medium, IT to OT, 30 days, $50 per order-day, $1,000 order value: $547,975 capped against $1,665,750 uncapped. Added to the true cost only when a rate is entered, labeled "if customers enforce" |
| Outside response and forensics, legal guidance | Insured-claim benchmark by revenue band, or an entered quote that replaces it. In the true cost |
| Notification, ransom, regulatory work, IT hardware, lost customers | Not priced; listed under the breakdown |

## Rules the code enforces

- Unknown is not zero, and blocked is not risk-free. No-impact and shipping-only states carry a stated reason.
- Source keys (`profile_key`, `path_id`, `band_id`, `floor_run_key`, `scenario_key`) must match exactly.
- Customer count is context only and never multiplies orders or cost.
- Foundry mode never falls back to synthetic data.

## Plants sharing business IT

`plantMultiplier(summary, plant)` returns the entered `sharedItPlants` when the run's incident scope includes business IT (`businessItAffected`), otherwise 1, capped at 50. Plant-level money (catch-up, entered rebuild, scrap and freight, profit lost, penalties, idle wages, profit delayed) multiplies by it; outside response and legal are one engagement, with the NetDiligence revenue band chosen on plant revenue times the count. Every plant is treated as identical to the configured one and stops for the same time. OT-only incidents stay at one plant because plant systems are not shared. This bridges the single-plant model to company-wide cases such as Clorox and Norsk Hydro without claiming to model them.

## Protective measures

`rankMeasures` reruns the configured incident with one change each and sorts by avoided typical true cost. Segmentation is modeled as an IT-to-OT incident stopping at template level 3 (business IT servers down, precautionary IT/OT disconnect, plant servers intact); this is a scenario, with Dragos's association between strict segmentation plus tested offline backups and shorter recovery as context, not as a measured effect. Detection and restoration rows reuse `earlierContainment` and the presenter's speed value. Fallback rows switch on each missing fallback, then all missing ones together, because with several gates down one fallback alone may not reopen production. No measure cost is assumed and insurance is not ranked.

## How often

`likelihoodFloor` in `src/v5/likelihood.js` gives a floor, not a forecast: 713 US manufacturing ransomware incidents in 2025 (claimed and confirmed; Check Point, cross-checked against Black Kite's 443 for January to July 2025) divided by 286,626 US manufacturing establishments (2022 Economic Census), about 0.25% a year or 1 in 400. Expected annual cost is that rate times the typical true cost. Biases in both directions are stated with the number: unlisted victims (paid, recovered quietly) raise the true rate; listed incidents that were data theft only, without a production stop, lower the disruptive rate; incidents count companies while the denominator counts sites; victims skew to mid-sized companies.

## Known limitations (2026-11-28)

1. New cash cost can fall slightly for a worse or later incident when the queue is still open at the one-year horizon (above). Cash plus profit lost still rises.
2. Case replays ("Same incident at your plant") price catch-up with the older overtime-day method (`calculatePlantScenario` via `caseReplayRun`), not the workload pricing of configured runs. Boston Scientific, Clorox, and Norsk Hydro replays therefore use different catch-up math from the configured scenario. Kept as is and disclosed here.
3. Catch-up pricing uses the full-output recovery mix. Where the plant covers a partial-output day entirely with overtime, cost is understated (medium, OT, 30 days, early warning: 133 h of partial output, 0 orders late, $7,567).
4. For a plant that needs overtime every day to meet demand, the incident loss is counted on regular capacity, so lost output is a lower bound.
5. Earlier detection narrows scope but does not shorten R; no source measures that effect. At long restoration times the early and during benefit is the fixed class offsets plus released work.
6. Foundry reference rows for `OT_SEVERE` (step 5 reference run, board outcome ranges, prepared-readiness block) still describe template level 6 until the owner regenerates `v5_path_outcome` and `v5_posture_profile`.
7. The OT-only ladder, all restoration offsets beyond R, all detection effects, and the penalty cap are assumptions; none is measured.
8. The recovery range uses survey bins for whole-organization recovery (Sophos) and an unverified OT survey (SANS); neither measures this plant. The slow end of each band rounds up.
9. The faster-response value is a presenter-set scenario, not a measured product effect. A cut that ends the outage on a non-working day avoids nothing extra, so avoided cost moves in steps.
10. The headline assumes catch-up overtime is used (Q_OT is not wired). The ship-late path is shown beside it; a delay is not a cost unless a penalty rate is set, so without penalties ship-late is the cheaper path in true cost and the later one in delivery. Lost customers are not priced in either path. Instead, when ship-late is cheaper, the page states the break-even: the share of late orders customers would have to cancel (saving / profit delayed on the ship-late path, assuming the overtime plan loses none) and the late-penalty rate per order per day (saving / extra late order-days, before any cap) at which both paths cost the same. On the presets the share is about 15%, which is overtime cost per unit over contribution per unit: overtime spends about 15 cents per dollar of profit it brings forward. No default cancellation share is assumed because no public source supports one; MKS Instruments (10-Q Q2 2023) shipped most of its delayed orders the next quarter.
11. Preset capacity uses the QPC utilization for the industry group NAICS 3327 (not seasonally adjusted), not machine shops alone.
