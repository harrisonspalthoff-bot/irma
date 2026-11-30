/**
 * Explicit restoration and detection assumptions for the configured plant model.
 *
 * Every value carries a basis: 'input' (a user or survey-derived value),
 * 'source' (a cited figure) or 'assumption' (IRMA judgment, with rationale).
 * Assumptions are not measured plant behavior. Change them here, in one place.
 */
import {RESTORE_INPUTS_BY_BAND} from './referenceEndpoint.js';
import {RANSOMWARE_RECOVERY_SURVEY} from './publicCalibrationEvidence.js';
import {INDUSTRY_BENCHMARKS} from './industryBenchmarks.js';

const SOPHOS_2025=RANSOMWARE_RECOVERY_SURVEY.source;
const SANS_2026='https://www.sans.org/press/announcements/34-percent-industrial-organizations-suffered-cyber-incident-72-of-those-incidents-disrupted-operations-new-sans-institute-survey-finds';
const MODELED_BANDS=['DAY','WEEK','MONTH','QUARTER'];

/** Business IT restoration hours for each survey recovery band: the slow end of
 * each survey category, the same values the reference runs are keyed by (v5|level|mask|hours). */
export const RESTORE_HOURS_BY_BAND=Object.freeze(Object.fromEntries(MODELED_BANDS.map(b=>[b,Math.max(...RESTORE_INPUTS_BY_BAND[b])])));
/** Later detection: the fast end of the next longer survey category. None beyond 1 to 3 months. */
export const LATER_RESTORE_HOURS_BY_BAND=Object.freeze(Object.fromEntries(MODELED_BANDS.map((b,i)=>{
 const next=MODELED_BANDS[i+1];return [b,next?Math.min(...RESTORE_INPUTS_BY_BAND[next]):null];
})));

export const ASSET_CLASS_BY_KIND=Object.freeze({it_endpoint:'business_it',it_service:'business_it',conduit:'conduit',ot_service:'plant_it',ot_controller:'controller',machine:'equipment',dock:'logistics'});

/**
 * Restoration time per asset class, in elapsed hours from the incident start.
 * R is the survey-derived business IT restoration time (RESTORE_HOURS_BY_BAND, src/v5/recoveryRange.js).
 */
export const RESTORATION_CLASSES=Object.freeze({
 business_it:Object.freeze({label:'Business IT and ERP',formula:'R',extraHours:0,basis:'input',source:SOPHOS_2025,
  rationale:'Laptops, email, file share, identity and ERP return at the survey-derived recovery time R. The recovery times are the slow end of published survey recovery categories (Sophos 2025 manufacturing, claim B1). Service dependencies (for example ERP needs sign-in) are then applied, so nothing returns before what it depends on.'}),
 conduit:Object.freeze({label:'IT/OT firewall reconnection',formula:'R',extraHours:0,basis:'assumption',source:null,
  rationale:'A precautionary plant disconnect is lifted when business IT is declared clean, so it ends with business IT restoration.'}),
 plant_it:Object.freeze({label:'Plant IT: MES, DNC, QMS',formula:'R + 48 h',extraHours:48,basis:'assumption',source:null,
  rationale:'Encrypted plant servers are rebuilt alongside business IT, then job, program and inspection records are checked before the floor trusts them. IRMA assumes 48 h of checks. No public source measures this step. Plant services that are only unreachable (not encrypted) return with what they depend on, without the 48 h.'}),
 controller:Object.freeze({label:'Controllers and PLCs',formula:'R + 48 h + 168 h',extraHours:48+168,basis:'assumption',source:SANS_2026,
  rationale:'After plant servers are trusted, controller logic is compared with known-good backups, reloaded and recommissioned with safety checks. IRMA assumes one calendar week for that. SANS 2026 reports OT containment-to-remediation most often lasting 8 to 30 days (claim B2); that is consistent in scale but is not a direct measure of this step.'}),
 damaged_equipment:Object.freeze({label:'Physically damaged equipment',formula:'max(R, 336 h spare lead time) + 24 h requalification after its gates clear',leadHours:336,requalHours:24,basis:'assumption',source:null,
  rationale:'Repair cannot finish before a replacement part arrives (assumed 14 calendar days) or before the incident is released for repair (assumed to coincide with business IT restoration). After its production gates clear, the machine needs a first-article requalification (assumed 24 h). Lead times for real CNC components vary widely; replace with a quote.'})
});

