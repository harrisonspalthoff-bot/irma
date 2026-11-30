/**
 * Value of faster response (docs/design/TRUE_COST_SPEC.md section 1.5).
 *
 * A conditional, presenter-set scenario: restore business IT (or, on the OT path, declare plant
 * systems clean) s% faster and see what that avoids for this plant. No product name, price or
 * effect size lives here. s defaults to 20%, is capped at 50%, and is never a measured effect.
 */
import {configuredRun} from './configuredRun.js';
import {trueCost} from './trueCost.js';
import {DETECTION_TIMINGS} from './restorationClasses.js';

const TIMING_ORDER_IDS=DETECTION_TIMINGS.map(t=>t.id);

export const SPEED_DEFAULT_PCT=20;
export const SPEED_MAX_PCT=50;
export const SPEED_STEP_PCT=5;
/** Above this, the panel says the scenario exceeds the reduction reported in published surveys (IBM 2025, about a third). */
export const SPEED_PUBLISHED_PCT=33;
export const SPEED_CONTEXT=Object.freeze({source:'https://newsroom.ibm.com/2025-07-30-ibm-report-13-of-organizations-reported-breaches-of-ai-models-or-applications,-97-of-which-reported-lacking-proper-ai-access-controls',year:2025,
 text:'IBM Cost of a Data Breach 2025: organizations using security AI and automation extensively shortened the breach lifecycle by 80 days, against a 241-day global average. Data breaches, an association, not OT restoration.'});
export const DEFAULT_PRODUCT_LABEL='Faster incident response';

/** Validate s. Returns the number, or null when outside 0 to 50. */
export function validSpeedPct(s){return typeof s==='number'&&Number.isFinite(s)&&s>=0&&s<=SPEED_MAX_PCT?s:null;}

const hoursPerWorkingDay=plant=>{const shifts=Number(String(plant?.calendar??'').split(':')[1]);return Number.isInteger(shifts)&&shifts>=1?8*shifts:8;};

/**
 * Speed value for one case from two runs: A (the run as computed) and B (restoreHoursOverride = A x (1 - s)).
 * @returns {{restoreHoursA:number,restoreHoursB:number,avoidedUsd:number,downDaysAvoided:number,costPerDownDayUsd:number|null,delayedPerDownDayUsd:number|null,downtimeHoursA:number,downtimeHoursB:number}}
 */
export function speedCase(runA,runB,plant){
 const a=trueCost(runA,plant),b=trueCost(runB,plant);
 const selA=runA.selected??runA,selB=runB.selected??runB;
 const avoidedUsd=Math.round((a.trueCostUsd-b.trueCostUsd)*100)/100;
 const downDaysAvoided=(runA.downtimeHours-runB.downtimeHours)/hoursPerWorkingDay(plant);
 const has=downDaysAvoided>1e-9;
 const delayedA=Number(a.delayedProfitUsd)||0,delayedB=Number(b.delayedProfitUsd)||0;
 return {restoreHoursA:selA.restoreHours,restoreHoursB:selB.restoreHours,avoidedUsd,downDaysAvoided,
  costPerDownDayUsd:has?avoidedUsd/downDaysAvoided:null,delayedPerDownDayUsd:has?(delayedA-delayedB)/downDaysAvoided:null,
  downtimeHoursA:runA.downtimeHours,downtimeHoursB:runB.downtimeHours};
}

/** Break-even against a presenter-entered annual cost. Null when P is blank or 0, or nothing is avoided. */
export function breakEven(avoidedUsd,annualCostUsd){
 if(!(typeof annualCostUsd==='number'&&annualCostUsd>0))return null;
 if(!(avoidedUsd>0))return {noEffect:true,yearsPerIncident:null,incidentsPerYear:null};
 return {noEffect:false,yearsPerIncident:avoidedUsd/annualCostUsd,incidentsPerYear:annualCostUsd/avoidedUsd};
}

