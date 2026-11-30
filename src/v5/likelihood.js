/**
 * How often: a sourced floor on the annual chance that a US manufacturing site is a
 * publicly listed ransomware victim, and the expected annual cost at that floor.
 *
 * The rate is a floor on listings, not a forecast for this plant:
 *  - many victims pay, recover, or stay quiet and are never listed (pushes the true rate up);
 *  - not every listed incident stops production as modeled (pushes the disruptive rate down);
 *  - incidents are counted per company, establishments per site, and victims skew to the mid-market.
 * IRMA shows the floor and names these biases instead of picking an adjusted number.
 */
import {ECONOMIC_INDUSTRY_TOTALS} from './publicCalibrationEvidence.js';

const MFG=ECONOMIC_INDUSTRY_TOTALS.find(r=>r.naics==='31-33');

export const US_MANUFACTURING_RANSOMWARE_2025=Object.freeze({
 incidents:713,year:2025,scope:'US manufacturing ransomware incidents, claimed and confirmed, calendar 2025',
 source:'https://blog.checkpoint.com/security/why-manufacturing-cyber-security-is-becoming-more-complex-as-cyber-attacks-accelerate',
 crossCheck:Object.freeze({incidents:443,period:'January to July 2025',scope:'US manufacturing ransomware victims (Black Kite 2026 Manufacturing & Distribution Ransomware Report)',
  source:'https://infosecurity-magazine.com/news/manufacturing-22-ransomware-victims'})
});

export const US_MANUFACTURING_ESTABLISHMENTS=Object.freeze({count:MFG.establishments,period:MFG.period,source:MFG.source,scope:'US manufacturing establishments (NAICS 31-33), 2022 Economic Census'});

/** Annual listing rate per establishment: incidents / establishments. */
export const LISTED_ANNUAL_RATE=US_MANUFACTURING_RANSOMWARE_2025.incidents/US_MANUFACTURING_ESTABLISHMENTS.count;

/**
 * @param {number|null} typicalTrueCostUsd typical-case true cost for this plant
 * @param {number} [years=10]
 */
export function likelihoodFloor(typicalTrueCostUsd,years=10){
 const p=LISTED_ANNUAL_RATE;
 const oneIn=Math.round(1/p/10)*10;
 const chanceOverYears=1-Math.pow(1-p,years);
 const expected=typeof typicalTrueCostUsd==='number'&&Number.isFinite(typicalTrueCostUsd)&&typicalTrueCostUsd>0?typicalTrueCostUsd*p:null;
 return {annualRate:p,oneIn,years,chanceOverYears,expectedAnnualCostUsd:expected,
  incidents:US_MANUFACTURING_RANSOMWARE_2025.incidents,establishments:US_MANUFACTURING_ESTABLISHMENTS.count,
  source:US_MANUFACTURING_RANSOMWARE_2025.source,denominatorSource:US_MANUFACTURING_ESTABLISHMENTS.source};
}

export const LIKELIHOOD_ASSUMPTION=Object.freeze({id:'likelihood-floor',label:'How often: listed-victim floor',
 value:'713 US manufacturing ransomware incidents (2025) / 286,626 US manufacturing establishments (2022)',unit:null,basis:'source',
 source:US_MANUFACTURING_RANSOMWARE_2025.source,
 rationale:'A floor on how often a US manufacturing site is a publicly listed ransomware victim, about 1 in 400 a year. Black Kite counted 443 US manufacturing victims in January to July 2025, the same order. Unlisted victims push the real rate up; listed incidents that did not stop production push the disruptive rate down; victims skew to mid-sized companies. Expected annual cost = this rate x the typical true cost. For plants sharing business IT the rate is applied once to their combined cost, which is a further floor. Not this plant\'s forecast.'});
