import {useMemo} from 'react';
import {projectReferenceFloor as project,assetDisplayPoint,zoneDisplayPoint,deviceDimensions} from './isometricLayout.js';
import {semanticForState,shouldHighlight,SEMANTIC_STYLE} from './assetSemantics.js';
import {referenceDependencySegments} from './dependencySegments.js';
import './IsometricFloor.css';

type Asset={id:string;short:string;label:string;kind:string;zone:string;x:number;y:number};
type State={asset_id:string;state:string};
type Props={assets:Asset[];level:any;selected:string|null;select:(id:string)=>void;showEffects:boolean;assetStates?:State[];dependencies?:Array<{consumer:string;provider:string;relation:string;basis:string;edge_kind:string}>;showDependencies?:boolean};
const shades:Record<string,[string,string,string]>={
 machine:['#477a89','#2d5266','#1b4052'],it_endpoint:['#81a5b0','#426476','#294859'],
 it_service:['#8ba8b0','#426777','#2b4c5e'],ot_service:['#669bad','#355b6e','#214556'],
 ot_controller:['#8c9eaa','#516c7b','#344f5f'],conduit:['#91a3b2','#526f80','#314d61'],
 dock:['#a0a7a5','#6c7879','#465b5f']
};
const zoneTitles:Record<string,string>={OFFICE:'Corporate IT',SERVERS:'Plant systems',MILL3:'3-axis machining',MILL5:'5-axis and robotics',TURN:'Turning',INSPECT:'Inspection',WASH:'Finishing',DOCK:'Shipping'};
const path=(pts:number[][])=>pts.map(([x,y],i)=>(i?'L':'M')+x.toFixed(2)+' '+y.toFixed(2)).join(' ')+' Z';
function Machine({asset,status,active,select}:{asset:Asset;status:string;active:boolean;select:(id:string)=>void}){
 const [x,y]=assetDisplayPoint(asset);
 const {server,desk,dock,w,h,depth,rise,name,labelWidth}=deviceDimensions(asset);
 const left=x-w/2,top=y-h, right=x+w/2,offset=depth;
 const [upper,front,side]=shades[asset.kind]??shades.machine;
 const tint=(SEMANTIC_STYLE[status as keyof typeof SEMANTIC_STYLE]??SEMANTIC_STYLE.unknown).color;
 const alert=shouldHighlight(status);
 const title=asset.label+' · '+(status==='unknown'?'state not established':status==='constrained'?'operationally constrained':status==='direct'?'directly unavailable':status==='rerouted'?'running through alternate':status);
 return <g className={'iso-device'+(active?' selected':'')} role="button" tabIndex={0} aria-label={title+', inspect'} onClick={()=>select(asset.id)} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();select(asset.id);}}} data-asset-id={asset.id} data-status={status}>
  <title>{title}</title>
  {alert&&<ellipse cx={x+8} cy={y+4} rx={w*.91} ry="21" fill={tint} opacity=".26" className="iso-impact-halo"/>}
  <ellipse cx={x+8} cy={y+4} rx={w*.72} ry="12" fill="#030f1a" opacity=".5"/>
  <path d={path([[left,top],[left+offset,top-rise],[right+offset,top-rise],[right,top]])} fill={upper} stroke="#8fb8c1" strokeWidth=".7"/>
  <path d={path([[right,top],[right+offset,top-rise],[right+offset,y-rise],[right,y]])} fill={side} stroke="#193744" strokeWidth=".7"/>
  <path d={path([[left,top],[right,top],[right,y],[left,y]])} fill={front} stroke="#a1bdc7" strokeWidth=".65"/>
  {server?<g>
   {[1,2,3].map(i=><g key={i}><rect x={left+7} y={top+8+i*9} width={w-13} height="4" rx="1" fill="#0c2f3f" stroke="#6c9daf" strokeWidth=".5"/><circle cx={left+11} cy={top+10+i*9} r="1.1" fill="#8ee5d0"/></g>)}
  </g>:desk?<g><rect x={left+6} y={top+5} width={w-13} height="13" rx="1.5" fill="#092b3a" stroke="#80b3be"/><path d={'M '+(left+5)+' '+(top+19)+' h '+(w-8)+' l 3 4 h -'+(w-2)+' Z'} fill="#6d919e"/></g>
  :dock?<g><path d={'M '+(left+8)+' '+(top+8)+' h '+(w-16)+' v 14 h -'+(w-16)+' Z'} fill="#304f5e" stroke="#a2b6bd"/><line x1={x} y1={top+8} x2={x} y2={top+22} stroke="#b4c8cb"/></g>
  :<g><rect x={left+7} y={top+9} width={w-17} height={Math.max(10,h-18)} rx="2" fill="#0f3143" stroke="#6ba1b2" strokeWidth=".8"/><rect x={left+11} y={top+13} width={w-25} height="5" fill="#72b9c3" opacity=".55"/><circle cx={right-6} cy={top+4} r="2" fill="#9cddb1"/></g>}
  {status!=='unknown'&&<g pointerEvents="none" data-tile-tint={status}><path d={path([[left,top],[right,top],[right,y],[left,y]])} fill={tint} opacity={alert?.62:.28}/><path d={path([[right,top],[right+offset,top-rise],[right+offset,y-rise],[right,y]])} fill={tint} opacity={alert?.5:.22}/><path d={path([[left,top],[left+offset,top-rise],[right+offset,top-rise],[right,top]])} fill={tint} opacity={alert?.78:.35}/></g>}
  <circle cx={right+offset-1} cy={top-rise+2} r={active?6:4} fill={tint} stroke={active?'#fff':'#17313c'} strokeWidth="2"/>
  <rect data-isometric-label="true" x={x+4-labelWidth/2} y={y+7} width={labelWidth} height="20" rx="6" fill={active?'#2a6868':'#0c2837'} stroke={active?'#a9f1db':alert?tint:'#4a6d7c'} strokeWidth={active?'1.5':'.7'} opacity=".98"/>
  <text x={x+4} y={y+21} fill="#edf9f9" textAnchor="middle" fontSize="11" fontFamily="system-ui, sans-serif" fontWeight="700">{name}</text>
  <rect x={Math.min(left,x+4-labelWidth/2)} y={top-rise} width={Math.max(right+offset,x+4+labelWidth/2)-Math.min(left,x+4-labelWidth/2)} height={h+rise+27} fill="transparent" pointerEvents="all"/>
 </g>;
}
export function IsometricFloor(props:Props){
 const {assets,level,selected,select,showEffects,assetStates=[],dependencies=[],showDependencies=false}=props;
 const stateMap=useMemo(()=>new Map(assetStates.map(s=>[s.asset_id,s])),[assetStates]);
 const states=useMemo(()=>Object.fromEntries(assets.map(a=>{
  const source=stateMap.get(a.id);
  const status=!showEffects?'unknown':source?semanticForState(source.state):level?.declared_down?.includes(a.id)?'direct':level?.contained?.includes(a.id)?'contained':'unknown';
  return [a.id,status];
 })),[assets,stateMap,level,showEffects]);
 const dependencyLinks=useMemo(()=>{if(!showDependencies)return [];const links=referenceDependencySegments(assets,dependencies);return selected?links.filter(link=>link.from===selected||link.to===selected):links;},[assets,dependencies,showDependencies,selected]);
 const byId=new Map(assets.map(a=>[a.id,a]));
 const zones=useMemo(()=>Object.entries(zoneTitles).map(([id,title])=>{
  const list=assets.filter(a=>a.zone===id);
  if(!list.length)return null;
  const xp=list.reduce((n,a)=>n+a.x,0)/list.length,yp=list.reduce((n,a)=>n+a.y,0)/list.length;
  return {id,title,xp,yp};
 }).filter(Boolean) as Array<{id:string;title:string;xp:number;yp:number}>,[assets]);
 return <div className="factory-svg-fallback" role="region" aria-label="Interactive isometric manufacturing floor (software-rendered)">
  <div className="iso-scroll"><svg viewBox="0 0 1420 620" preserveAspectRatio="xMidYMid meet" role="group" aria-label="Selectable isometric reference production floor with 21 operational assets">
   <defs>
    <linearGradient id="floor-base" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stopColor="#254e5c"/><stop offset="100%" stopColor="#0b2b39"/></linearGradient>
    <linearGradient id="floor-back" x1="0" y1="0" x2="0" y2="1"><stop stopColor="#122b3b"/><stop offset="100%" stopColor="#071f2d"/></linearGradient>
    <filter id="iso-glow"><feGaussianBlur stdDeviation="6"/></filter>
   </defs>
   <rect width="1420" height="620" fill="url(#floor-back)"/>
   <path d={path([[...project(0,0)],[...project(42,0)],[...project(42,18)],[...project(0,18)]])} fill="url(#floor-base)" stroke="#648d9c" strokeWidth="2"/>
   {Array.from({length:15},(_,i)=>{
    const x=i*3,a=project(x,0),b=project(x,18);
    return <line key={'x'+i} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke="#7298a5" strokeOpacity=".2" strokeWidth="1"/>;
   })}
   {Array.from({length:10},(_,i)=>{
    const y=i*2,a=project(0,y),b=project(42,y);
    return <line key={'y'+i} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke="#7298a5" strokeOpacity=".18" strokeWidth="1"/>;
   })}
   {zones.map(zone=>{
    const [x,y]=zoneDisplayPoint[zone.id as keyof typeof zoneDisplayPoint]??project(zone.xp,zone.yp);
    return <g key={zone.id}><text x={x} y={y} fontSize="12" letterSpacing=".2" fill="#a9d3da" fontWeight="700" textAnchor="middle" stroke="#10303b" strokeWidth="3" paintOrder="stroke">{zone.title}</text></g>;
   })}
   {dependencyLinks.map(edge=>{
    const a=byId.get(edge.from),b=byId.get(edge.to);
    if(!a||!b)return null;
    const p=assetDisplayPoint(a),q=assetDisplayPoint(b);
    return <line key={edge.key} x1={p[0]} y1={p[1]-16} x2={q[0]} y2={q[1]-16} stroke="#97e4d8" strokeWidth="2" strokeDasharray="5 6" opacity=".65"/>;
   })}
   {assets.slice().sort((a,b)=>assetDisplayPoint(a)[1]-assetDisplayPoint(b)[1]).map(asset=><Machine key={asset.id} asset={asset} status={states[asset.id]??'unknown'} active={asset.id===selected} select={select}/>)}
  </svg></div>
  <div className="factory-fallback-foot"><span>Select equipment to see why it is affected</span><span>Schematic layout, not to scale</span></div>
 </div>;
}
