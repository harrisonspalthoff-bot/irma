import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';

const root=resolve(fileURLToPath(new URL('..',import.meta.url)));
test('private Foundry package command parses without executing or requiring credentials',()=>{
 const result=spawnSync(process.execPath,['--check','tools/package-foundry-site.mjs'],{cwd:root,encoding:'utf8'});
 assert.equal(result.status,0,result.stderr);
 const pkg=JSON.parse(readFileSync(resolve(root,'package.json'),'utf8'));
 assert.equal(pkg.scripts['package:foundry'],'node tools/package-foundry-site.mjs');
 const ignore=readFileSync(resolve(root,'.gitignore'),'utf8');
 assert.match(ignore,/^artifacts\/$/m);
 const source=readFileSync(resolve(root,'tools/package-foundry-site.mjs'),'utf8');
 assert.match(source,/VITE_IRMA_SOURCE:'foundry'/);
 assert.match(source,/node_modules\/@irma-v5\/sdk\/package\.json/);
 assert.match(source,/archiveSha256/);
 // 0.15.0 shipped with the ontology API name and failed at sign-in with "Invalid ontology RID".
 assert.match(source,/ri\\.ontology\\.main\\.ontology/);
 assert.match(source,/\$ontologyRid/);
 assert.doesNotMatch(source,/client_secret|PRIVATE_API_KEY\s*=/i);
});
