import {CALIBRATION_COLUMNS, CALIBRATION_VERSION, calibrationCsv} from '../v5/calibrationContract.js';

const EXPECTED_COUNT = 159;
const EXPECTED_SHA256 = 'c02a94be2bfe3d9046fc3e1ed2841fbc089b7990b7280b4fbcd723c26609f494';

const sourceProperties = {
 record_id: 'metricId',
 classification: 'evidenceClass',
 metric: 'measure',
 scope: 'scope',
 period: 'period',
 unit: 'unit',
 lower: 'lower',
 upper: 'upper',
 upper_exclusive: 'upperExclusive',
 source_url: 'evidenceSourceUrl',
 basis: 'basis',
 use: 'calibrationUse',
 naics: 'naics',
 sample_n: 'denominatorN',
 version: 'calibrationVersion'
};

export async function readPublishedCalibration(client, objectType) {
 if (!objectType) throw new Error('The Foundry SDK has no published calibration reader.');
 const matches = client(objectType).where({calibrationVersion: {$eq: CALIBRATION_VERSION}});
 const rows = [];
 for await (const object of matches.asyncIter({$pageSize: 50, $select: Object.values(sourceProperties)})) {
  const row = Object.fromEntries(CALIBRATION_COLUMNS.map(key => [key, object[sourceProperties[key]] ?? null]));
  if (row.record_id !== object.$primaryKey || row.version !== CALIBRATION_VERSION) {
   throw new Error('Foundry returned calibration with a mismatched identity or version.');
  }
  rows.push(row);
  if (rows.length > EXPECTED_COUNT) throw new Error('Foundry returned too many calibration records.');
 }
 if (rows.length !== EXPECTED_COUNT) throw new Error('Foundry returned an incomplete calibration release.');

 rows.sort((left, right) => left.record_id.localeCompare(right.record_id));
 const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(calibrationCsv(rows)));
 const sha256 = Array.from(new Uint8Array(digest), value => value.toString(16).padStart(2, '0')).join('');
 if (sha256 !== EXPECTED_SHA256) throw new Error('Foundry calibration does not match the validated release checksum.');

 return {version: CALIBRATION_VERSION, rows, sha256};
}
