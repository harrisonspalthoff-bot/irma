import {simulateOrderQueue} from './pairedProduction.js';

export const responseCases = [
 {id:'actionable',label:'Warning before impact',production:0,shipping:4},
 {id:'degraded',label:'Warning during disruption',production:4,shipping:8},
 {id:'discovered',label:'Discovered at outage',production:20,shipping:28},
];

export const examplePlant = {
 unitsPerHour:12, shiftHours:8, orders:8, unitsPerOrder:40, dueEvery:8,
 inventory:40, idleCostPerHour:180, restorationCostPerHour:250,
};

export function compareResponseScenarios(plant, cases) {
 const number=(value,label,min,max,integer=false)=>{
  if(value===''||value==null||!Number.isFinite(Number(value)))throw new Error(label+' is required.');
  const n=Number(value);
  if(n<min||n>max||(integer&&!Number.isInteger(n)))throw new Error(label+' must be '+(integer?'a whole number ':'')+'between '+min+' and '+max+'.');
  return n;
 };
 const rate=number(plant.unitsPerHour,'Units per production hour',0.01,100000);
 const shift=number(plant.shiftHours,'Production hours per day',0.25,24);
 const count=number(plant.orders,'Orders in the queue',1,500,true);
 const units=number(plant.unitsPerOrder,'Units per order',1,100000,true);
 const due=number(plant.dueEvery,'Hours between order due times',0.25,168);
 const inventory=number(plant.inventory,'Finished units available',0,50000000,true);
 const idleRate=number(plant.idleCostPerHour,'Idle crew cost per hour',0,100000);
 const restoreRate=number(plant.restorationCostPerHour,'Restoration cost per hour',0,100000);
 const horizon=168;
 const orders=Array.from({length:count},(_,i)=>({orderId:'Order '+String(i+1).padStart(3,'0'),units,dueHour:(i+1)*due}));
 const productionWindows=Array.from({length:7},(_,i)=>({startHour:i*24,endHour:i*24+shift,unitsPerHour:rate}));
 const inputs=cases.map(c=>({...c,
  production:number(c.production,c.label+' production hold',0,horizon-1),
  shipping:number(c.shipping,c.label+' shipping hold',0,horizon),
 }));
 const results=simulateOrderQueue({orders,productionWindows,horizonHour:horizon,finishedGoodsUnits:inventory,cases:inputs.map(c=>({
  id:c.id,productionUnavailable:c.production?[{startHour:0,endHour:c.production}]:[],
  shippingUnavailable:c.shipping?[{startHour:0,endHour:c.shipping}]:[],
 }))}).results;
 return results.map((result,i)=>{
  const c=inputs[i];
  const restart=c.production===0?null:productionWindows.find(w=>w.endHour>c.production);
  const idleHours=productionWindows.reduce((sum,w)=>sum+Math.max(0,Math.min(w.endHour,c.production)-w.startHour),0);
  const idleCost=idleHours*idleRate;
  const restorationCost=Math.max(c.production,c.shipping)*restoreRate;
  const overdueUnshipped=result.outputs.filter(o=>o.shipHour===null&&o.dueHour<=horizon).length;
  return {...result,...c,restartHour:restart?Math.max(restart.startHour,c.production):null,
   idleHours,idleCost,restorationCost,operatingCost:idleCost+restorationCost,
   lateOrders:result.lateOrders+overdueUnshipped,overdueUnshipped,
  };
 });
}
