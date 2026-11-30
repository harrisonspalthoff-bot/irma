import {validateScenario} from '../domain/contract.js';
/** Injectable boundary: Foundry client performs actual OSDK reads, never UI calculations.
 * `fetchRun` must fetch an exact persisted object; `fetchChildren` must use exact run FK.
 */
export function createRunRepository({fetchRun,fetchChildren}){
 if(typeof fetchRun!=='function'||typeof fetchChildren!=='function')throw new Error('Foundry adapter requires fetchRun and fetchChildren');
 return {mode:'foundry',async getScenario(story){
   if(!story?.runId)throw new Error('Exact run ID required');
   const run=await fetchRun(story.runId);
   if(!run)throw new Error('Foundry run does not exist; no synthetic fallback');
   if(run.run_id!==story.runId||run.scenario_id!==story.scenarioId)throw new Error('Foundry run identity mismatch');
   const names=['assetStates','serviceStates','orders','causalEdges','cyberRoutes','businessImpacts','costComponents','recoveryMachines','recoveryTasks','regulatoryReview','finishedGoods'];
   const resolved=await Promise.all(names.map(async key=>[key,await fetchChildren(key,story.runId)]));
   const scene={run,...Object.fromEntries(resolved)};
   return validateScenario(scene,{strict:false});
 }};
}
