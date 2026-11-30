import {createRunRepository} from '../data/repository.js';
/**
 * OSDK v2 adapter — uses the official fetchOne/fetchPage interface. Not linked
 * to an unverified live Ontology. The actual generated SDK objects and API-name
 * mappings are supplied in bootstrap.ts.
 *
 * @param {object} config
 * @param {object} config.client OSDK createClient(...) return value
 * @param {object} config.objectTypes e.g. {run:ScenarioRun,assetStates:RunAssetState,...}
 * @param {(object:object)=>object} config.mapRun Exact native-property mapper
 * @param {(table:string,object:object)=>object} config.mapChild Mapper per child
 * @param {object} config.filterKeyAPIProperty Per child run FK API name (usually runId)
 */
export function createOsdkRepository({client,objectTypes,mapRun,mapChild,filterKeyAPIProperty}){
 if(typeof client!=='function')throw new Error('OSDK client required');
 if(!objectTypes?.run)throw new Error('ScenarioRun object type required');
 const names=['assetStates','serviceStates','orders','causalEdges','cyberRoutes','businessImpacts','costComponents','recoveryMachines','recoveryTasks','regulatoryReview','finishedGoods'];
 for(const key of names){if(!objectTypes[key])throw new Error(`Missing generated OSDK object type ${key}`);if(!filterKeyAPIProperty?.[key])throw new Error(`Exact run FK API property for ${key} required`);}
 if(typeof mapRun!=='function'||typeof mapChild!=='function')throw new Error('Exact OSDK property-name mappers required');
 return createRunRepository({
  async fetchRun(id){
   const raw=await client(objectTypes.run).fetchOne(id);
   return mapRun(raw);
  },
  async fetchChildren(key,id){
   let cursor=undefined;const rows=[];const seen=new Set();let pageCount=0;
   do{
    if(++pageCount>1000)throw new Error(`OSDK paging exhausted maximum page count for ${key}`);
    // Consult the generated OSDK docs to verify the run-FK is filterable.
    const prop=filterKeyAPIProperty[key];
    const page=await client(objectTypes[key]).fetchPage({
      $filter:{[prop]:{$eq:id}},$pageSize:500,$nextPageToken:cursor,
    });
    if(!Array.isArray(page?.data))throw new Error(`Invalid OSDK page for ${key}`);
    for(const o of page.data){
     const pk=o.$primaryKey;
     if(!pk)throw new Error(`OSDK object in ${key} lacks primary key`);
     if(seen.has(pk))continue;seen.add(pk);
     rows.push(mapChild(key,o));
     if(rows.length>50000)throw new Error(`Excessive ${key} records for one run; narrow query`);
    }
    cursor=page.nextPageToken||undefined;
   }while(cursor);
   return rows;
  }
 });
}
