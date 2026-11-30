import {v5Money} from '../v5/posture.js';
import {benchmarkCrewRate,INDUSTRY_BENCHMARKS,SIZE_COMPENSATION_SOURCE,cncIdleRate} from '../v5/industryBenchmarks.js';
import {initialPlantInputs,plantInputGroups,plantProfiles,profileInputs,inputDisclosure} from '../v5/plantProfiles.js';
export {initialPlantInputs,plantProfiles,profileInputs};
type PlantInputs=typeof initialPlantInputs;
export type InputGroup=keyof typeof plantInputGroups;
type Field=[keyof PlantInputs,string,Array<[string,string]>];
const opts=(values:number[],format:(n:number)=>string=String):Array<[string,string]>=>values.map(n=>[String(n),format(n)]);
const days=opts([0,1,3,7],n=>n===0?'None':n===1?'1 day':n+' days');
const yes:Array<[string,string]>=[['0','Not in place'],['1','In place (assumed)']];
const quotes=opts([0,10000,25000,50000,100000,250000,500000],n=>n===0?'Use the published benchmark':v5Money(n));
const costs=opts([0,1000,5000,10000,25000,50000,100000,250000],n=>n===0?'Not priced':v5Money(n));
/** Label for a preset value that is not one of the dropdown steps (Census presets derive exact values). */
const currentLabel=(id:string,v:unknown)=>typeof v==='number'?(['idle','orderValue','margin','technical','scrap','freight','responseQuoteUsd','legalQuoteUsd','penaltyPerOrderDay','recoveryDayCost'].includes(id)?v5Money(v):id==='capacity'?v.toLocaleString()+' units':v.toLocaleString()):String(v);
const fields:Field[]=[
 ['orders','Orders accepted per working day',opts([5,10,25,50,100,250,500])],
 ['size','Typical units per order',opts([1,5,10,25,50,100])],
 ['calendar','Production schedule',[['5:1','5 days / 1 shift'],['5:2','5 days / 2 shifts'],['6:2','6 days / 2 shifts'],['7:3','7 days / 3 shifts']]],
 ['capacity','Production capacity per working day',opts([100,250,300,500,1000,1500,2500],n=>n.toLocaleString()+' units')],
 ['margin','Contribution per unit (price minus materials and other costs that stop when production stops)',opts([0,10,25,50,100,250],n=>n===0?'Skip profit estimate':v5Money(n))],
 ['spare','Extra capacity for catch-up',opts([0,10,20,30,50],n=>n===0?'None':n+'%')],
 ['alternateShare','Output moved to another line during the outage',opts([0,10,25,50,75],n=>n===0?'None':n+'% of lost output')],
 ['recoveryDayCost','Extra cost per catch-up working day',opts([0,300,600,1500,3000],n=>n===0?'Not priced':v5Money(n))],
 ['initialBacklogDays','Existing unfinished work (days of demand)',days],
 ['inventoryDays','Applicable finished inventory (days of demand)',days],
 ['shippingHoldDays','Shipping unavailable (elapsed days)',opts([0,1,3,7,30],n=>n===0?'No assumed hold':n+' days')],
 ['idle','Idle labor per scheduled production hour',[['-1','Skip idle labor estimate'],...([['small',2,'1–49'],['medium',5,'100–499'],['large',20,'500+']] as const).map(([cohort,n,workers])=>[String(benchmarkCrewRate(n,cohort)),n+' idle workers · '+workers+' employee benchmark'] as [string,string]),...[2,5,20].map(n=>[String(benchmarkCrewRate(n)),n+' idle workers (US all-size benchmark)'] as [string,string]),...[2,5,20].map(n=>[String(cncIdleRate(n)),n+' idle CNC workers · CNC machinist wage benchmark'] as [string,string]),...opts([100,250,500,1000,2500],v5Money)]],
 ['orderValue','Typical sales value per order',opts([0,100,250,500,1000,2500,5000,10000,25000,50000],n=>n===0?'Skip sales exposure':v5Money(n))],
 ['technical','IT and OT rebuild: contractors, overtime, hardware (your figure)',costs],['responseQuoteUsd','Outside incident response quote (replaces the benchmark)',quotes],['legalQuoteUsd','Legal guidance quote (replaces the benchmark)',quotes],['scrap','Scrap and rework expense',costs],['freight','Expedited freight expense',costs],
 ['penaltyPerOrderDay','Late-delivery penalty per order per day (opt-in, capped per order, shown separately)',opts([0,25,50,100,250,500],n=>n===0?'Off':v5Money(n)+' per late order per day')],
 ['releasedWorkDays','Work already released to the floor when ERP is lost (assumption)',opts([0,1,2,3,5,10],n=>n===0?'None':n===1?'1 working day':n+' working days')],
 ['routeFamily','Production route',[['single','Whole plant (all machines)'],['mill3','3-axis milling, then finishing and inspection'],['mill5','5-axis milling, then finishing and inspection'],['turn','Turning, then finishing and inspection']]],
 ['sharedItPlants','Plants that share this business IT (ERP, email, sign-in)',opts([1,2,3,5,10,20],n=>n===1?'Just this plant':n+' plants')],
 ['paper','Manual order intake and paper travelers',yes],['resident','CNC programs stored on the machines',yes],['independentQa','Independent inspection records',yes],['manualShipping','Manual shipping documents',yes]
];
const descriptions:Record<InputGroup,string>={
 plant:'One shift is eight hours. Values are illustrative, not industry averages. Idle crew cost is payroll the plant pays anyway; catch-up hours cost time and a half on its wage share plus legally required benefits. The penalty rate is opt-in, capped for each order at its order value by default, and never added to costs.',
 recovery:'Catch-up hours are priced at the overtime rate unless you enter a cost per catch-up day, which overrides it. Output moved to another line reduces the backlog only.',
 orders:'Unfinished work and finished inventory are counted separately. Orders are counted in typical order sizes, not as specific customer orders.',
 cost:'Enter only new, non-overlapping cash costs. They add to the new cash cost.',
 company:'When business IT is in the incident, every plant that shares it stops. Each plant is treated as identical to this one. Outside response and legal are one engagement, priced on the combined revenue. OT-only incidents stay at one plant.',
 route:'Whole plant or one fictional product route, with capacity split equally across its machines. This is not an actual plant routing.',
 resilience:'A fallback removes one production gate (for example paper travelers replace electronic job release). It does not bring the failed system back.'
};
const shortLabels:Partial<Record<keyof PlantInputs,string>>={sharedItPlants:'Plants sharing business IT',orders:'Orders per day',size:'Units per order',calendar:'Work schedule',capacity:'Daily production capacity',margin:'Contribution per unit',spare:'Extra catch-up capacity',idle:'Idle crew cost per hour',orderValue:'Average order value',inventoryDays:'Finished inventory',initialBacklogDays:'Existing unfinished work',shippingHoldDays:'Shipping hold',alternateShare:'Output moved to another line',recoveryDayCost:'Cost per catch-up day',technical:'IT and OT rebuild (your figure)',responseQuoteUsd:'Incident response quote',legalQuoteUsd:'Legal quote',scrap:'Scrap and rework',freight:'Expedited shipping',penaltyPerOrderDay:'Late penalty per order per day',releasedWorkDays:'Work already released',routeFamily:'Production route',paper:'Paper work orders',resident:'Programs stored on machines',independentQa:'Independent inspection records',manualShipping:'Manual shipping documents'};
const groupHelp:Partial<Record<InputGroup,string>>={plant:'Eight inputs that drive every number. Each preset is the average 2022 Economic Census machine shop (NAICS 332710) in one employee-size class: receipts set orders a day, the idle crew is the production workers on a shift at the Census production wage plus BLS benefits (June 2026), and capacity is set at the Census 81.4% utilization for the industry group (NAICS 3327). Contribution per unit should leave out labor and other costs paid anyway.',recovery:'Alternate output, catch-up pricing and work already released.',orders:'Inventory and order value.',cost:'Costs you already know. A quote replaces the published benchmark; it is never added to it.',route:'Choose a fictional production route.',resilience:'Fallbacks the plant can run on while systems are down.'};
export function PlantScenarioInputs({values,onChange,group='plant'}:{values:PlantInputs;onChange:(values:PlantInputs)=>void;group?:InputGroup}){
 const {primary,advanced}=inputDisclosure(group);
 const renderFields=(keys:string[])=><div className="plant-fields">{keys.map(key=>{const field=fields.find(f=>f[0]===key);if(!field)return null;const [id,label,options]=field;
  return <label key={id}><span>{shortLabels[id]??label}</span><select aria-label={label} value={String(values[id])} onChange={ev=>onChange({...values,[id]:id==='calendar'||id==='routeFamily'?ev.currentTarget.value:Number(ev.currentTarget.value)})}>
   {(options.some(([value])=>value===String(values[id]))?options:[...options,[String(values[id]),currentLabel(id,values[id])] as [string,string]]).map(([value,name])=><option key={value} value={value}>{name}</option>)}
  </select></label>;
 })}</div>;
 return <section className="plant-config plant-context" aria-label={group==='plant'?'Configure plant':group+' assumptions'}>
  <p>{groupHelp[group]}</p>{primary.length>0&&renderFields(primary)}
  {advanced.length>0&&<details key={group} className="plant-input-disclosure"><summary>{group==='resilience'?'Individual fallbacks':'Additional assumptions'}</summary>{renderFields(advanced)}</details>}
  <details className="plant-input-disclosure plant-input-basis"><summary>Calculation basis</summary><p>{descriptions[group]}</p>{group==='cost'&&<p>Benchmark crew rates use <a href={INDUSTRY_BENCHMARKS.manufacturingLabor.source} target="_blank" rel="noopener noreferrer">BLS employer compensation</a> and <a href={SIZE_COMPENSATION_SOURCE.source} target="_blank" rel="noopener noreferrer">size-specific estimates</a> (June 2026); assumed paid idle headcount, not actual site payroll. Average order value prices shipment timing exposure only.</p>}</details>
 </section>;
}
