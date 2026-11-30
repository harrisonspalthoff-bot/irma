import {v5Money} from './posture.js';

/**
 * The bundled V5 reference has interval summaries and an explicitly keyed
 * slow-end sample for each supported path/recovery band. Do not show its
 * endpoints together as a plant forecast. Display ONLY a declared example
 * endpoint, with provenance. Native Foundry runs must use native fields.
 *
 * This is not a statistical central estimate or a bound on actual losses.
 */
const finite = v => typeof v==='number'&&Number.isFinite(v)&&v>=0;
/** Restore hours are measured after discovery; first production is measured from t0. */
export const RESTORE_INPUTS_BY_BAND={DAY:[24],WEEK:[72,168],MONTH:[336,720],QUARTER:[1440,2160],BEYOND:[]};
export function restorationInputFromKey(key){
 const m=typeof key==='string'?/^v5\|(\d+)\|(\d+)\|(\d+)$/.exec(key):null;
 return m?{level:Number(m[1]),mask:Number(m[2]),restoreHours:Number(m[3])}:null;
}
export function sourceBandMismatch(key,band){
 const p=restorationInputFromKey(key);
 if(!p)return false;
 return p.level<2||p.level>7||p.mask<0||p.mask>15||
   !Object.prototype.hasOwnProperty.call(RESTORE_INPUTS_BY_BAND,band)||
   !RESTORE_INPUTS_BY_BAND[band].includes(p.restoreHours);
}
export function referenceEndpoint(board){
 if(!board||board.blocked||!board.floorRunKey)return {available:false,reason:'No exact keyed reference run for this recovery case'};
 const o=board.outcome;
 if(!o||typeof o.floor_run_key!=='string'||o.floor_run_key!==board.floorRunKey)
  return {available:false,reason:'Reference endpoint identity does not match selected scenario'};
 const dims=[
  ['cost',o.cost_min_usd,o.cost_max_usd],
  ['late orders',o.late_orders_min,o.late_orders_max],
  ['production restart',o.production_back_min_h,o.production_back_max_h]
 ];
 if(dims.some(([label,low,high])=>!finite(low)||!finite(high)||high<low))
  return {available:false,reason:'Selected source has missing or invalid endpoint fields'};
 if(!Number.isInteger(o.late_orders_max))
  return {available:false,reason:'Reference order count must be an integer'};
 const mismatch=sourceBandMismatch(board.floorRunKey,o.band_id);
 const restoring=restorationInputFromKey(board.floorRunKey);
 return {
  available:!mismatch,
  runKey:board.floorRunKey,
  costUsd:o.cost_max_usd,
  lateOrders:o.late_orders_max,
  productionBackHours:o.production_back_max_h,
  restorationInputHours:restoring?.restoreHours??null,
  costText:v5Money(o.cost_max_usd),
  ordersText:String(o.late_orders_max),
  productionText:'Day '+(o.production_back_max_h/24).toFixed(1),
  categoryMismatch:!!mismatch,
  basis:'Selected fictional slow-end case. Restoration starts after discovery; production restart is elapsed from incident t0 and can fall later than the category.',
  warning:mismatch?'Source run restoration input does not match its declared model band.':null,
  scenarioBand:o.band_id
 };
}
