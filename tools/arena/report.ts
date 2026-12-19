import {readFileSync} from 'node:fs';
import {poolRuns} from './pool';

/** T184 report entry: prints the pooled report (win rates, clustered 95% intervals by seed)
 * for the run directories named in the JSON argv, in order. */
const dirs=JSON.parse(process.argv[2]!) as readonly string[];
if(!Array.isArray(dirs)||!dirs.length||dirs.some(d=>typeof d!=='string'))throw Error('Usage (via tools/arena/report.mjs): ["artifacts/T188/shard-a","artifacts/T188/shard-b"]');
console.log(JSON.stringify(poolRuns(dir=>readFileSync(`${dir}/outcomes.jsonl`,'utf8'),dirs)));
