/**
 * IRMA run-v3 projector. No attack simulation, outage arithmetic or ROI logic
 * lives in the frontend. It validates referential integrity and exposes the
 * exact backend classification without rounding unknown into zero.
 */
export const FIXTURE_MACHINE_IDS = Object.freeze(['M1','M2','M3','M4','M5']);
export const FIXTURE_SERVICE_IDS = Object.freeze(['OFFICE_LAPTOP','IDENTITY','ERP_BILLING','ERP_PROCUREMENT','MES_DISPATCH_F1','OT_GATEWAY','OT1','QA_RELEASE_WM','WMS_SHIPPING']);
export const ALLOWED_CHILDREN = Object.freeze(['assetStates','serviceStates','orders','causalEdges','cyberRoutes','businessImpacts','costComponents','recoveryMachines','recoveryTasks','regulatoryReview','finishedGoods']);
const idText = v => typeof v==='string' && v.trim().length>0;
const runKey = x => x?.run_id ?? x?.runId;
function invariant(condition,message){if(!condition)throw new Error(`IRMA DATA CONTRACT: ${message}`);}
function uniqueIn(scene,key,path,required=false){let set=new Set();for(let item of scene[key]){const k=path(item);if(!k){invariant(!required,`${key} missing identity`);continue;}invariant(!set.has(k),`duplicate ${key} key ${k}`);set.add(k);}}
const keys={assetStates:r=>r.asset_id,serviceStates:r=>r.service_id,orders:r=>r.order_id,recoveryMachines:r=>r.asset_id,costComponents:r=>r.category};
/** Validated scenario data from one persisted run, not a mixture of runs. */
export function validateScenario(scene,{strict=true}={}){
 invariant(scene && typeof scene==='object','scenario object required');
 invariant(scene.run && idText(scene.run.run_id),'run_id required');
 invariant(idText(scene.run.scenario_id),'scenario_id required');
 for(const key of ALLOWED_CHILDREN){invariant(Array.isArray(scene[key]),`${key} must be an array (empty is permitted)`);
   for(const [i,row] of scene[key].entries()){
     invariant(row && typeof row==='object',`${key}[${i}] must be an object`);
     invariant(runKey(row)===scene.run.run_id,`${key}[${i}] belongs to a different run or has no run_id`);
     if(row.scenario_id)invariant(row.scenario_id===scene.run.scenario_id,`${key}[${i}] scenario differs from run`);
   }
 }
 for(const [key,path] of Object.entries(keys))uniqueIn(scene,key,path,true);
 const declaredAssets=new Set([...FIXTURE_MACHINE_IDS,...FIXTURE_SERVICE_IDS]);
 for(const state of scene.assetStates){invariant(FIXTURE_MACHINE_IDS.includes(state.asset_id),`unknown machine asset ${state.asset_id}`);}
 for(const state of scene.serviceStates){invariant(declaredAssets.has(state.service_id),`unknown service asset ${state.service_id}`);}
 for(const e of scene.cyberRoutes){invariant(idText(e.source)&&idText(e.target),'cyber route endpoints required');
   invariant(declaredAssets.has(e.source)&&declaredAssets.has(e.target),`unmapped cyber route ${e.source} -> ${e.target}`);
   if(e.kind==='VERIFIED_CYBER')invariant(idText(e.evidence_id)||idText(e.source_link_id),`verified route ${e.source} -> ${e.target} requires exact evidence`);
 }
 if(strict){invariant(scene.assetStates.length===FIXTURE_MACHINE_IDS.length,'reference scenario must include exact machine status coverage');}
 invariant(scene.run.reported_incident_total_usd===undefined || scene.run.reported_incident_total_usd===null || typeof scene.run.reported_incident_total_usd==='string' || typeof scene.run.reported_incident_total_usd==='number','invalid incident total');
 return scene;
}

/** Only a populated, finite numeric field is a quantity. Blank and null are UNKNOWN. */
export function optionalNumber(value){if(value===null||value===undefined||String(value).trim()==='')return null;const n=Number(value);return Number.isFinite(n)?n:null;}
export function moneyFace(value){const n=optionalNumber(value);return n===null?'Unknown':new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0}).format(n);}
export function machineVisualState(asset){if(!asset)return 'unknown';const p=String(asset.production_state??'');
 if(p==='MOTION_SERVICE_UNAVAILABLE'||p.includes('DIRECT_ASSET_UNAVAILABLE'))return 'constrained';
 if(p.includes('QUALITY_HOLD')||p.includes('QA_'))return 'qa';
 if(p==='AVAILABLE_UNDER_DECLARED_FIXTURE_CONDITIONS')return 'operational';
 return 'unknown';
}
export function presentScenario(scene){validateScenario(scene);
 const stateById=Object.fromEntries(scene.assetStates.map(s=>[s.asset_id,machineVisualState(s)]));
 const services=Object.fromEntries(scene.serviceStates.map(s=>[s.service_id,s]));
 const impacts=scene.businessImpacts[0]||{};
 const impactedOrders=scene.orders.filter(o=>(optionalNumber(o.shipment_delay_vs_baseline_h)??0)>0);
 const heldInvoices=scene.orders.filter(o=>(optionalNumber(o.invoice_delay_vs_baseline_h)??0)>0);
 const constrainedMachines=scene.assetStates.filter(a=>machineVisualState(a)==='constrained');
 const unknownCosts=scene.costComponents.filter(c=>optionalNumber(c.amount_usd)===null||String(c.status).includes('UNKNOWN'));
 const routeWarnings=scene.cyberRoutes.filter(e=>!e.evidence_id&&!e.source_link_id);
 const financialTotal=optionalNumber(scene.run.reported_incident_total_usd);
 const rem=Object.fromEntries(scene.recoveryMachines.map(r=>[r.asset_id,r]));
 return {run:scene.run,stateById,services,impacts,
   constrainedMachines,impactedOrders,heldInvoices,unknownCosts,financialTotal,
   businessFaceValue:optionalNumber(impacts.delayed_invoice_face_value_usd),
   conditionalPenalty:optionalNumber(impacts.conditional_reference_contract_penalty_usd),
   routeWarnings, recoveryByMachine:rem,
   allCostsQuantified:unknownCosts.length===0 && scene.costComponents.length>0,
   labels:{machineCount:`${constrainedMachines.length} / ${FIXTURE_MACHINE_IDS.length}`,
     shipping:`${impactedOrders.length} / ${scene.orders.length}`,
     billing: `${heldInvoices.length} / ${scene.orders.length}`}
 };
}
export function provenanceLabel(scene){return String(scene.run.provenance??'').startsWith('SYNTHETIC')?'SYNTHETIC REFERENCE':'PROVENANCE REQUIRES REVIEW';}
