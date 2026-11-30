import {incidentById,evidenceForIncident} from './incidentLibrary.js';
/** No arithmetic and no implied site-specific loss: exact presentation of selected source fields. */
export function createBoardBrief({incidentId,board,production,assetStates,sourceMode,displayMetrics=/** @type {{cost:string,orders:string}|null} */(null)}){
 if(!board)throw new Error('A validated reference board projection is required');
 const incident=incidentById(incidentId);
 const states=Array.isArray(assetStates)?assetStates:null;
 const disrupted=states?states.filter(r=>['DIRECT','DAMAGED','STOPPED','DEPENDENT','BLOCKED','CONTAINED'].includes(String(r.state).toUpperCase())):null;
 return {
  title:incident?.name??'Explicit physical-damage hypothesis',
  sourceMode:sourceMode==='foundry'?'Foundry Ontology objects and reference topology':'Bundled synthetic reference',
  profileKey:board.profileKey??'Unknown reference profile',
  runKey:board.floorRunKey??'No model run',
  scenarioBasis:incident?.conditional??'Physical damage stipulated without evidence of occurrence or probability.',
  mechanism:incident?.mechanism??'This is a hypothetical damage case.',
  cost:displayMetrics?.cost??board.cost?.value??'Unknown',
  fullIncidentCost:'Unknown',
  orders:displayMetrics?.orders??board.orders?.value??'Unknown',
  recovery:production?.value??'Not modeled',
  recoveryQualifier:production?.detail??'Reference recovery only',
  conditionalContracts:'Not established: contract terms and applicability unverified',
  assetStatus:disrupted===null?'Source asset states not loaded':disrupted.length+' scenario-matched affected or contained asset records',
  sources:evidenceForIncident(incidentId),
  exclusions:'The operating subtotal is incomplete and not a real customer loss. Conditional contract exposure is NOT added. Unpriced categories include outside incident response, forensics, legal costs, reporting, settlements and actual lost margin.',
  unresolved:'No verified plant topology, customer orders, cost ledger, measured detection/response timing, or matched early/late containment counterfactual.'
 };
}

/**
 * Board brief figures from the same trueCostView the dashboard renders (step 4). No arithmetic:
 * every value is copied from the view, so the brief and the dashboard cannot disagree.
 * @param {any} view trueCostView() result
 */
export function briefTrueCost(view){
 if(!view?.available)return {available:false,sentence:view?.sentence??''};
 return {available:true,sentence:view.sentence,
  trueCost:{label:view.headline.label,value:view.headline.value,sub:view.headline.sub,bad:view.headline.bad?.line??null,source:view.headline.bandSource,unverified:view.headline.unverified},
  delayed:{label:view.delayed.label+', '+view.delayed.tag,value:view.delayed.value,note:view.delayed.note},
  supporting:view.supporting.map(k=>({id:k.id,label:k.label,value:k.value,bad:k.bad})),
  breakdown:view.breakdown.typical.rows.map(r=>({id:r.id,label:r.label,display:r.display,note:r.note})),
  breakdownTotal:view.breakdown.typical.total,notPriced:view.notPricedLine,rounding:view.roundingNote,shipLate:view.cases?.typical?.shipLate??null,likelihood:view.likelihood??null};
}
