import assert from 'node:assert/strict';
import test from 'node:test';
import {readPublishedCalibration} from '../src/foundry/readCalibration.js';
import {calibrationRows, CALIBRATION_VERSION} from '../src/v5/calibrationExport.js';

const nativeRows = calibrationRows().map(row => ({
 $primaryKey: row.record_id,
 metricId: row.record_id,
 evidenceClass: row.classification,
 measure: row.metric,
 scope: row.scope,
 period: row.period,
 unit: row.unit,
 lower: row.lower ?? undefined,
 upper: row.upper ?? undefined,
 upperExclusive: row.upper_exclusive,
 evidenceSourceUrl: row.source_url,
 basis: row.basis,
 calibrationUse: row.use,
 naics: row.naics ?? undefined,
 denominatorN: row.sample_n ?? undefined,
 calibrationVersion: row.version,
}));

function clientFor(rows) {
 return objectType => {
  assert.equal(objectType, 'published-metric');
  return {where(filter) {
   assert.deepEqual(filter, {calibrationVersion: {$eq: CALIBRATION_VERSION}});
   return {async *asyncIter(options) {
    assert.equal(options.$pageSize, 50);
    assert.equal(options.$select.length, 15);
    yield* rows;
   }};
  }};
 };
}

test('Foundry calibration preserves order-independent identity, ranges, and nulls', async () => {
 const result = await readPublishedCalibration(clientFor(nativeRows.toReversed()), 'published-metric');
 assert.deepEqual(result.rows, calibrationRows());
 assert.equal(result.version, CALIBRATION_VERSION);
});

test('Foundry calibration fails closed for denied access, missing or changed records, and mismatched keys', async () => {
 const read = rows => readPublishedCalibration(clientFor(rows), 'published-metric');
 await assert.rejects(read(nativeRows.slice(1)), /incomplete/i);
 await assert.rejects(read([{...nativeRows[0], basis: 'wrong source'}, ...nativeRows.slice(1)]), /checksum/i);
 await assert.rejects(read([{...nativeRows[0], $primaryKey: 'wrong-id'}, ...nativeRows.slice(1)]), /identity/i);
 await assert.rejects(readPublishedCalibration(() => {throw new Error('forbidden');}, 'published-metric'), /forbidden/i);
 await assert.rejects(readPublishedCalibration(clientFor(nativeRows), undefined), /no published calibration reader/i);
});
