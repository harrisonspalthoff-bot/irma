import {useMemo} from 'react';
import {semanticForState,SEMANTIC_STYLE} from './assetSemantics.js';
import {referenceDependencySegments} from './dependencySegments.js';
import './PlantImpactMap.css';

type Asset={id:string;label:string;short:string;zone:string;x:number;y:number};
type Row={asset_id:string;state:string;why?:string};
type Props={assets:Asset[];level:any;selected:string|null;select:(id:string)=>void;showEffects:boolean;assetStates?:Row[];dependencies?:Array<{consumer:string;provider:string;relation:string;basis:string;edge_kind:string}>;showDependencies?:boolean};
const ZONES=[['OFFICE','Corporate IT','Identity, engineering, orders'],['SERVERS','Plant systems','IT/OT firewall and production systems'],['MILL3','3-axis machining','Primary CNC milling'],['MILL5','5-axis & robotics','Robot-loaded machining'],['TURN','Turning','CNC lathes'],['INSPECT','Inspection','Quality release'],['WASH','Finishing','Wash and deburr'],['DOCK','Shipping','Fulfillment and documents']];
const NAMES:Record<string,string>=Object.fromEntries(Object.entries(SEMANTIC_STYLE).map(([k,v])=>[k,v.label]));
export function PlantImpactMap({assets,level,selected,select,showEffects,assetStates=[],dependencies=[],showDependencies=false}:Props){
 const byId=useMemo(()=>new Map(assetStates.map((s:Row)=>[s.asset_id,s])),[assetStates]);
 const stateOf=(asset:Asset)=>{
  if(!showEffects)return 'unknown';
  const row=byId.get(asset.id);
  if(row)return semanticForState(row.state);
  if(level?.declared_down?.includes(asset.id))return 'direct';
  if(level?.contained?.includes(asset.id))return 'contained';
  return 'unknown';
 };
 const lines=useMemo(()=>{if(!showDependencies)return [];const rows=referenceDependencySegments(assets,dependencies);return selected?rows.filter(e=>e.from===selected||e.to===selected):rows},[assets,dependencies,showDependencies,selected]);
 return <div className="plant-impact-map" aria-label="Reference manufacturing plant asset impact map">
   <div className="plant-impact-zones">{ZONES.map(([id,title,description])=>{
   const items=assets.filter(a=>a.zone===id);
   if(!items.length)return null;
   return <section className="plant-impact-zone" key={id} aria-label={title}>
    <header><div><h3>{title}</h3><p>{description}</p></div><span>{items.length}</span></header>
    <div className="plant-impact-assets">{items.map(a=>{
     const tone=stateOf(a),row=byId.get(a.id);
     return <button key={a.id} className={'plant-impact-asset tone-'+tone+(selected===a.id?' is-selected':'')} onClick={()=>select(a.id)} aria-label={a.label+', '+NAMES[tone]+'. Inspect asset'} title={a.label+' · '+NAMES[tone]+(row?.why?' · '+row.why:'')}>
      <span className="plant-impact-dot" style={{background:SEMANTIC_STYLE[tone as keyof typeof SEMANTIC_STYLE]?.color}}/><span className="plant-impact-names"><b>{a.short}</b><small>{NAMES[tone]}</small></span><span className="plant-impact-inspect">Inspect</span>
     </button>
    })}</div>
   </section>
  })}</div>
  {showDependencies&&<section className="plant-impact-links" aria-label="Recorded reference dependencies">
   <b>Recorded dependencies</b><p>Which system each asset needs to run. Not attacker movement.</p>
   <div>{lines.length?lines.map(edge=><span key={edge.key}>{assets.find(a=>a.id===edge.from)?.short??edge.from} <b>supports</b> {assets.find(a=>a.id===edge.to)?.short??edge.to}</span>):<span>This asset has no direct asset-to-asset links; it depends on plant-level production gates.</span>}</div>
   <small>Plant-level production gates (job release, programs, inspection) are not drawn as links.</small>
  </section>}
 </div>
}