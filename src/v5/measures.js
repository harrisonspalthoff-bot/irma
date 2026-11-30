/**
 * Protective measures ranked by avoided cost at this plant.
 *
 * Every row is a counterfactual run of the same model, never a product claim:
 *  - IT/OT segmentation holds: an IT-to-OT incident stops at the plant boundary, which is the
 *    template's level 3 (business IT down plus a precautionary IT/OT disconnect). Only for the
 *    IT-to-OT path; an IT-only incident never crossed, and an OT incident started inside.
 *  - Earlier detection: one timing earlier (existing earlierContainment).
 *  - Faster restoration: the presenter-set cut in restoration time (existing speed value).
 *  - Each production fallback not already in place, switched on.
 * Insurance is listed without a number because it moves cost to an insurer; it does not avoid it.
 * Costs of the measures are never assumed.
 */
import {configuredRun} from './configuredRun.js';
import {trueCost} from './trueCost.js';
import {earlierContainment} from './responseSpeedValue.js';

export const SEGMENTATION_LEVEL=3;
export const SEGMENTATION_SOURCE='https://www.techtarget.com/cybersecurity/news/366619652/Dragos-Ransomware-attacks-against-industrial-orgs-up-87';
const FALLBACKS=[
 ['paper','Paper work orders and travelers ready to use'],
 ['resident','CNC programs stored on the machines'],
 ['independentQa','Inspection records kept outside the plant servers'],
 ['manualShipping','Manual shipping documents ready to use']
];
const TIMING_WORD={early:'early warning',during:'during disruption',outage:'at outage',later:'later'};
const round=n=>Math.round(n*100)/100;

/**
 * @param {{runArgs:any,band:string,timing:string,plant:any,summary:any,speedAvoidedUsd?:number|null,speedPct?:number|null}} input
 */
export function rankMeasures({runArgs,band,timing,plant,summary,speedAvoidedUsd=null,speedPct=null}){
 if(!runArgs||!summary?.available)return null;
 const base=trueCost(summary,plant).trueCostUsd;
 if(typeof base!=='number')return null;
 const rows=[];
 const avoided=alt=>alt?.available?round(base-trueCost(alt,plant).trueCostUsd):null;
 if(runArgs.pathId==='IT_TO_OT'&&Number.isInteger(runArgs.level)&&runArgs.level>SEGMENTATION_LEVEL){
  const alt=configuredRun({...runArgs,level:SEGMENTATION_LEVEL,band,timing,lean:true});
  rows.push({id:'segmentation',label:'IT/OT segmentation holds',avoidedUsd:avoided(alt),basis:'scenario',
   note:'The incident stops at the plant boundary: business IT down and a precautionary IT/OT disconnect, plant servers intact.',source:SEGMENTATION_SOURCE});
 }
 const e=earlierContainment(summary,plant);
 if(e)rows.push({id:'earlier',label:'Detected '+TIMING_WORD[e.toTiming]+' instead of '+TIMING_WORD[e.fromTiming],avoidedUsd:e.avoidedUsd,basis:'scenario',note:'One detection timing earlier on the same incident.',source:null});
 if(typeof speedAvoidedUsd==='number'&&typeof speedPct==='number'&&speedPct>0)
  rows.push({id:'restore',label:'Restoration '+speedPct+'% faster',avoidedUsd:round(speedAvoidedUsd),basis:'scenario',note:'Presenter-set cut in restoration time, for example from tested offline backups or a response retainer. Not a measured effect.',source:null});
 for(const [id,label] of FALLBACKS){
  if(runArgs.fallbacks?.[id])continue;
  const alt=configuredRun({...runArgs,fallbacks:{...(runArgs.fallbacks??{}),[id]:true},band,timing,lean:true});
  rows.push({id,label,avoidedUsd:avoided(alt),basis:'scenario',note:'Removes one production gate; the failed system is not restored.',source:null});
 }
 const missing=FALLBACKS.map(([id])=>id).filter(id=>!runArgs.fallbacks?.[id]);
 if(missing.length>=2){
  const all=Object.fromEntries(missing.map(id=>[id,true]));
  const alt=configuredRun({...runArgs,fallbacks:{...(runArgs.fallbacks??{}),...all},band,timing,lean:true});
  rows.push({id:'allFallbacks',label:'All '+missing.length+' production fallbacks together',avoidedUsd:avoided(alt),basis:'scenario',note:'When several systems fail at once, one fallback alone may not reopen production.',source:null});
 }
 const scored=rows.filter(r=>typeof r.avoidedUsd==='number');
 scored.sort((a,b)=>b.avoidedUsd-a.avoidedUsd);
 const ranked=scored.map(r=>({...r,noModeledDifference:Math.abs(r.avoidedUsd)<0.5,costsMore:r.avoidedUsd<=-0.5}));
 return {baseUsd:base,rows:ranked,
  insurance:'Cyber insurance moves part of the cost to an insurer after a deductible; it does not avoid it, so it is not ranked.'};
}
