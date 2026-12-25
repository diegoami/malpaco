import type {ArenaRow} from './model';

/** T184: pool sharded arena run directories (seed shards) into win rates with a clustered 95%
 * interval by seed (computer.md "Matchups": rotations, first-seat offsets and the reverse-order
 * repeat on one seed are correlated observations, so the seed is the independent unit).
 * [designed] The interval is the two-sided 95% t interval over per-seed win fractions
 * (unbiased variance, k−1 degrees of freedom; tabulated critical values for df 1–30, the normal
 * 1.959964 beyond; clamped to [0,1]). A single seed has no spread estimate, so its interval
 * collapses to the rate. Valid games are finished with verified replay; anything else stays out
 * of every denominator. `rate` weights seeds equally (mean of per-seed fractions); the pooled
 * wins/games ratio sits beside it in `byPolicy` — they differ only when shards are unbalanced.
 */

export interface PolicyRecord {readonly opportunities:number;readonly wins:number;readonly rate:number}
export interface ClusteredRate {readonly games:number;readonly seeds:number;readonly rate:number;readonly ci95:readonly [number,number]}
export interface PoolReport {readonly runs:readonly string[];readonly games:number;readonly valid:number;readonly byPolicy:Readonly<Record<string,PolicyRecord>>;readonly clustered:Readonly<Record<string,ClusteredRate>>}

/** Two-sided 95% Student-t critical values, df 1..30. */
const T_CRITICAL_95:readonly number[]=[12.706205,4.302653,3.182446,2.776445,2.570582,2.446912,2.364624,2.306004,2.262157,2.228139,2.200985,2.178813,2.160369,2.144787,2.131450,2.119905,2.109816,2.100922,2.093024,2.085963,2.079614,2.073873,2.068658,2.063899,2.059539,2.055529,2.051831,2.048407,2.045230,2.042272];
const NORMAL_CRITICAL_95=1.959964;

/** Parse one run directory's outcomes.jsonl text into rows, refusing anything without a case. */
export function parseOutcomeRows(text:string):ArenaRow[] {
 const rows:ArenaRow[]=[];
 for(const line of text.split('\n')){
  const trimmed=line.trim();if(!trimmed)continue;
  const row=JSON.parse(trimmed) as ArenaRow;
  if(!row||typeof row!=='object'||typeof row.case?.id!=='string'||typeof row.case.seed!=='number')throw Error('Malformed outcomes row: missing case id/seed');
  rows.push(row);
 }
 return rows;
}

const validGame=(row:ArenaRow)=>row.status==='finished'&&row.replayVerified===true;
const seated=(row:ArenaRow,policy:string)=>row.case.policies.includes(policy);

/** Pool run directories (seed shards) into per-policy records and clustered intervals.
 * `read` returns one directory's outcomes.jsonl text; duplicate case ids across shards throw,
 * so a seed can never be counted twice. */
export function poolRuns(read:(dir:string)=>string,dirs:readonly string[]):PoolReport {
 const rows:ArenaRow[]=[];const seen=new Set<string>();
 for(const dir of dirs)for(const row of parseOutcomeRows(read(dir))){
  if(seen.has(row.case.id))throw Error(`Duplicate arena case ${row.case.id} across run directories: a seed must not be counted twice`);
  seen.add(row.case.id);rows.push(row);
 }
 const byPolicy:Record<string,PolicyRecord>={},clustered:Record<string,ClusteredRate>={};
 for(const policy of new Set(rows.flatMap(row=>row.case.policies))){
  let opportunities=0,wins=0;
  for(const row of rows){
   if(!validGame(row)||!seated(row,policy))continue;
   opportunities++;if(row.winnerPolicy===policy)wins++;
  }
  byPolicy[policy]={opportunities,wins,rate:opportunities?wins/opportunities:0};
  clustered[policy]=clusteredWinRate(rows,policy);
 }
 return {runs:[...dirs],games:rows.length,valid:rows.filter(validGame).length,byPolicy,clustered};
}

/** The clustered 95% win rate of one policy over valid games where it had a seat. */
export function clusteredWinRate(rows:readonly ArenaRow[],policy:string):ClusteredRate {
 const bySeed=new Map<number,{games:number;wins:number}>();
 for(const row of rows){
  if(!validGame(row)||!seated(row,policy))continue;
  const seed=bySeed.get(row.case.seed)??{games:0,wins:0};
  seed.games++;if(row.winnerPolicy===policy)seed.wins++;
  bySeed.set(row.case.seed,seed);
 }
 if(!bySeed.size)throw Error(`no valid games for policy ${policy}`);
 const fracs=[...bySeed.values()].map(seed=>seed.wins/seed.games);
 const k=fracs.length,rate=fracs.reduce((sum,frac)=>sum+frac,0)/k,games=[...bySeed.values()].reduce((sum,seed)=>sum+seed.games,0);
 let ci95:readonly [number,number];
 if(k===1)ci95=[rate,rate];
 else{
  const variance=fracs.reduce((sum,frac)=>sum+(frac-rate)**2,0)/(k-1);
  const half=(k-1<=T_CRITICAL_95.length?T_CRITICAL_95[k-2]!:NORMAL_CRITICAL_95)*Math.sqrt(variance)/Math.sqrt(k);
  ci95=[Math.max(0,rate-half),Math.min(1,rate+half)];
 }
 return {games,seeds:k,rate,ci95};
}
