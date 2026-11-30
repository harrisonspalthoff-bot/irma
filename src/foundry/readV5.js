import {createV5RunRepository} from '../data/v5NativeRepository.js';
import {BANDS, PATHS} from '../v5/posture.js';
import {sourceMatchedOrderExamples} from '../v5/nativeOrders.js';

const toSourceRow = row => Object.fromEntries(
 Object.entries(row)
  .filter(([key]) => !key.startsWith('$'))
  .map(([key, value]) => [key.replace(/[A-Z]/g, letter => '_' + letter.toLowerCase()), value ?? null])
);

const runFields = [
 'scenarioKey','runId','restoreH','servicesRestoredH','productionBackH',
 'backlogClearedH','calculatedCostUsd','lateOrders','engineVersion'
];
// OSDK returns 'long' properties as strings. These IrmaV5PathOutcome fields are
// 'long' in @irma-v5/sdk; convert them so the model receives integers.
const pathOutcomeNumericFields = [
 'blast_radius_level','idle_operator_hours_min','idle_operator_hours_max','late_orders_min',
 'late_orders_max','production_back_min_h','production_back_max_h','slow_end_late_orders'
];

const runNumericFields = [
 'restore_h','services_restored_h','production_back_h','backlog_cleared_h',
 'calculated_cost_usd','late_orders'
];

function normalizeNumericFields(row, fields) {
 for (const field of fields) {
  const value = row[field];
  if (value == null) continue;
  const number = typeof value === 'string' && /^\d+(?:\.\d+)?$/.test(value) ? Number(value) : value;
  if (typeof number !== 'number' || !Number.isFinite(number) || number < 0 || number > Number.MAX_SAFE_INTEGER) {
   throw new Error('Foundry returned an invalid numeric value for ' + field);
  }
  row[field] = number;
 }
 return row;
}

async function collect(objects, description, key, expectedCount) {
 const rows = [];
 const keys = new Set();
 for await (const object of objects.asyncIter({ $pageSize: 50 })) {
  const row = toSourceRow(object);
  const identity = row[key];
  if (typeof identity !== 'string' || !identity || keys.has(identity)) {
   throw new Error(description + ' contains an invalid or duplicate identity');
  }
  keys.add(identity);
  rows.push(row);
  if (rows.length > expectedCount) throw new Error(description + ' returned too many rows');
 }
 if (rows.length !== expectedCount) throw new Error(description + ' returned an incomplete result');
 return rows;
}

export async function readV5(client, sdk, layout) {
 const query = (type, field, value) => client(sdk[type]).where({[field]: {$eq: value}});
 const byScenario = async (type, scenarioKey, identity, count) => {
  const rows = await collect(query(type, 'scenarioKey', scenarioKey), type, identity, count);
  if(rows.some(row=>row.scenario_key!==scenarioKey))throw new Error(type+' returned foreign scenario rows');
  return rows;
 };
 const claims = await collect(client(sdk.IrmaV5EvidenceClaim), 'V5 evidence', 'claim_id', 22);

 return createV5RunRepository({
  assets: layout.assets,
  questions: layout.questionList,
  // Live blast-radius colors require asset-state records. No fixture outage levels.
  levels: [],
  claims,
  dependencies: layout.dependencies,
  async getProfile(key) {
   return toSourceRow(await client(sdk.IrmaV5PostureProfile).fetchOne(key));
  },
  async getPathOutcomes(key) {
   const rows = await collect(query('IrmaV5PathOutcome', 'profileKey', key), 'V5 path outcomes', 'row_key', 25);
   const pathBands = new Set(rows.map(({path_id, band_id}) => JSON.stringify([path_id, band_id])));
   if (pathBands.size !== 25 || rows.some(row => !PATHS.includes(row.path_id) || !BANDS.includes(row.band_id))) {
    throw new Error('Foundry returned an invalid path and recovery band matrix');
   }
   return rows.map(row => normalizeNumericFields(row, pathOutcomeNumericFields));
  },
  async getAssetStates(key) {
   const rows = await byScenario('IrmaV5AssetState', key, 'asset_id', layout.assets.length);
   const known = new Set(layout.assets.map(asset => asset.id));
   if (rows.some(row => !known.has(row.asset_id))) throw new Error('Foundry returned an unknown floor asset');
   return rows.map(row => normalizeNumericFields(row, ['down_h','back_h']));
  },
  getRegulatoryItems: key => byScenario('IrmaV5RegulatoryItem', key, 'obligation_id', 6),
  async getRunDetails(key) {
   const [run, costs] = await Promise.all([
    client(sdk.IrmaV5ScenarioRun).fetchOne(key, { $select: runFields })
     .then(row => normalizeNumericFields(
      toSourceRow(Object.fromEntries(runFields.map(field => [field, row[field]]))), runNumericFields
     )),
    byScenario('IrmaV5CostLine', key, 'line_id', 11)
   ]);
   if (run.scenario_key !== key || costs.some(row => row.scenario_key !== key)) {
    throw new Error('Foundry run and cost lines disagree with the selected scenario');
   }
   const included = costs.filter(row => row.in_calculated_subtotal === true);
   if (run.calculated_cost_usd !== null && run.calculated_cost_usd !== undefined) {
    if (!Number.isFinite(run.calculated_cost_usd) || !included.length ||
      included.some(row => !Number.isFinite(row.amount_usd) || row.amount_usd < 0) ||
      Math.abs(run.calculated_cost_usd - included.reduce((sum,row) => sum + row.amount_usd,0)) > .011) {
     throw new Error('Foundry operating subtotal does not reconcile to included cost lines');
    }
   }
   return { run, costs };
  },
  getOrderExamples: sdk.IrmaV5OrderImpact ? async (scenarioKey) => {
   if(!scenarioKey)return null;
   const rows = await byScenario('IrmaV5OrderImpact', scenarioKey, 'order_id', 119);
   return sourceMatchedOrderExamples(scenarioKey, rows, 119);
  } : undefined
 });
}
