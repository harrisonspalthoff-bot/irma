# IRMA: Industrial Resilience & Mission Assurance

What a cyber incident does to a manufacturing plant, in downtime, late orders, and dollars, and which protections cut that cost the most.

**[Open the live demo](https://harrisonspalthoff-bot.github.io/irma/)** (synthetic reference plant, no sign-in). The production version runs on Palantir Foundry against a private ontology.

![IRMA answer page: true cost, cost breakdown, and supporting numbers for a $14.4M machine shop](docs/images/answer.png)

## The problem

Plant managers and boards hear industry statistics: average ransom, breach counts, days to recover. None of that tells them what an incident would do to *their* plant: how long production stops, how many orders go late, what it costs once the dust settles, and whether a given protection is worth paying for.

IRMA answers those questions for a configurable plant, shows every assumption behind the number, and says plainly where the evidence runs out.

## What it answers

- **True cost of an incident**, typical and bad case, broken into outside response, legal, catch-up overtime, profit lost for good, and late penalties. Idle wages and delayed profit are shown but never added, so nothing is double counted.
- **Production down, orders late at peak, and the day orders are back to normal.**
- **IT-only vs IT-to-OT vs OT incidents**, and how much earlier detection changes each.
- **Ship late or pay overtime.** Both paths are shown, plus the customer cancellation share and penalty rate at which overtime becomes the cheaper choice.
- **Plants that share business IT.** A shared ERP or sign-in takes every plant down at once, which is why the largest real incidents are company-wide.
- **Which protections matter here.** IT/OT segmentation, earlier detection, faster restoration, and low-tech production fallbacks are ranked by the cost each avoids for this plant. Some rank at zero, which is the point.
- **How often.** A sourced floor on how often a US manufacturing site is a publicly listed ransomware victim, and the expected annual cost at that rate.

## Real incidents, run on your plant

Boston Scientific (2026), Clorox (2023), and Norsk Hydro (2019) are replayed against the configured plant. Each case shows what the company reported, with sources, beside what the same incident would do to your plant. Reported figures are company-wide and are never scaled down to fit.

![Boston Scientific's documented outcome beside the same incident on a $14.4M plant](docs/images/case-vs-plant.png)

## How it works

1. **Reference plant.** 21 assets (office IT, plant servers, controllers, machines, dock) and 16 dependencies, for a CNC machine shop. The floor view colors each asset by state: down, blocked by a dependency, isolated, running on a fallback, or unaffected.
2. **Incident and detection.** The incident path and detection timing set which assets go down and for how long. Recovery durations come from Sophos's 2025 manufacturing ransomware survey (IT) and the SANS 2026 ICS/OT survey (OT).
3. **Plant economics.** Size presets are the average 2022 Economic Census machine shop in each employee class, with capacity utilization from the Census Quarterly Survey of Plant Capacity and labor rates from BLS employer compensation data. Outside response and legal costs are NetDiligence 2025 insured-claim averages for manufacturers.
4. **Order queue.** Lost capacity becomes a backlog that is worked off with spare capacity and, on the overtime path, catch-up shifts. That simulation produces the late orders, the back-to-normal day, and the catch-up cost.

Every parameter carries its source or is labeled as an assumption in the app's Method and sources panel. Model detail: [docs/MODEL.md](docs/MODEL.md).

![Protective measures ranked by avoided cost, and the likelihood floor](docs/images/measures.png)

## Architecture

- **Palantir Foundry backend.** Assets, dependencies, and 672 precomputed scenario runs live as ontology objects. The app reads them through a generated Ontology SDK with OAuth, read-only.
- **One React and TypeScript front end, two data sources.** Foundry mode for the production app; synthetic mode reads a bundled export of the same reference data, which is what the public demo uses.
- **Model in plain JavaScript** (`src/v5/`), separate from the UI, so every number on screen is reproducible in Node and covered by tests.

More: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## What it is not

IRMA is a scenario calculator, not a validated predictor. **Its accuracy has not been measured.** The code is tested heavily: unit, contract, and property tests over thousands of generated plants check that orders are conserved, nothing is double counted, and outputs move in the expected direction for every input. A holdout harness with seven public incidents and a negative control is built; scoring against it is the next step. Until then the app makes no accuracy claim. Details: [docs/VALIDATION.md](docs/VALIDATION.md).

## Run it

```bash
npm ci
npm run dev        # http://localhost:5173, synthetic mode
npm run check      # unit, contract, and property tests
npm run build
```

The browser smoke test (`tools/smoke-ui.mjs`) runs desktop, mobile, and presentation layouts against a built preview and fails on console errors, layout overflow, or a front page over 260 words. Foundry mode needs a private Ontology SDK generated in Foundry Developer Console; see `.env.example`.

## Repository map

| Path | What it holds |
| --- | --- |
| `src/v5/` | Model: incident scope, recovery range, order queue, true cost, measures, likelihood, case replays |
| `src/ui/`, `src/components/` | React UI: answer page, plant floor, case comparison, board brief |
| `src/foundry/` | Foundry OAuth and Ontology SDK reads |
| `tests/` | Node test suite |
| `validation/` | Holdout ledger, baselines, and scorer |
| `docs/` | Model, architecture, and validation notes |

Built by Harrison Spalthoff.
