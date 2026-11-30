/**
 * The reference engine stores 5 recovery bands, NOT intervention timestamps.
 * Difference between band outcomes does not prove any detection-time benefit.
 */
import {BANDS,resultsForPath} from './posture.js';
function finite(v){return v!==null&&v!==undefined&&v!==''&&Number.isFinite(Number(v))?Number(v):null;}
export function compareRecoveryBands(profile,pathId,bandA,bandB){
 if(!BANDS.includes(bandA)||!BANDS.includes(bandB))throw new Error('Unknown recovery band');
 if(!profile)return null;
 const group=resultsForPath(profile,pathId);
 const a=group.rows.find(row=>row.band_id===bandA);
 const b=group.rows.find(row=>row.band_id===bandB);
 if(!a||!b)throw new Error('Recovery comparison requires exact source rows');
 const projects=(row)=>({
  band:row.band_id,
  costs:[finite(row.cost_min_usd),finite(row.cost_max_usd)],
  restorationHours:[finite(row.production_back_min_h),finite(row.production_back_max_h)],
  delayedOrders:[finite(row.late_orders_min),finite(row.late_orders_max)],
  modeled:row.modeled!==false&&row.path_open===true
 });
 return {left:projects(a),right:projects(b),causalSavings:null,
  verdict:'Alternative published recovery categories are sensitivity cases. They are not two tested detection strategies and do not establish avoided loss.'};
}
/** @param {{detectedAtHours?:number|null,containedAtHours?:number|null,stoppageAtHours?:number|null}} [input] */
export function interventionEvidence({detectedAtHours=null,containedAtHours=null,stoppageAtHours=null}={}){
 const d=finite(detectedAtHours),c=finite(containedAtHours),s=finite(stoppageAtHours);
 if(d!=null&&d<0||c!=null&&c<0||s!=null&&s<0)throw new Error('Event hours must be nonnegative');
 if(d!=null&&c!=null&&c<d)throw new Error('Containment cannot precede detection in this comparison');
 return {detectionHours:d,containmentHours:c,productionConstraintHours:s,
  beforeConstraint:c!=null&&s!=null?c<s:null,
  modeledAvoidedLossUsd:null,
  message:'No empirical mapping from detection timing to scope, recovery or dollars is available in the current Foundry model.'};
}
