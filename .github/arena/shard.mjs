#!/usr/bin/env node
// Arena shards on GitHub-hosted runners (.github/workflows/arena.yml), for runs too long for one
// machine (T194's heavy probe). The queue, .github/arena/queue.json, names a task and its shards:
//   {"task":"T194","runs":[{"name":"heavy-1v1-s0","runner":"run.mjs","config":{...arena config...}}]}
// `plan` prints the matrix for the workflow; `run NAME` writes artifacts/<task>/<name>.json and runs
// node tools/arena/<runner> --config it --out artifacts/<task>/<name>, its log beside it; `digest
// NAME` prints one line for the job's annotation: games, wins per policy, a hash of the records, and
// each seed's valid games and wins, so a multi-seed shard still pools by seed.
// The queue lives outside tools/arena on purpose: arena manifests hash tools/arena, and a queue
// edit must not change a run's source hash.
import {readFileSync,writeFileSync,mkdirSync,openSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'../..');
const RUNNERS=['run.mjs','oracle-run.mjs'];
const NAME=/^[a-z0-9][a-z0-9.-]{0,79}$/;
function queue(){
 const q=JSON.parse(readFileSync(resolve(root,'.github/arena/queue.json'),'utf8'));
 if(!/^T\d+$/.test(q.task??''))throw Error('queue.task must look like T194');
 if(!Array.isArray(q.runs)||q.runs.length>256)throw Error('queue.runs must be a list of at most 256 shards');
 const seen=new Set();
 for(const r of q.runs){
  if(!NAME.test(r.name??'')||seen.has(r.name))throw Error(`bad or duplicate shard name ${r.name}`);
  if(!RUNNERS.includes(r.runner))throw Error(`shard ${r.name}: runner must be one of ${RUNNERS}`);
  if(!r.config||typeof r.config!=='object')throw Error(`shard ${r.name}: config missing`);
  seen.add(r.name);
 }
 return q;
}
const [command,name]=process.argv.slice(2);
const q=queue();
if(command==='plan'){
 console.log(`task=${q.task}`);console.log(`count=${q.runs.length}`);
 console.log(`matrix=${JSON.stringify(q.runs.map(r=>r.name))}`);
}else if(command==='run'||command==='digest'){
 const shard=q.runs.find(r=>r.name===name);if(!shard)throw Error(`no shard ${name} in the queue`);
 const dir=`artifacts/${q.task}`,out=`${dir}/${shard.name}`;
 if(command==='run'){
  mkdirSync(resolve(root,dir),{recursive:true});
  writeFileSync(resolve(root,`${out}.json`),JSON.stringify(shard.config)+'\n');
  const log=openSync(resolve(root,`${out}.log`),'w');
  const run=spawnSync(process.execPath,[`tools/arena/${shard.runner}`,'--config',`${out}.json`,'--out',out],{cwd:root,stdio:['ignore',log,log]});
  if(run.error)throw run.error;process.exitCode=run.status??1;
 }else{
  const rows=readFileSync(resolve(root,`${out}/outcomes.jsonl`),'utf8').trim().split('\n').filter(Boolean).map(l=>JSON.parse(l));
  const wins={};for(const r of rows)if(r.status==='finished'&&r.replayVerified===true&&r.winnerPolicy)wins[r.winnerPolicy]=(wins[r.winnerPolicy]??0)+1;
  const records=createHash('sha256').update(rows.map(r=>`${r.case.id} ${r.status} ${r.winnerPolicy} ${r.historyHash}`).sort().join('\n')).digest('hex');
  // Per seed: valid games (finished, replay verified) and wins per policy, for T184's clustered interval.
  const seeds={};
  for(const r of rows){
   if(r.status!=='finished'||r.replayVerified!==true)continue;
   const s=seeds[r.case.seed]??={n:0,w:{}};s.n++;if(r.winnerPolicy)s.w[r.winnerPolicy]=(s.w[r.winnerPolicy]??0)+1;
  }
  // T191: per cell (rule/regions/ties) games, cutoffs (with their case ids), penalties, median actions and rounds.
  const med=v=>{const t=[...v].sort((x,y)=>x-y),n=t.length;return n?(n%2?t[(n-1)/2]:(t[n/2-1]+t[n/2])/2):null;};
  const cells={};
  for(const r of rows){
   const x=cells[`${r.case.failedAttack??'off'}/${r.case.regions}/${r.case.ties}`]??={g:0,seats:0,pen:0,cut:[],a:[],r:[],w:{}};
   x.g++;x.seats+=r.case.policies.length;x.pen+=r.penalties??0;x.a.push(r.actions);x.r.push(r.roundAtStop??0);
   if(r.status==='finished'&&r.replayVerified===true&&r.winnerPolicy)x.w[r.winnerPolicy]=(x.w[r.winnerPolicy]??0)+1;
   if(r.status!=='finished')x.cut.push(`${r.case.seed}:${r.case.policies.join('+')}@${r.case.firstOffset}:${r.status}:r${r.roundAtStop}`);
  }
  // T196: the rule-off games' records alone, to compare with an earlier survey's.
  const offRecords=createHash('sha256').update(rows.filter(r=>!r.case.failedAttack).map(r=>`${r.case.id} ${r.status} ${r.winnerPolicy} ${r.historyHash}`).sort().join('\n')).digest('hex');
  const cellText=Object.entries(cells).sort().map(([k,x])=>`${k} g${x.g} seats${x.seats} pen${x.pen} cut${x.cut.length} wins${JSON.stringify(x.w)} medA${med(x.a)} medR${med(x.r)} cutIds[${x.cut.join(',')}]`).join(' | ');
  console.log(`${shard.name}: ${rows.length} games, ${rows.filter(r=>r.status==='finished').length} finished, wins ${JSON.stringify(wins)}, records ${records}, offRecords ${offRecords}, seeds ${JSON.stringify(seeds)} :: ${cellText}`);
 }
}else throw Error('Usage: node .github/arena/shard.mjs plan | run NAME | digest NAME');
