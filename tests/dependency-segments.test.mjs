import test from 'node:test';
import assert from 'node:assert/strict';
import floor from '../src/v5/reference_floor.json' with {type:'json'};
import {referenceDependencySegments} from '../src/scene/dependencySegments.js';

test('dependency overlays use exact known asset endpoints only, never abstract production gates',()=>{
 const links=referenceDependencySegments(floor.assets,floor.dependencies);
 const ids=new Set(floor.assets.map(x=>x.id));
 assert.ok(links.length>0);
 assert.ok(links.length<floor.dependencies.length);
 for(const edge of links){
  assert.ok(ids.has(edge.from));
  assert.ok(ids.has(edge.to));
  assert.equal(edge.points.length,2);
  assert.equal(edge.points[0].length,3);
  assert.equal(edge.points[1].length,3);
  assert.ok(edge.basis.includes('TEMPLATE_ASSUMPTION'));
 }
 assert.ok(!links.some(l=>l.to==='NEW_JOB_RELEASE'||l.from==='NEW_JOB_RELEASE'));
});

test('unknown and malformed dependencies cannot fabricate a visible link',()=>{
 const assets=[{id:'A',x:21,y:9.1},{id:'B',x:24,y:12}];
 const edges=[
  {consumer:'B',provider:'A',edge_kind:'SERVICE_DEPENDENCY',relation:'REQUIRES'},
  {consumer:'B',provider:'A',edge_kind:'SERVICE_DEPENDENCY',relation:'REQUIRES'},
  {consumer:'MISSING',provider:'A',edge_kind:'SERVICE_DEPENDENCY',relation:'REQUIRES'},
  {consumer:'A',provider:'A',edge_kind:'SERVICE_DEPENDENCY',relation:'REQUIRES'},
  {consumer:'B',provider:'A',relation:'NO_KIND'}
 ];
 const links=referenceDependencySegments(assets,edges);
 assert.equal(links.length,1);
 assert.deepEqual(links[0].points,[[0,.85,0],[3,.85,2.9000000000000004]]);
 assert.deepEqual(referenceDependencySegments(assets,null),[]);
});
