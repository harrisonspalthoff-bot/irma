import {benchmarkCrewRate,INDUSTRY_BENCHMARKS} from './industryBenchmarks.js';
import {MACHINE_SHOP_SIZE_CLASSES,averageEstablishment,MACHINE_SHOP_MANUFACTURING_2022,QPC_BENCHMARKS} from './publicCalibrationEvidence.js';

/**
 * Pre-revenue example plants (fictional; 2 / 5 / 20 idle crew at BLS size-specific
 * compensation). Kept unchanged as the fixed reference plants for the model tests and the
 * worked example in docs/design/TRUE_COST_SPEC.md section 3 ("medium" there is
 * EXAMPLE_PLANTS.medium). The UI presets are the Census-anchored presets below.
 */
export const EXAMPLE_PLANT_INPUTS={orders:25,size:10,calendar:'5:2',capacity:300,margin:50,spare:20,idle:benchmarkCrewRate(5,'medium')??250,orderValue:1000,inventoryDays:0,shippingHoldDays:0,recoveryDayCost:0,alternateShare:0,routeFamily:'single',paper:0,resident:0,independentQa:0,manualShipping:0,technical:0,scrap:0,freight:0,responseQuoteUsd:0,legalQuoteUsd:0,initialBacklogDays:0,penaltyPerOrderDay:0,releasedWorkDays:2,sharedItPlants:1};
export const EXAMPLE_PLANTS=Object.freeze({
 small:{label:'Small plant example',inputs:{...EXAMPLE_PLANT_INPUTS,orders:5,calendar:'5:1',capacity:100,idle:benchmarkCrewRate(2,'small')??100}},
 medium:{label:'Medium plant example',inputs:{...EXAMPLE_PLANT_INPUTS}},
 large:{label:'Large plant example',inputs:{...EXAMPLE_PLANT_INPUTS,orders:100,calendar:'6:2',capacity:1500,idle:benchmarkCrewRate(20,'large')??1000}}
});

/**
 * Census-anchored presets (PM review 2026-11-28). Each preset is the average establishment of an
 * observed 2022 Economic Census size class for NAICS 332710 Machine shops (the template is a
 * machine shop; NAICS 3327 has the same withheld classes, so the narrower industry is used).
 * Classes: 20 to 49, 50 to 99, and 100 to 249 employees. The 250 to 499 class has a withheld
 * establishment count (flag D), so no average exists for it; the next class down is used.
 * Derivation, each step labeled in PRESET_DERIVATION[key].basis:
 *  receipts, employees, payroll = class total / class establishments                     source (Census 2022 EC2200SIZEEMPEST)
 *  orders/day   = round(receipts / (order value x working days a week x 52))              derived
 *  production workers = employees x 332710 production-worker share (77.5%)                source (Census 2022 EC2231BASIC), industry-wide share
 *  crew/hour    = round(production workers x 1,905 annual hours per production worker
 *                 / (working days x shifts x 8 h x 52))                                     source hours; assumption that paid hours spread evenly over scheduled hours
 *  base wage    = 332710 production wages per hour worked ($28.39, Census 2022) less the paid-leave
 *                 pay it contains: x BLS wages / (wages + paid leave) = 32.50 / 36.14       source
 *  $/crew-hour  = base wage x BLS ECEC 2026-Q2 manufacturing total compensation / wages (1.496); the
 *                 BLS loading adds paid leave back once (idle wages only; overtime uses
 *                 overtimeRateForIdle: 1.5 x wage plus legally required benefits)            source
 *  capacity     = units a day / 81.4%, Census QPC 2026-Q2 full production utilization, NAICS 3327
 *                 (owner decision C, 2026-11-28). Not seasonally adjusted; 3327 is the industry
 *                 group (machine shops; turned product; screw, nut and bolt), not 332710 alone  source
 * Kept (assumptions, unchanged): 10 units per order, $1,000 order value, $50 contribution per
 * unit, 20% catch-up capacity, penalties off, schedules 5:1 / 5:2 / 6:2.
 */
