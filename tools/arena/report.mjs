#!/usr/bin/env node
// T184: pool sharded arena run directories into win rates with clustered 95% intervals by seed.
// Usage: node tools/arena/report.mjs artifacts/T188/shard-a artifacts/T188/shard-b ...
// Prints one JSON PoolReport to stdout; reads each directory's outcomes.jsonl, never overwrites.
import {build} from 'vite';
import {mkdtemp,rm,writeFile} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {resolve,join,dirname} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'../..');
const dirs=process.argv.slice(2);
if(!dirs.length)throw Error('Usage: node tools/arena/report.mjs artifacts/RUN-DIRECTORY [more-directories...]');
for(const dir of dirs)if(!resolve(root,dir).startsWith(resolve(root,'artifacts')+'/'))throw Error('Run directories must be under artifacts/');
const scratch=await mkdtemp(resolve(root,'artifacts','report-bundle-'));
try{
 const result=await build({root,configFile:false,logLevel:'warn',build:{write:false,minify:false,
  lib:{entry:join(root,'tools/arena/report.ts'),formats:['es']},rollupOptions:{external:[/^node:/]}}});
 const outputs=(Array.isArray(result)?result:[result]).flatMap(r=>r.output);
 if(outputs.length!==1||outputs[0].type!=='chunk')throw Error('Expected one self-contained report bundle');
 const bundle=join(scratch,'report.mjs');await writeFile(bundle,outputs[0].code);
 const run=spawnSync(process.execPath,[bundle,JSON.stringify(dirs)],{stdio:'inherit'});
 if(run.error)throw run.error;process.exitCode=run.status??1;
}finally{await rm(scratch,{recursive:true,force:true});}