export const MODEL_ASSUMPTIONS=Object.freeze({
 restartLag:Object.freeze({id:'restart-lag',label:'Machine restart after a gate clears',value:2,unit:'h',basis:'assumption',source:null,
  rationale:'A healthy machine blocked by a missing service needs time to warm up and run a first piece once the service returns. IRMA assumes 2 h, the minimum restart offset in the reference generator rows.'}),
 releasedWork:Object.freeze({id:'released-work',label:'Work already released in MES when ERP or the order feed is lost',value:2,unit:'working days',basis:'assumption',source:null,
  rationale:'The template gate says orders already in MES can start without ERP; only new orders need the ERP feed across the firewall. IRMA assumes two working days of released work, consumed at normal rate from the incident start. Editable as an advanced input.'}),
 equalMachines:Object.freeze({id:'equal-machines',label:'Equal capacity per machining asset',value:null,unit:null,basis:'assumption',source:null,
  rationale:'Plant capacity is split equally across the machining assets on the selected route (3-axis mills, 5-axis mills, lathes). Wash and CMM inspection are serial steps that every part passes. No routing, setup or WIP buffers are modeled.'}),
 overtimePremium:Object.freeze({id:'overtime-premium',label:'Catch-up hour cost',value:'1.5 x wage plus legally required benefits',unit:null,basis:'source',source:'https://www.bls.gov/news.release/ecec.t06.htm',
  rationale:'Catch-up hours are priced at time and a half (FLSA) on the wage share of the entered crew rate (BLS ECEC manufacturing wages / total compensation, 32.50 / 48.62), plus only the benefits that scale with hours paid: legally required benefits, 3.53 / 32.50 = 10.9% of wages (BLS ECEC June 2026, Table 6). Insurance, retirement and paid leave are not charged on overtime hours. Unemployment insurance is capped per worker, so this slightly overstates. Cost rises with the rate.'}),
 baselineSpare:Object.freeze({id:'baseline-spare',label:'Overloaded plant: catch-up capacity already needed for normal demand',value:null,unit:null,basis:'assumption',source:null,
  rationale:'If normal demand already exceeds normal capacity, the part of the extra catch-up capacity the plant needs every day just to keep up (demand minus capacity, up to the catch-up capacity) is treated as committed to that demand in both the undisrupted and the incident case and left out of the comparison. Only the remaining headroom (capacity plus catch-up capacity minus demand) can recover incident backlog, and only that is priced. So adding catch-up capacity never adds late orders, and overtime that recovers no units is never charged. When demand exceeds capacity plus catch-up capacity the plant is already behind before the incident: no incident backlog is recovered and all of it is counted as lost output, not delayed output. This counts the incident loss on regular capacity, so for an overloaded plant it is a lower bound: the overtime output lost on stopped machines is not added.'}),
 catchupOnRunningMachines:Object.freeze({id:'catchup-running-machines',label:'Catch-up hours run on machines that can run',value:null,unit:null,basis:'assumption',source:null,
  rationale:'Whenever an incident backlog exists, extra catch-up capacity is used on the share of machines that can run that day (partial output as well as full output). Each catch-up unit is priced at the catch-up hour cost. Regular capacity above demand works the backlog first at no extra cost. Before this rule, catch-up was only allowed once full output returned, so a longer partial-output period could lower the new cash cost.'}),
 penaltyCap:Object.freeze({id:'penalty-cap',label:'Late-delivery penalty cap per order',value:100,unit:'% of order value',basis:'assumption',source:null,
  rationale:'Opt-in penalty exposure is the entered rate per late order per day, capped for each order at 100% of its order value. The cap is an IRMA assumption, not a measured norm; penalty terms vary by contract. With no order value entered the cap cannot be applied and the exposure is shown uncapped. An exposure, not a charge, and never summed.'}),
 otOnlyScope:Object.freeze({id:'ot-only-scope',label:'OT incident: direct controller compromise with business IT intact',value:null,unit:null,basis:'assumption',source:'https://attack.mitre.org/techniques/T0843/',
  rationale:'The OT choice is an unauthorized controller program change (MITRE ATT&CK for ICS T0843 Program Download) that does not take down business IT. Full scope: the robot cell controller is reloaded and recommissioned (controller class), the CNC program server (DNC) is quarantined until programs are verified (plant IT class), and the plant network is isolated from business IT for the investigation (firewall class). Laptops, email, sign-in and ERP stay up, so orders are taken, finished goods ship and invoices post. Early warning stops at the robot cell controller; detection during disruption adds the isolation. The ladder is an IRMA assumption on the same 21 assets, not a template level.'}),
 otOnlyRestoration:Object.freeze({id:'ot-only-restoration',label:'OT incident: meaning of the recovery time',value:null,unit:null,basis:'assumption',source:SANS_2026,
  rationale:'For the OT-only incident, the survey-derived recovery time R is the time until the affected plant systems are declared clean and released for restoration. Business IT is not restored because it was not lost. The class offsets then apply unchanged (plant IT R + 48 h, controllers R + 48 h + 168 h). SANS 2026 reports OT containment to remediation most often lasting 8 to 30 days (claim B2), consistent in scale, not a direct measure.'}),
 detectionRestoration:Object.freeze({id:'detection-restoration',label:'Earlier detection does not shorten the survey-derived recovery time',value:null,unit:null,basis:'assumption',source:SOPHOS_2025,
  rationale:'Early warning and detection during disruption reduce what is lost (fewer propagation steps, so fewer assets need rebuilding and no plant-server or controller offsets where they are out of scope). They do not shorten R itself, because no source measures how much earlier containment shortens business IT restoration. The Sophos 2025 within-a-day figures are an association between groups and the evidence file restricts multiplying early-warning benefits by them. So at long recovery times, where R dominates the outage, the early and during benefit is the fixed 48 h and 216 h class offsets and the released-work days, and shrinks as a share of the total.'}),
 templateScope:Object.freeze({id:'template-scope',label:'Incident scopes come from the template blast-radius levels',value:null,unit:null,basis:'assumption',source:null,
  rationale:'Levels 0 to 7 of the reference template are cumulative. Level 6 (controller) and level 7 (damage) include business IT loss. The IT only, IT to OT and worst-case choices use these levels; the OT choice uses the separate OT-only ladder (business IT intact).'})
});

