/**
 * Derived recovery range (docs/design/TRUE_COST_SPEC.md section 1.1).
 *
 * Recovery time is never a user input. For each incident path IRMA reads one published
 * survey distribution and takes:
 *   typical = the first band whose cumulative share reaches 50% (holds the median incident)
 *   bad     = the first band whose cumulative share reaches 90% (holds the 90th percentile)
 * Both capped at QUARTER, the longest modeled band. R is the slow end of the band
 * (RESTORE_HOURS_BY_BAND): surveys publish bins only, and interpolating inside a bin would
 * invent a distribution the source does not state.
 *
 * Pure. Plant inputs are not an argument, so they cannot change the range.
 */
import {RANSOMWARE_RECOVERY_SURVEY} from './publicCalibrationEvidence.js';
import {RESTORE_HOURS_BY_BAND} from './restorationClasses.js';
import {OT_ONLY_PATH_ID} from './propagationLevels.js';

export const RANGE_BANDS=Object.freeze(['DAY','WEEK','MONTH','QUARTER']);
export const BAND_DAYS=Object.freeze({DAY:1,WEEK:7,MONTH:30,QUARTER:90});
export const BAND_WITHIN=Object.freeze({DAY:'a day',WEEK:'a week',MONTH:'a month',QUARTER:'3 months'});
export const BAND_SPAN=Object.freeze({DAY:'1 day',WEEK:'7 days',MONTH:'30 days',QUARTER:'90 days'});

/** Sophos 2025 manufacturing, Chart 12 (n=332). Bins mapped to IRMA bands; the last bin (3 to 6 months) is beyond the model. */
export const SOPHOS_2025_SURVEY=Object.freeze({
 id:'sophos-2025-manufacturing',label:'Sophos 2025',n:RANSOMWARE_RECOVERY_SURVEY.n,
 population:'Manufacturing and production ransomware victims, organizations with 100 to 5,000 employees; self-reported full organization recovery',
 measures:'Full organization recovery (the closest published distribution for manufacturers; no business-IT-only distribution exists)',
 url:RANSOMWARE_RECOVERY_SURVEY.source,year:2025,verified:true,
 bins:Object.freeze([['DAY',14],['WEEK',44],['MONTH',34],['QUARTER',6],['BEYOND',2]].map(([band,pct])=>Object.freeze({band,pct})))
});

/**
 * SANS 2026 ICS/OT survey, Fig. 4, containment to remediation. UNVERIFIED: only 28, 30 and 14
 * are quoted in claim B2, the published bin edges (2 to 7 and 8 to 30 days) do not match IRMA's
 * bands, and the shares sum to 93. verified stays false until the owner checks the PDF.
 */
export const SANS_2026_OT_SURVEY=Object.freeze({
 id:'sans-2026-ot',label:'SANS 2026',n:null,
 population:'ICS/OT survey respondents across sectors; containment to remediation',
 measures:'Time from containment to remediation of OT incidents (plant systems declared clean)',
 url:'https://www.sans.org/press/announcements/34-percent-industrial-organizations-suffered-cyber-incident-72-of-those-incidents-disrupted-operations-new-sans-institute-survey-finds',year:2026,verified:false,
 bins:Object.freeze([['DAY',16],['WEEK',28],['MONTH',30],['QUARTER',14],['BEYOND',5]].map(([band,pct])=>Object.freeze({band,pct})))
});

/** Survey used for R on each path. IT to OT uses Sophos: R there is business IT restoration; plant servers and controllers are added by the class offsets. */
export function surveyForPath(pathId){return pathId===OT_ONLY_PATH_ID?SANS_2026_OT_SURVEY:SOPHOS_2025_SURVEY;}

/**
 * Cumulative shares by band. normalizeBy: 'sum' (divide by the sum of published shares, the
 * spec rule) or 'hundred' (treat any gap to 100% as slower than every bin).
 */
export function cumulativeShares(survey,normalizeBy='sum'){
 const denominator=normalizeBy==='hundred'?100:survey.bins.reduce((s,b)=>s+b.pct,0);
 let running=0;
 return survey.bins.map(b=>{running+=b.pct;return {band:b.band,cumulativePct:running/denominator*100};});
}

function bandAt(cum,quantile){
 const hit=cum.find(c=>c.cumulativePct>=quantile*100-1e-9&&RANGE_BANDS.includes(c.band));
 const band=hit?hit.band:'QUARTER';
 const atBand=cum.find(c=>c.band===band);
 return {band,restoreHours:RESTORE_HOURS_BY_BAND[band],cumulativePct:Math.round(atBand.cumulativePct*10)/10,quantile};
}


/** Readiness notes: what each posture answer does (and does not do) to recovery. */
function readinessNotes(answers){
 const a=answers??{};
 const notes=[
  {questionId:'Q_SEG',text:'Segmentation, identity controls, and remote access controls can close an incident path. A closed path shows that the incident does not reach production with your answers.',basis:'gate'},
  {questionId:'Q_PAPER',text:'Paper work orders and programs stored on the machines are fallbacks that shorten downtime in both the typical and the bad case.',basis:'fallback'}
 ];
 if(a.Q_PLAN===true)notes.push({questionId:'Q_PLAN',text:'Plants that test their plan at least yearly restored their most critical system within a day 46% of the time, against 27% of all respondents (SANS 2026). An association, not a guarantee, so it does not move the typical or bad case.',basis:'association',source:SANS_2026_OT_SURVEY.url});
 if(a.Q_BAK===true)notes.push({questionId:'Q_BAK',text:'Offline backups have no numeric effect here: no published source gives an effect size on recovery time.',basis:'none'});
 if(a.Q_FGBUF===true)notes.push({questionId:'Q_FGBUF',text:'The finished goods buffer answer does not change the model yet. Set finished inventory in Configure plant instead.',basis:'none'});
 if(a.Q_OT===true)notes.push({questionId:'Q_OT',text:'The overtime answer does not change the model yet. Catch-up overtime is assumed available; set extra catch-up capacity to none in Configure plant to see the cost without it.',basis:'none'});
 return notes;
}

/**
 * @param {{pathId:string,answers?:Record<string,boolean>,normalizeBy?:'sum'|'hundred'}} input
 */
export function deriveRecoveryRange({pathId,answers={},normalizeBy='sum'}){
 const survey=surveyForPath(pathId);
 const cum=cumulativeShares(survey,normalizeBy);
 const typical=bandAt(cum,0.5);
 const bad=bandAt(cum,0.9);
 const atBad=cum.find(c=>c.band===bad.band).cumulativePct;
 const tail={band:bad.band==='QUARTER'?null:'QUARTER',pctSlowerThanBad:Math.round((100-atBad)*10)/10};
 return {
  survey:{id:survey.id,label:survey.label,n:survey.n,population:survey.population,measures:survey.measures,url:survey.url,year:survey.year,verified:survey.verified},
  typical,bad,tail,cumulative:cum.map(c=>({band:c.band,cumulativePct:Math.round(c.cumulativePct*10)/10})),
  readinessNotes:readinessNotes(answers)
 };
}
