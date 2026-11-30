/** Native V5 reader: intentionally imports NO synthetic fixture data. */
/** Native OSDK adapter expects exactly the mapped V5 records. Fetching from a
 * Foundry run without linked asset rows must return null: NEVER infer red states. */
export function createV5RunRepository({getProfile,getPathOutcomes,getAssetStates,getRegulatoryItems,getRunDetails,getOrderExamples,assets,questions,levels,claims,dependencies=[]}){
 if(!getProfile||!getPathOutcomes||!getAssetStates||!Array.isArray(assets)||assets.length!==21)throw new Error('V5 Foundry adapter missing exact native object readers or template asset mapping');
 if(!Array.isArray(dependencies)||dependencies.some(d=>!d.consumer||!d.provider||!d.edge_kind))throw new Error('Native dependency contract must preserve typed source edges');
 return {mode:'foundry',assets,questions,levels,claims,dependencies,getRunDetails,getOrderExamples,
 async getProfile(answers){
   const {profileKeyFromAnswers}=await import('../v5/posture.js');const key=profileKeyFromAnswers(answers);
   const [profile,outcomes]=await Promise.all([getProfile(key),getPathOutcomes(key)]);
   if(!profile||profile.profile_key!==key)throw new Error('Foundry V5 posture profile not found or key mismatch');
   if(!Array.isArray(outcomes)||outcomes.length!==25||outcomes.some(o=>o.profile_key!==key))throw new Error('Foundry path outcome page missing or mismatched');
   const rowkeys=new Set(outcomes.map(o=>o.row_key));if(rowkeys.size!==25)throw new Error('Duplicate V5 path outcome identity');
   return {profile,profileKey:key,outcomes};
 },
 async getAssetStates(scenarioKey){
  if(!scenarioKey)return null;const rows=await getAssetStates(scenarioKey);
  if(rows===null)return null;if(!Array.isArray(rows)||rows.some(r=>r.scenario_key!==scenarioKey))throw new Error('V5 native asset states mismatch selected scenario');
  if(new Set(rows.map(r=>r.asset_id)).size!==rows.length)throw new Error('Duplicate V5 native asset ID');
  return rows;
 },
 async getRegulatoryItems(scenarioKey){
  if(!scenarioKey || typeof getRegulatoryItems!=='function')return null;
  const rows=await getRegulatoryItems(scenarioKey);
  if(rows===null)return null;
  if(!Array.isArray(rows)||rows.some(r=>r.scenario_key!==scenarioKey))throw new Error('V5 regulatory rows mismatch selected scenario');
  if(new Set(rows.map(r=>r.obligation_id)).size!==rows.length)throw new Error('Duplicate V5 regulatory obligation ID');
  return rows;
 }};
}
