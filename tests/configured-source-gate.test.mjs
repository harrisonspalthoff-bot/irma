import test from 'node:test';
import assert from 'node:assert/strict';
import {configuredProductionReturn} from '../src/v5/configuredProductionReturn.js';

test('contradictory recovery categories never produce a configured downtime or cost',()=>{
 assert.equal(configuredProductionReturn({sourceHour:722,assetHour:722,endpoint:{available:true,productionBackHours:722,categoryMismatch:true}}),null);
 assert.equal(configuredProductionReturn({assetHour:722,endpoint:{available:true,productionBackHours:722,categoryMismatch:true}}),null);
});
test('valid same-run source milestones outrank machine or illustration and zero is valid',()=>{
 assert.equal(configuredProductionReturn({sourceHour:24,assetHour:36,endpoint:{available:true,productionBackHours:48,categoryMismatch:false}}),24);
 assert.equal(configuredProductionReturn({sourceHour:0,assetHour:24}),0);
 assert.equal(configuredProductionReturn({assetHour:12,endpoint:{available:true,productionBackHours:20}}),12);
 assert.equal(configuredProductionReturn({endpoint:{available:true,productionBackHours:8}}),8);
 assert.equal(configuredProductionReturn({endpoint:{available:false,productionBackHours:8}}),null);
});
