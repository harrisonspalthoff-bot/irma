# Architecture

## One frontend, two data sources

```mermaid
flowchart LR
  subgraph Browser
    UI[V5App.tsx + src/ui/<br/>React 18 + Vite] --> Engines[src/v5/configuredRun.js<br/>pure calculation modules]
    UI --> Floor[IsometricFloor.tsx<br/>PlantImpactMap.tsx]
  end
  UI --> Gate{VITE_IRMA_SOURCE<br/>src/main.tsx}
  Gate -->|synthetic| Snap[v5_compact_reference.json<br/>bundled fictional snapshot]
  Gate -->|foundry| Boot[src/foundry/bootstrap.ts<br/>OAuth + @irma-v5/sdk]
  Boot --> Read[readV5.js, readCalibration.js]
  Read --> Ont[Existing V5 ontology and datasets<br/>in Foundry]
```

| Target | Build setting | Data | Audience |
| --- | --- | --- | --- |
| Local development and CI | `VITE_IRMA_SOURCE=synthetic` | Bundled fictional V5 snapshot (`src/v5/v5_compact_reference.json`, 6.3 MB) | Builder, tests, demos |
| Foundry website | `VITE_IRMA_SOURCE=foundry` | Existing V5 ontology through the private generated OSDK package | Authorized Foundry users |
| GitHub Pages | `VITE_IRMA_SOURCE=synthetic`, `VITE_PUBLIC_BASE_PATH=/<repo>/` | Reviewed synthetic data only | Not authorized; manual workflow, never run |

The same React source compiles for every target. Only the data provider changes. In Foundry mode a failed sign-in, a permission error, or a partial read shows an error. It never substitutes synthetic data. `tools/check_public_release.mjs` checks that this mode gate exists in `src/main.tsx`.

## Source map

| Area | Files |
| --- | --- |
| Page shell, header, footer build stamp | `src/V5App.tsx`, `src/ui/buildInfo.ts` (version and commit injected by `vite.config.ts`) |
| Scenario state, data loading, one configured run per detection timing | `src/ui/useScenario.ts` |
| The three choices (plant, incident, when detected): left rail, or a sheet on phones | `src/ui/StepFlow.tsx` |
| The answer: true cost, case switch, facts, breakdown, faster response, backlog chart | `src/ui/Consequences.tsx`, `src/ui/BacklogChart.tsx`, `src/ui/answer.css` (see [UI_SIMPLIFY.md](UI_SIMPLIFY.md)) |
| Plant floor on the main view (isometric and grid, click to inspect) | `src/ui/FloorPanel.tsx`, `src/scene/IsometricFloor.tsx`, `src/scene/PlantImpactMap.tsx` |
| Method and sources panel (every explanation, source, assumption) | `src/ui/Method.tsx` |
| Real incidents: case beside your plant, case evidence | `src/ui/Consequences.tsx` (`CaseComparison`), `src/v5/historicalCases.js`, `src/components/HistoricalCasePanel.tsx` |
| Panels (configure plant, asset, compare, readiness, case evidence) | `src/ui/Drawers.tsx`, `src/components/PlantScenario.tsx` |
| Presentation text from summaries (pure, unit tested) | `src/ui/scenarioPresentation.js` |
| Incident walkthrough | `src/components/IncidentExperience.tsx`, `src/v5/incidentLibrary.js` |
| Board brief | `src/components/BoardBrief.tsx` |
| Production floor and impact grid | `src/scene/IsometricFloor.tsx`, `src/scene/PlantImpactMap.tsx`, `src/scene/isometricLayout.js` |
| Floor state labels and colors (shared by floor, grid, and legend) | `src/scene/assetSemantics.js` |
| Configured model | `src/v5/configuredRun.js`, `plantImpactModel.js`, `restorationClasses.js`, `propagationLevels.js`, `rollingObligations.js`, `operatingSensitivity.js`, `industryBenchmarks.js` |
| Company case studies | `src/v5/historicalCases.js`, `src/v5/recoveryCalibration.js`, `src/v5/caseOverlay.js` |
| Calibration release | `src/v5/calibrationExport.js`, `src/v5/calibrationContract.js`, `src/foundry/readCalibration.js` |
| Posture profiles and path/band selection | `src/v5/posture.js`, `src/v5/boardMetrics.js` |
| Foundry reader and OAuth | `src/foundry/` |
| Packaging | `tools/package-foundry-site.mjs` |
| Tests, validation harness, browser smoke | `tests/*.test.mjs`, `validation/`, `tools/smoke-ui.mjs` |

See [MODEL.md](MODEL.md) for how the calculation modules connect.

## Floor views

The floor requirement is met by two views of the same 21 source assets:

1. **Isometric production floor** (default). An SVG rendering with 21 clickable assets across IT, plant services, machining, quality, and shipping. It needs no WebGL.
2. **Impact grid**. An accessible grid of the same assets with the same IDs and states, for keyboard, screen reader, and mobile use.

The GLB 3D orbit view is formally retired (owner decision, 2026-11-28). Headless Chromium captures of it were blank in earlier QA, and it added load time without adding information.

Floor states: red is down, amber is blocked by a dependency (not compromised), blue is isolated by response, teal is running via an alternate, and green is no impact. The floor, the grid, and the legend read one table (`SEMANTIC_STYLE` in `src/scene/assetSemantics.js`), so legend colors always match the tiles. Dependency lines are operational dependencies, not attacker movement.

## Assets and rights

The 13 GLB files in `public/assets/models/` are original low-poly placeholder models carried forward from an earlier IRMA frontend. No current view renders them; `npm run check` still validates their headers. Removing them and the three.js dependencies is an owner decision. They are illustrative shapes, not models of installed equipment. No third-party model files are included. Any replacement assets need a rights review first, and the Foundry static site limit (20 MB, 1,000 files) applies.

## CI

| Workflow | Trigger | What it checks |
| --- | --- | --- |
| IRMA source validation (`ci.yml`) | push to main and `feature/**`; PRs to main | `npm run check` (unit tests, TSX parse, GLB headers), `check:public`, calibration export, typecheck and synthetic build |
| IRMA synthetic browser smoke (`ui-smoke.yml`) | push to main; all PRs to main; manual | Playwright Chromium at desktop 1440x900, mobile 390x844, and presentation sizes; saves screenshots as a 7-day artifact |
| IRMA public calibration acquisition | PRs touching the Census tooling; manual | Downloads Census QPC and Economic Census files and extracts selected rows |
| Publish synthetic demo to GitHub Pages | manual only | Not run; public release is not authorized |

## Known structural issues

From the 2026-11-28 acceptance check:

- The synthetic build emits a 6.2 MB `v5Repository` chunk (393 kB gzip) holding the reference snapshot. Whether Foundry builds also include it has not been checked.
- Thirteen modules are imported only by tests (for example `src/v5/boardBrief.js`, `src/v5/intervention.js`, `src/data/mockRepository.js`). They are kept while their tests exist.
