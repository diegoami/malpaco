import {appendFileSync,writeFileSync} from 'node:fs';
import {performance} from 'node:perf_hooks';
import type {Action,AttackOutcome,GameState} from '../../src/core/types';
import type {ComputerStrategicView} from '../../src/core/computer-view';
import {computerView} from '../../src/core/computer-view';
import {apply} from '../../src/core/rules';
import {planMovement} from '../../src/core/computer-positioning';
import {createArenaStart,runArenaCase,scheduleArena,summarizeArena} from './model';
import type {ArenaCase,ArenaConfig,ArenaProof,ArenaRow} from './model';
import {decideArenaPolicy,POLICY_DESCRIPTORS} from './policies';

/** T194: ceiling probes. Measuring instruments, never candidates: the dice-foresight probe reads
 * the game stream (the full state, its RNG snapshot included), so it lives here, under
 * tools/arena, and no src/core file reads a stream. It plays through the arena's own case runner
 * (runArenaCase), so its records have the arena's shape, case ids and replay verification.
 *
 * Dice foresight ([designed], #519): the named policy decides as it always does; when its action is
 * an attack, the oracle resolves that one exchange on a copy of the true state. The attack is made
 * only when the exchange goes the attacker's way: the defender loses more armies than the attacker
 * (a capture included). Otherwise it is withheld and the policy's attacks end for the turn: the
 * oracle plays Standard's stop, the movement planner's transfer or else the end of the turn (the
 * composition's own branch after a stop, computer-hard.ts `composition`). Withholding consumes no
 * dice, so the unspent exchange passes to whoever attacks next. Searched computer.md and #519: the
 * probe's rule for an even exchange and its fallback after a withheld attack are unspecified. */
export interface ForesightStats {attacks:number;withheld:number}

export const newForesightStats=():ForesightStats=>({attacks:0,withheld:0});

/** True when an exchange goes the attacker's way: the defender loses more than the attacker. */
export const attackerWins=(outcome:AttackOutcome)=>outcome.defenderLosses>outcome.attackerLosses;

/** One foresight decision on the true state: `base` is the policy's own chooser on the view. */
export function foresightDecision(state:GameState,view:ComputerStrategicView,base:(view:ComputerStrategicView)=>Action|null,stats:ForesightStats):Action|null {
 const action=base(view);
 if(action?.kind!=='attack')return action;
 stats.attacks++;
 const trial=apply(state,action);
 if(!trial.ok)return action; // The runner reports the illegal attempt as the arena would.
 if(attackerWins(trial.outcome as AttackOutcome))return action;
 stats.withheld++;
 return planMovement(view).action??{kind:'endTurn'};
}

/** Run one arena case with dice foresight for every seat whose policy is `foresight`. The oracle
 * mirrors the runner's state by applying each returned action to its own copy, and refuses to go
 * on if its copy and the runner's view ever differ. */
export function runForesightCase(c:ArenaCase,foresight:string,stats:ForesightStats=newForesightStats()):ArenaProof {
 if(!Object.hasOwn(POLICY_DESCRIPTORS,foresight))throw Error(`Unknown foresight policy ${foresight}`);
 let current:GameState|null=null;
 return runArenaCase(c,{
  create:cc=>{const start=createArenaStart(cc);current=start.ok?start.state:null;return start;},
  decide:(id,view)=>{
   const state=current;
   if(!state||JSON.stringify(computerView(state))!==JSON.stringify(view))throw Error('Foresight state out of step with the arena runner');
   const action=id===foresight?foresightDecision(state,view,v=>decideArenaPolicy(id,v),stats):decideArenaPolicy(id,view);
   if(action){const next=apply(state,action);if(next.ok)current=next.state;}
   return action;
  },
 });
}

export type ForesightConfig=ArenaConfig&{readonly foresight:string;readonly repeat?:boolean};

/** The oracle runner's measurement, tools/arena/measure.ts's flow with foresight: the same files
 * in the same run directory, plus `foresight.jsonl` (attacks considered and withheld per case). */
export function measureForesight(input:{config:ForesightConfig;out:string}):void {
 const {repeat:repeatPass=true,foresight,...config}=input.config;
 if(typeof repeatPass!=='boolean')throw Error('Invalid arena configuration: repeat must be a boolean');
 if(typeof foresight!=='string'||!config.policies.includes(foresight))throw Error('Invalid oracle configuration: foresight must name a seated policy');
 const schedule=scheduleArena(config),out=input.out;
 writeFileSync(`${out}/schedule.json`,JSON.stringify(schedule,null,2)+'\n');
 writeFileSync(`${out}/policies.json`,JSON.stringify(POLICY_DESCRIPTORS,null,2)+'\n');
 for(const file of ['proofs.jsonl','outcomes.jsonl','repeat.jsonl','costs.jsonl','foresight.jsonl'])writeFileSync(`${out}/${file}`,'');
 const first:ArenaRow[]=[];const totals=newForesightStats();
 for(const repeat of repeatPass?[false,true]:[false]){
  const rows:ArenaRow[]=[];
  for(const c of repeat?[...schedule].reverse():schedule){
   const started=performance.now(),stats=newForesightStats();
   const proof=runForesightCase(c,foresight,stats);
   rows.push(proof.row);
   appendFileSync(`${out}/costs.jsonl`,JSON.stringify({id:c.id,repeat,totalMs:performance.now()-started})+'\n');
   if(!repeat){
    first.push(proof.row);totals.attacks+=stats.attacks;totals.withheld+=stats.withheld;
    appendFileSync(`${out}/proofs.jsonl`,JSON.stringify(proof)+'\n');
    appendFileSync(`${out}/foresight.jsonl`,JSON.stringify({id:c.id,foresight,...stats})+'\n');
   }
   appendFileSync(`${out}/${repeat?'repeat':'outcomes'}.jsonl`,JSON.stringify(proof.row)+'\n');
   console.log(JSON.stringify({repeat,id:c.id,status:proof.row.status,actions:proof.row.actions,replay:proof.row.replayVerified,...stats}));
  }
  if(repeat){
   const sorted=(rs:ArenaRow[])=>[...rs].sort((a,b)=>a.case.id<b.case.id?-1:a.case.id>b.case.id?1:0);
   if(JSON.stringify(sorted(rows))!==JSON.stringify(sorted(first)))throw Error('Reverse-order deterministic records differ');
  }
 }
 const summary=summarizeArena(first);
 writeFileSync(`${out}/summary.json`,JSON.stringify({...summary,probe:'dice-foresight',foresight,foresightTotals:totals,reverseOrderRepeatMatches:repeatPass?true:null,
  independentDeals:new Set(schedule.map(c=>JSON.stringify([c.seed,c.regions,c.policies.length]))).size},null,2)+'\n');
 console.log(JSON.stringify({...summary,foresightTotals:totals}));
 if(summary.error||summary.refused||summary.replayFailures)process.exitCode=1;
}
