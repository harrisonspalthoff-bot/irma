import {referenceEndpoint} from './referenceEndpoint.js';

/** Selected production milestone. One source-matched time, never a cohort span. */
export function productionHeadline(board,run,scenarioKey,sourceMode='reference'){
 if(!board)return {value:'Unavailable',detail:'No selected reference scenario',available:false};
 if(board.blocked)return {value:'Path blocked',detail:'Reference control assumptions block this pathway',available:false};
 if(run && typeof scenarioKey==='string' && scenarioKey && run.scenario_key===scenarioKey &&
   typeof run.production_back_h==='number' && Number.isFinite(run.production_back_h) && run.production_back_h>=0){
  return {value:'Day '+(run.production_back_h/24).toFixed(1),detail:'Selected run, elapsed hour '+run.production_back_h+'. QA and backlog clearance are separate milestones.',available:true};
 }
 if(sourceMode==='foundry'){
  if(!run||run.scenario_key!==scenarioKey)return {value:'Run not loaded',detail:'No source-matched production milestone from the selected Foundry run',available:false};
  return {value:'Not established',detail:'Selected run lacks a production-back milestone; verify dependencies and QA release',available:false};
 }
 const endpoint=referenceEndpoint(board);
 if(!endpoint.available)return {value:'No reference run',detail:endpoint.reason,available:false};
 return {
  value:endpoint.productionText,
  detail:endpoint.categoryMismatch?
   'Source inconsistency: '+endpoint.productionBackHours+' h exceeds the named recovery category. Not a plant restart forecast.':
   'Selected hypothetical slow-end endpoint at elapsed hour '+endpoint.productionBackHours+'; not a plant forecast.',
  available:!endpoint.categoryMismatch
 };
}
