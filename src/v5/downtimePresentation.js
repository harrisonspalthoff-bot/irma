/** V5 machine down_h is scheduled working downtime PER MACHINE, not elapsed outage. */
export function referenceMachineDowntime({assets,assetStates,scenarioKey}){
 if(!Array.isArray(assets)||!Array.isArray(assetStates)||!scenarioKey)return null;
 const machines=assets.filter(a=>a&&a.kind==='machine');
 if(!machines.length||assetStates.length!==assets.length||assetStates.some(r=>!r||r.scenario_key!==scenarioKey))return null;
 const permitted=new Set(assets.map(a=>a.id));
 const byId=new Map();
 for(const row of assetStates){
  if(typeof row.asset_id!=='string'||!permitted.has(row.asset_id)||byId.has(row.asset_id))return null;
  byId.set(row.asset_id,row);
 }
 let selected=null;
 for(const asset of machines){
  const row=byId.get(asset.id);
  if(!row||typeof row.down_h!=='number'||!Number.isFinite(row.down_h)||row.down_h<0)return null;
  if(selected===null||row.down_h>selected.hours)selected={assetId:asset.id,assetName:asset.short||asset.label||asset.id,hours:row.down_h};
 }
 return selected;
}
