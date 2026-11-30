import {semanticForState} from '../scene/assetSemantics.js';

// This module deliberately never fills an absent equipment specification with a guess.
const names={
 it_endpoint:'IT workstation',it_service:'Business / IT service',ot_service:'Plant service',
 ot_controller:'OT controller',conduit:'IT/OT access conduit',machine:'Production equipment',dock:'Shipping / fulfillment'
};
const states={
 DIRECT:{label:'Directly unavailable',tone:'direct',qualification:'Direct outage declared in the fictional model; not proof that the asset was hacked.'},
 DAMAGED:{label:'Physical damage modeled',tone:'damaged',qualification:'Physical damage is assumed for this scenario, not observed on real equipment.'},
 BLOCKED:{label:'Work blocked',tone:'constrained',qualification:'The equipment is not established as compromised. A required production function is unavailable.'},
 DEPENDENT:{label:'Dependency affected',tone:'constrained',qualification:'The dependency is modeled; no direct attacker access or physical damage is demonstrated.'},
 STOPPED:{label:'Production stopped',tone:'constrained',qualification:'Operational stoppage does not establish controller compromise.'},
 CONTAINED:{label:'Isolated by response',tone:'contained',qualification:'A containment decision is not evidence of attacker control.'},
 ALTERNATE:{label:'Running via alternate',tone:'rerouted',qualification:'Modeled alternative is available; do not classify this asset as down.'},
 OK:{label:'No modeled impairment',tone:'available',qualification:'No effect in this selected synthetic scenario; real-world health is unverified.'},
 NONE:{label:'No modeled impairment',tone:'available',qualification:'No effect in this selected synthetic scenario; real-world health is unverified.'},
 UNKNOWN:{label:'State not established',tone:'unknown',qualification:'No supported operational state can be inferred.'}
};
const pretty=(s)=>String(s||'').replaceAll('_',' ').toLowerCase().replace(/^./,s=>s.toUpperCase());
const known=(...candidates)=>candidates.find(v=>v!==undefined&&v!==null&&String(v).trim()!=='')??null;
const depsFor=(asset,edges=[])=>{
 const relevant=edges.filter(e=>e.consumer===asset.id||e.provider===asset.id);
 return {
  requires: relevant.filter(e=>e.consumer===asset.id).map(e=>({id:e.provider,relation:e.relation,basis:e.basis,kind:e.edge_kind})),
  serves: relevant.filter(e=>e.provider===asset.id).map(e=>({id:e.consumer,relation:e.relation,basis:e.basis,kind:e.edge_kind})),
 };
};
export function profileForAsset(asset,sourceState,deps=[],options={}){
 if(!asset||typeof asset.id!=='string'||!asset.id)throw new Error('Asset identity is required');
 if(sourceState && sourceState.asset_id!==asset.id)throw new Error('Asset state identity mismatch');
 const code=options.pathBlocked?'UNKNOWN':sourceState?.state??(options.declaredDown?'DIRECT':'UNKNOWN');
 const state=states[String(code||'UNKNOWN').toUpperCase()]??states.UNKNOWN;
 const spec=asset.specs&&typeof asset.specs==='object'?asset.specs:{};
 const type=names[asset.kind]??pretty(asset.kind||'Asset');
 const lines=depsFor(asset,deps);
 return {
  id:asset.id,label:asset.label||asset.short||asset.id,short:asset.short||asset.id,zone:asset.zone||'Not documented',
  assetClass:type,stateCode:code,status:state.label,tone:state.tone,explanation:state.qualification,
  reason:sourceState?.why|| (options.declaredDown?'Direct synthetic outage asserted; detailed state unavailable.':'No scenario-matched asset state supplied.'),
  affected:sourceState?.affected===true,downHour:Number.isFinite(sourceState?.down_h)?sourceState.down_h:null,
  backHour:Number.isFinite(sourceState?.back_h)?sourceState.back_h:null,
  holdsCdi:sourceState?.holds_cdi===true,
  specs:[
   {label:'Equipment / system class',value:type,verified:'fixture'},
   {label:'Manufacturer',value:known(asset.manufacturer,spec.manufacturer),verified:'optional'},
   {label:'Model',value:known(asset.model,spec.model),verified:'optional'},
   {label:'Serial / asset tag',value:known(asset.serial_number,asset.serial,spec.serial_number,spec.asset_tag),verified:'optional'},
   {label:'Controller / firmware',value:known(asset.firmware,spec.firmware,spec.controller),verified:'optional'},
   {label:'Rated capacity / cycle',value:known(asset.rated_capacity,spec.rated_capacity,spec.cycle_time),verified:'optional'},
  ],
  dependencies:lines, hasSpecs:lines!==undefined&&[
    asset.manufacturer,asset.model,asset.serial_number,asset.firmware,asset.rated_capacity,
    spec.manufacturer,spec.model,spec.serial_number,spec.firmware,spec.rated_capacity,spec.cycle_time
  ].some(x=>x!==null&&x!==undefined&&String(x).trim()!==''),
  basis:'Synthetic reference plant · dependency relationships are template assumptions unless a site-specific source is supplied'
 };
}
export function dependencyLabel(relation){return pretty(relation||'Dependency');}
export function machineStatusTone(state){return semanticForState(state);}
