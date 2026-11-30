/**
 * Exact asset-to-asset relationships only. Production gate nodes do not exist
 * in the 3D scene and must not be invented as a nearby machine.
 * A line is an illustrative operational dependency, NEVER a cyber propagation path.
 */
export function referenceDependencySegments(assets,dependencies){
 if(!Array.isArray(assets)||!Array.isArray(dependencies))return [];
 const indexed=new Map(assets.filter(x=>typeof x.id==='string'&&Number.isFinite(x.x)&&Number.isFinite(x.y)).map(a=>[a.id,a]));
 const keys=new Set(),result=[];
 for(const edge of dependencies){
  const from=indexed.get(edge.provider),to=indexed.get(edge.consumer);
  if(!from||!to||from.id===to.id||!edge.edge_kind||!edge.relation)continue;
  const key=from.id+'>'+to.id;
  if(keys.has(key))continue;
  keys.add(key);
  result.push({
   key,from:from.id,to:to.id,relation:edge.relation,basis:edge.basis??'Unspecified',
   sourceType:edge.edge_kind,
   points:[[from.x-21,.85,from.y-9.1],[to.x-21,.85,to.y-9.1]]
  });
 }
 return result;
}