/**
 * Earlier containment: true cost at the selected timing minus one timing earlier. Hidden (null)
 * when the selected timing is early or the earlier timing shows no modeled difference.
 */
export function earlierContainment(summary,plant){
 const order=TIMING_ORDER_IDS;
 const i=order.indexOf(summary?.timing);
 if(!summary?.available||i<=0)return null;
 const sel=summary.comparison.find(c=>c.timing===order[i]);
 const prev=summary.comparison.find(c=>c.timing===order[i-1]);
 if(!sel||!prev||prev.noModeledDifference)return null;
 return {fromTiming:order[i],toTiming:order[i-1],avoidedUsd:Math.round((trueCost(sel,plant).trueCostUsd-trueCost(prev,plant).trueCostUsd)*100)/100};
}

/**
 * Full speed value for a scenario. runArgs are the configuredRun arguments (without band,
 * timing or override). Computes lean runs only.
 * @param {{runArgs:object,typicalBand:string,badBand:string,timing:string,s?:number,annualCostUsd?:number|null,plant:any,typicalSummary?:any,badSummary?:any,productLabel?:string}} input
 */
export function responseSpeedValue({runArgs,typicalBand,badBand,timing,s=SPEED_DEFAULT_PCT,annualCostUsd=null,plant,typicalSummary=null,badSummary=null,productLabel=DEFAULT_PRODUCT_LABEL}){
 const pct=validSpeedPct(s);
 if(pct===null)return {error:'Improvement must be between 0 and '+SPEED_MAX_PCT+' percent.'};
 const run=(band,override=null)=>configuredRun({...runArgs,band,timing,lean:true,restoreHoursOverride:override});
 const one=(band,base)=>{
  const a=base??run(band);
  if(!a.available)return null;
  const A=a.selected.restoreHours,B=A*(1-pct/100);
  const b=pct===0?a:run(band,B);
  if(!b.available)return null;
  return speedCase(a,b,plant);
 };
 const typical=one(typicalBand,typicalSummary),bad=one(badBand,badSummary);
 const earlier={typical:typicalSummary?earlierContainment(typicalSummary,plant):null,bad:badSummary?earlierContainment(badSummary,plant):null};
 return {pct,productLabel:productLabel||DEFAULT_PRODUCT_LABEL,typical,bad,earlier,
  breakEven:{typical:typical?breakEven(typical.avoidedUsd,annualCostUsd):null,bad:bad?breakEven(bad.avoidedUsd,annualCostUsd):null},
  aboveSurveys:pct>SPEED_PUBLISHED_PCT,noEffect:Boolean(typical&&bad&&typical.avoidedUsd<=0&&bad.avoidedUsd<=0)};
}

/** Avoided cost at s = 10, 20, 30, 40 and 50% for one case (sensitivity strip). */
export function speedSensitivity({runArgs,band,timing,plant,base=null}){
 const a=base??configuredRun({...runArgs,band,timing,lean:true});
 if(!a.available)return [];
 const A=a.selected.restoreHours;
 return [10,20,30,40,50].map(pct=>({pct,avoidedUsd:speedCase(a,configuredRun({...runArgs,band,timing,lean:true,restoreHoursOverride:A*(1-pct/100)}),plant).avoidedUsd}));
}

/** Longest presenter label accepted. */
export const PRESENTER_LABEL_MAX=40;
/**
 * Presenter display label (URL ?presenterLabel=). Plain text only: letters, digits, spaces and
 * . , & ' ( ) + / - ; at most 40 characters after trimming. Anything else falls back to the
 * generic label. Display only; React renders it as text (escaped), and it never reaches the model.
 * @param {unknown} raw
 */
export function presenterLabelFrom(raw){
 if(typeof raw!=='string')return DEFAULT_PRODUCT_LABEL;
 const v=raw.replace(/\s+/g,' ').trim();
 if(!v||v.length>PRESENTER_LABEL_MAX||!/^[A-Za-z0-9 .,&'()+\/-]+$/.test(v))return DEFAULT_PRODUCT_LABEL;
 return v;
}
