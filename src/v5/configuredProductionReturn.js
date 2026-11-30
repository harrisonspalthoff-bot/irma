/**
 * A single selected, source-keyed production-return basis.
 * A source recovery-band contradiction invalidates the configured projection,
 * including any machine-state return that comes from the same reference run.
 */
const validHour=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0;
/**
 * @param {{sourceHour?:number|null,assetHour?:number|null,endpoint?:{available?:boolean,categoryMismatch?:boolean,productionBackHours?:number|null}|null}} [input]
 * @returns {number|null}
 */
export function configuredProductionReturn({sourceHour=null,assetHour=null,endpoint=null}={}){
 if(endpoint?.categoryMismatch===true)return null;
 if(validHour(sourceHour))return sourceHour;
 if(validHour(assetHour))return assetHour;
 if(endpoint?.available===true&&validHour(endpoint.productionBackHours))return endpoint.productionBackHours;
 return null;
}