const M=MACHINE_SHOP_MANUFACTURING_2022;
const BLS=INDUSTRY_BENCHMARKS.manufacturingLabor;
const BEN=INDUSTRY_BENCHMARKS.manufacturingBenefitComponents;
/** Production base wage per hour worked, without the paid-leave pay inside Census wages per worked hour. */
export const PRODUCTION_BASE_WAGE_USD=Math.round(M.derived.productionWagePerHourUsd*BEN.wages/(BEN.wages+BEN.paidLeave)*100)/100;
export const PRODUCTION_CREW_RATE_USD=Math.round(PRODUCTION_BASE_WAGE_USD*(BLS.total/BLS.wages)*100)/100;
/** Census QPC 2026-Q2 full production utilization, NAICS 3327 (percent). */
export const PRESET_UTILIZATION_PCT=QPC_BENCHMARKS.find(r=>r.naics==='3327').fullUtil;
const PRESET_CLASS=Object.freeze({small:'225',medium:'230',large:'235'});
/** @param {'small'|'medium'|'large'} key @returns {{inputs:typeof EXAMPLE_PLANT_INPUTS,derivation:any}} */
function censusPreset(key){
 const legacy=EXAMPLE_PLANTS[key].inputs;
 const [days,shifts]=legacy.calendar.split(':').map(Number);
 const cls=MACHINE_SHOP_SIZE_CLASSES.find(r=>r.empszfe===PRESET_CLASS[key]);
 const avg=averageEstablishment(cls);
 if(!avg)throw new Error('Census size class '+PRESET_CLASS[key]+' has no published establishment count');
 const orders=Math.round(avg.receiptsUsd/(legacy.orderValue*days*52));
 const revenue=orders*legacy.orderValue*days*52;
 const productionWorkers=avg.employees*M.derived.productionWorkerShare;
 const crew=Math.round(productionWorkers*M.derived.hoursPerProductionWorker/(days*shifts*8*52));
 const idle=Math.round(crew*PRODUCTION_CREW_RATE_USD*100)/100;
 const ratio=100/PRESET_UTILIZATION_PCT;
 const capacity=Math.round(orders*legacy.size*ratio);
 const inputs={...legacy,orders,capacity,idle};
 const derivation={sizeClass:cls.label,empszfe:cls.empszfe,classEstablishments:cls.establishments,receiptsUsd:Math.round(avg.receiptsUsd),employees:Math.round(avg.employees*10)/10,payrollUsd:Math.round(avg.payrollUsd),
  annualRevenueUsd:revenue,productionWorkers:Math.round(productionWorkers*10)/10,crewPerScheduledHour:crew,crewRateUsd:PRODUCTION_CREW_RATE_USD,baseWageUsd:PRODUCTION_BASE_WAGE_USD,utilizationPct:PRESET_UTILIZATION_PCT,capacityToDemandRatio:Math.round(ratio*10000)/10000,unitsPerDay:orders*legacy.size,orderValueUsd:legacy.orderValue,
  basis:{receiptsUsd:'source',employees:'source',payrollUsd:'source',orders:'derived',annualRevenueUsd:'derived',productionWorkers:'source',crewPerScheduledHour:'assumption',crewRateUsd:'source',idle:'derived',capacity:'source',size:'assumption',orderValue:'assumption',margin:'assumption',spare:'assumption',calendar:'assumption',penaltyPerOrderDay:'assumption'},
  sources:[cls.source,M.source,BLS.source,BEN.source,QPC_BENCHMARKS.find(r=>r.naics==='3327').source],naics:'332710'};
 return {inputs,derivation};
}
const built={small:censusPreset('small'),medium:censusPreset('medium'),large:censusPreset('large')};
const millions=n=>'$'+(n>=1e8?Math.round(n/1e6):Math.round(n/1e5)/10)+'M';
export const PRESET_DERIVATION=Object.freeze(Object.fromEntries(Object.entries(built).map(([k,v])=>[k,Object.freeze(v.derivation)])));
/** @param {'small'|'medium'|'large'} k */
const presetEntry=k=>({label:'About '+millions(built[k].derivation.receiptsUsd)+', about '+Math.round(built[k].derivation.employees)+' employees',
 short:millions(built[k].derivation.receiptsUsd),people:Math.round(built[k].derivation.employees)+' employees',sizeClass:built[k].derivation.sizeClass,inputs:built[k].inputs});
export const plantProfiles={small:presetEntry('small'),medium:presetEntry('medium'),large:presetEntry('large')};
/** Default UI plant: the middle preset (50 to 99 employees).
 * @type {typeof EXAMPLE_PLANT_INPUTS} */
export const initialPlantInputs={...plantProfiles.medium.inputs};
// Eight primary inputs (Configure Plant), each of which changes at least one output
// (tests/configured-run.test.mjs). Everything else is an advanced assumption.
// Annual protection spend was removed: it changed no output.
export const plantInputGroups={
 plant:['orders','size','calendar','capacity','spare','margin','idle','penaltyPerOrderDay'],
 recovery:['alternateShare','recoveryDayCost','releasedWorkDays'],
 orders:['initialBacklogDays','inventoryDays','shippingHoldDays','orderValue'],
 cost:['technical','scrap','freight','responseQuoteUsd','legalQuoteUsd'],
 route:['routeFamily'],
 company:['sharedItPlants'],
 resilience:['paper','resident','independentQa','manualShipping']
};
export function profileInputs(key){return Object.hasOwn(plantProfiles,key)?{...plantProfiles[key].inputs}:null}

// Progressive disclosure is presentation only. All original assumptions remain editable.
export const primaryPlantInputs={plant:plantInputGroups.plant,recovery:[],orders:['inventoryDays'],cost:[],route:['routeFamily'],company:['sharedItPlants'],resilience:[]};
export function inputDisclosure(group){
 const all=plantInputGroups[group]??[],primary=primaryPlantInputs[group]??[];
 return {primary:[...primary],advanced:all.filter(key=>!primary.includes(key))};
}
