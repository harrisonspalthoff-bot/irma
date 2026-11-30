/** Source-state to floor visual semantics. A dependency interruption is NOT cyber compromise. */
const mapping=Object.freeze({
 DIRECT:'direct', DAMAGED:'damaged', CONTAINED:'contained',
 BLOCKED:'constrained', DEPENDENT:'constrained', STOPPED:'constrained',
 ALTERNATE:'rerouted', OK:'available', NONE:'available', UNKNOWN:'unknown'
});
/** @returns {'direct'|'damaged'|'contained'|'constrained'|'rerouted'|'available'|'unknown'} */
export function semanticForState(state){
 return mapping[String(state??'').toUpperCase()]??'unknown';
}
export function shouldHighlight(semantic){
 return ['direct','damaged','contained','constrained','rerouted'].includes(semantic);
}

/**
 * One label and one color per floor semantic. The isometric floor, the grid view and the
 * legend all read this table, so a legend swatch is always the color its tiles are drawn in.
 */
export const SEMANTIC_STYLE=Object.freeze({
 direct:Object.freeze({label:'Down',color:'#fa7885'}),
 damaged:Object.freeze({label:'Damaged (assumed)',color:'#fb7373'}),
 constrained:Object.freeze({label:'Blocked by a dependency',color:'#e9b360'}),
 contained:Object.freeze({label:'Isolated by response',color:'#82bde6'}),
 rerouted:Object.freeze({label:'Running via alternate',color:'#77dcc6'}),
 available:Object.freeze({label:'No impact',color:'#8acfaf'}),
 unknown:Object.freeze({label:'State not set',color:'#b0c2cb'})
});
/** Legend order. `damaged` is listed only when a tile is drawn damaged. */
export function legendEntries(semantics){
 const present=new Set(semantics);
 return ['direct','damaged','constrained','contained','rerouted','available']
  .filter(k=>k!=='damaged'||present.has('damaged'))
  .map(k=>({id:k,...SEMANTIC_STYLE[k]}));
}
