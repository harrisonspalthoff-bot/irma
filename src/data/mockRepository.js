import reference from './reference_runs.json' with {type:'json'};
import {validateScenario} from '../domain/contract.js';
import {findReferenceRun} from '../domain/stories.js';
/** Explicit opt-in reference data; never silently selected when live Foundry fails. */
export function createSyntheticRepository(){return {
  mode:'synthetic',
  async getScenario(story){return validateScenario(structuredClone(findReferenceRun(reference,story)));},
  async listStories(){return reference.scenes.map(s=>({run_id:s.run.run_id,scenario_id:s.run.scenario_id}));}
};}
