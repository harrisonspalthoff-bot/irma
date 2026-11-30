/**
 * EXACT source-derived subset from the private, SHA-pinned IRMA V5 backend ZIP.
 * Contains only eight most delayed LATE orders for five preselected fictional
 * unprepared reference runs. Missing keys MUST NOT borrow the nearest run.
 * This is neither a complete order dataset nor a customer-shipping prediction.
 */
import snapshot from './reference_order_examples.json' with {type:'json'};
const cols=snapshot.columns;
const validCols=['order_id','customer','due_h','baseline_ship_h','ship_h','ship_delay_h','days_late','value_usd','penalty_status'];
if(cols.join('|')!==validCols.join('|'))throw new Error('Reference order snapshot schema mismatch');
export function orderExamplesForScenario(scenarioKey){
 if(typeof scenarioKey!=='string'||!Object.hasOwn(snapshot.runs,scenarioKey))return null;
 const run=snapshot.runs[scenarioKey];
 const rows=run.rows.map(values=>{
  if(values.length!==cols.length)throw new Error('Incomplete source order row for '+scenarioKey);
  return Object.fromEntries(cols.map((key,i)=>[key,values[i]]));
 });
 if(rows.length>run.lateOrders||run.lateOrders>run.totalOrders||new Set(rows.map(x=>x.order_id)).size!==rows.length)throw new Error('Reference source order counts or identity invalid');
 if(rows.some(x=>x.ship_delay_h!==x.ship_h-x.baseline_ship_h))throw new Error('Reference ship delays do not reconcile');
 return {mode:'synthetic-reference-subset',scenarioKey,sourceZipSha256:snapshot.sourceZipSha256,sourceEntry:snapshot.sourceEntry,
  selection:snapshot.selection,totalOrders:run.totalOrders,lateOrders:run.lateOrders,rows};
}