/** Detection timings. Users choose a timing, never a precise detection hour. */
export const DETECTION_TIMINGS=Object.freeze([
 Object.freeze({id:'early',responseId:'actionable',label:'Early warning',stepsShort:2,longerRestore:false,basis:'assumption',source:null,
  rationale:'An actionable warning before impact lets responders contain the incident two propagation steps short of its full scope. Steps are the template blast-radius levels, for example IT-to-OT contained at the business IT level with the plant disconnected.'}),
 Object.freeze({id:'during',responseId:'degraded',label:'During disruption',stepsShort:1,longerRestore:false,basis:'assumption',source:null,
  rationale:'Detection while systems are failing stops the incident one propagation step short of its full scope.'}),
 Object.freeze({id:'outage',responseId:'discovered',label:'At outage',stepsShort:0,longerRestore:false,basis:'input',source:null,
  rationale:'The incident reaches the full scope of the selected path and restores at the survey-derived recovery time.'}),
 Object.freeze({id:'later',responseId:'late',label:'Later detection',stepsShort:0,longerRestore:true,basis:'assumption',source:SOPHOS_2025,
  rationale:`Detection after the outage starts lets encryption complete and widens what must be rebuilt. Sophos 2025 manufacturing: ${RANSOMWARE_RECOVERY_SURVEY.conditionalDayRecovery.notEncrypted}% of victims recovered within a day when encryption was stopped versus ${RANSOMWARE_RECOVERY_SURVEY.conditionalDayRecovery.encrypted}% when data was encrypted. That is an association between groups, not a causal effect. IRMA moves restoration to the fast end of the next longer survey category; beyond 1 to 3 months no longer category is modeled.`})
]);
export function timingById(id){return DETECTION_TIMINGS.find(t=>t.id===id||t.responseId===id)??null;}

export function classForAsset(asset,damaged=false){
 if(damaged)return 'damaged_equipment';
 return ASSET_CLASS_BY_KIND[asset?.kind]??'equipment';
}
