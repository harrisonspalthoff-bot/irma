import {recoveryProfile} from './recoveryCalibration.js';
// Case-specific operational patterns, NOT claims that the named company owns
// or had these reference assets compromised. Scope limited to existing graph.
const pattern=Object.freeze({
 'boston-scientific-2026':Object.freeze({unavailable:['ERP','SHIP'],constrained:['MES','DNC','QMS'],basis:'Order intake, manufacturing services and shipping disruption; no confirmed SCADA compromise'}),
 'clorox-2023':Object.freeze({unavailable:[],constrained:['ERP','MES','SHIP'],basis:'Manual processing, partial continuity and fulfillment disruption'}),
 'norsk-hydro-2019':Object.freeze({unavailable:[],constrained:['ERP','MES','DNC','QMS'],basis:'Partial manual production and extrusion disruption; other divisions varied'})
});
export function overlayHistoricalStates({rows,studyId,selectedAssetId,technicalReadyHour,effect=false,response='discovered'}){
 if(!Array.isArray(rows)||!pattern[studyId]||!recoveryProfile(studyId))return rows;
 const p=pattern[studyId],known=new Set(rows.map(r=>r.asset_id));
 return rows.map(r=>{
  const id=r.asset_id;let state=r.state;
  // Preserve native path constraints. Qualify affected business functions,
  // do not depict a direct attack on a particular corporate controller.
  if(p.unavailable.includes(id))state='BLOCKED';
  else if(p.constrained.includes(id))state='DEPENDENT';
  if(id===selectedAssetId&&effect&&response==='actionable')state='ALTERNATE';
  const selected=id===selectedAssetId&&Number.isFinite(technicalReadyHour);
  return {...r,state,back_h:selected?technicalReadyHour:null,down_h:null,why:p.basis+'. IRMA reference asset / assumed dependency effect, not actual company equipment. '+(selected?'Local scenario technical return is assumed.':'No measured equipment return time.')};
 });
}
