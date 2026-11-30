import {Search} from 'lucide-react';
import {IsometricFloor} from '../scene/IsometricFloor';
import {PlantImpactMap} from '../scene/PlantImpactMap';
import {semanticForState,legendEntries} from '../scene/assetSemantics.js';
import type {Scenario} from './useScenario';

export function FloorPanel({s}:{s:Scenario}){
 const states=s.floorStates??[];
 const level=s.board&&!s.blocked?s.board.level:null;
 const showEffects=Boolean(s.board&&!s.blocked);
 const affected=states.filter((r:any)=>['direct','damaged','constrained','contained'].includes(semanticForState(r.state))).length;
 const select=(id:string)=>s.inspectAsset(id);
 const legend=legendEntries(states.map((r:any)=>semanticForState(r.state)));
 const props={assets:s.repository.assets,level,selected:s.selectedAsset,select,showEffects,assetStates:states,dependencies:s.repository.dependencies??[],showDependencies:s.showDependencies||Boolean(s.selectedAsset)};
 return <div className="m4-floor">
  <header className="m4-floor-head">
   <div><h2 id="floor-title">Plant floor</h2><p data-testid="floor-count">{showEffects&&states.length?affected+' of '+s.repository.assets.length+' assets affected':'Select equipment to see its role'}</p></div>
   <div className="m4-floor-tools">
    <div className="m4-segmented m4-segmented-small" role="group" aria-label="Floor view">
     <button type="button" aria-pressed={s.floorView==='floor'} onClick={()=>s.setFloorView('floor')}>Floor</button>
     <button type="button" aria-pressed={s.floorView==='grid'} onClick={()=>s.setFloorView('grid')}>Grid</button>
    </div>
    <button type="button" className="m4-link-button" aria-pressed={s.showDependencies} onClick={()=>s.setShowDependencies(!s.showDependencies)}>{s.showDependencies?'Hide links':'Show links'}</button>
    <button type="button" className="m4-link-button" onClick={()=>s.inspectAsset(null)} aria-label="Find asset"><Search size={14}/>Find</button>
   </div>
  </header>
  <div className={'m4-floor-view'+(s.floorView==='grid'?' is-grid':'')}>
   {s.floorView==='floor'?<IsometricFloor {...props}/>:<PlantImpactMap {...props}/>}
  </div>
  <footer className="m4-floor-legend">{legend.map(e=><span key={e.id} data-legend={e.id}><i className="legend-dot" style={{background:e.color}}/>{e.label}</span>)}{s.assetStatus&&<small>{s.assetStatus}</small>}</footer>
 </div>;
}
