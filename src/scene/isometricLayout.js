// Presentation-only coordinates. Never change source asset IDs, x/y, or GLB positions.
export const projectReferenceFloor=(x,y)=>[710+(x-21)*24-(y-9)*17,320+(x-21)*6+(y-9)*16];
const display={WS:[360,130],IDP:[465,130],EMAIL:[570,130],ERP:[310,220],CUI:[415,220],CAM:[520,220],FW:[690,185],MES:[790,185],DNC:[650,270],QMS:[750,270],PLC_R:[580,350]};
export const assetDisplayPoint=asset=>display[asset.id]??projectReferenceFloor(asset.x,asset.y);
export const zoneDisplayPoint={OFFICE:[465,65],SERVERS:[740,120],MILL3:[183,220],MILL5:[515,295],TURN:[860,380],INSPECT:[1035,224],WASH:[860,160],DOCK:[1108,380]};
export function deviceDimensions(asset){
 const server=['it_service','ot_service','ot_controller','conduit'].includes(asset.kind),desk=asset.kind==='it_endpoint',dock=asset.kind==='dock';
 const w=server?28:desk?42:dock?73:56,h=server?42:desk?20:dock?26:36,depth=server?13:desk?15:dock?27:20,rise=server?8:desk?11:dock?16:15;
 const name=asset.short.length>13?asset.short.slice(0,12)+'…':asset.short,labelWidth=Math.max(40,name.length*6+12);
 return {server,desk,dock,w,h,depth,rise,name,labelWidth};
}
export function displayBounds(asset){
 const [x,y]=assetDisplayPoint(asset),{w,h,depth,rise,labelWidth}=deviceDimensions(asset);
 return {left:Math.min(x-w/2,x+4-labelWidth/2),top:y-h-rise,right:Math.max(x+w/2+depth,x+4+labelWidth/2),bottom:y+27};
}
