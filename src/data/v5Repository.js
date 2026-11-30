import fixture from '../v5/v5_compact_reference.json' with {type:'json'};
import {checkV5Fixture,referenceProfile} from '../v5/posture.js';
import {orderExamplesForScenario} from '../v5/orderSample.js';
/** Public synthetic-mode only: real V5 result rows in the source ZIP, projected
 * into a 512-profile x 5-path x 5-band reference lookup. No cost calculations. */
function exactChildRows(byRun,cols,scenarioKey){
 if(!scenarioKey || !Object.prototype.hasOwnProperty.call(byRun,scenarioKey))return null;
 const rows=byRun[scenarioKey].map(vals=>({scenario_key:scenarioKey,...Object.fromEntries(cols.map((col,i)=>[col,vals[i]]))}));
 return rows;
}
export function createV5SyntheticRepository(){
 checkV5Fixture(fixture);
 return {mode:'synthetic',assets:fixture.assets,questions:fixture.questionList,levels:fixture.levels,claims:fixture.claims,dependencies:fixture.dependencies,
  async getProfile(answers){return referenceProfile(fixture,answers);},
  async getAssetStates(scenarioKey){return exactChildRows(fixture.assetStatesByScenario,fixture.assetStateColumns,scenarioKey);},
  async getRegulatoryItems(scenarioKey){return exactChildRows(fixture.regulatoryByScenario,fixture.regulatoryColumns,scenarioKey);},
  async getOrderExamples(scenarioKey){return orderExamplesForScenario(scenarioKey);},
  sourceVersion:fixture.templateVersion,sourceDigest:fixture.sourceSha256,
 };
}
export {createV5RunRepository} from './v5NativeRepository.js';
