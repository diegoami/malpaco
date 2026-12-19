import type {ComputerStrategicView} from './computer-view';
import type {Action} from './types';
import {decideTacticalAction} from './computer';
import {findLeader,LEADER_ADJUSTED,LEADER_COUNTRIES,LEADER_RATIO} from './computer-leader';
import {findThreats,THREAT_ATTACK_ODDS,THREAT_TOLERANCE,type Threat} from './computer-threat';
import {estimateCapturePath} from './computer-risk';

/**
 * T185 arena-only Hard candidate `hard-c1` (owner decisions #499, decision 3; #341 slices 1–3):
 * Standard's composition plus two behaviours — the leader check and the threat response.
 * Nothing in the product changes; the arena registers it as 'hard-c1' (tools/arena/policies.ts)
 * and adoption is T188's decision, gated on the strength cohort.
 *
 * Composition: the threat response answers first (survival outranks aggression), then Standard's
 * full decision runs, then the leader check may replace Standard's attack or raid choice.
 * With neither behaviour active the action is Standard's, exactly (dw: the candidate returns
 * Standard's action on neutral positions).
 *
 * The threat response has two answers, reinforcing and attacking. It never moves armies: the
 * turn's one transfer is a friendly move in the attack phase, where committing it ends the turn,
 * and Standard's movement planner (computer-positioning) already makes that transfer into a
 * threatened country when it helps by its measure — two-hop exposure and enemy income included.
 * A transfer of the candidate's own, bounded to the turns Standard would otherwise end, fired
 * three times in 17 325 arena decisions (T185 review R1), so it was removed rather than kept idle.
 */

/** [designed] A leader-targeting attack may replace Standard's choice when its capture lower
 * bound (of CAPTURE_RISK_SCALE) reaches this floor. Searched: the design gives battles and
 * raids against a leader a weight without stating odds; the floor keeps the candidate from
 * trading into losing battles for the flag. Dev seeds 0–7 may tune it (T185 hazards). */
export const LEADER_ATTACK_ODDS=600_000;

/** The candidate's tunables, listed in the arena's policy descriptor like the planners'. */
export const HARD_PARAMETERS=Object.freeze({
 leaderCountries:LEADER_COUNTRIES,leaderAdjusted:LEADER_ADJUSTED,leaderRatio:LEADER_RATIO,
 leaderAttackOdds:LEADER_ATTACK_ODDS,threatTolerance:THREAT_TOLERANCE,threatAttackOdds:THREAT_ATTACK_ODDS,
});

/** Why the candidate chose its action, for tests and arena instrumentation. */
export interface HardDecision {
 readonly action:Action|null;
 /** pending: a pending discard, raid or capture is resolved (Standard's, or the leader's raid
  * target); threat-*: the two answers to the worst threat; leader; standard. */
 readonly reason:'pending'|'threat-reinforce'|'threat-attack'|'leader'|'standard';
 readonly threat:Threat|null;
}
const cmp=(a:string,b:string)=>a<b?-1:a>b?1:0;

/** The worst threat answered by attacking its stack: the owned stack whose capture lower bound
 * against it reaches the odds floor, highest bound first, then the larger stack, then id. Only in
 * the attack phase with attacks left; the caller has already ruled out pending choices. */
function attackAnswer(view:ComputerStrategicView,worst:Threat):Action|null {
 if(view.phase!=='attack'||view.attacksThisTurn>=view.attackBudget)return null;
 const byId=new Map(view.countries.map(c=>[c.id,c]));
 const answers=view.attackPairs
  .map((pair)=>({pair,risk:estimateCapturePath(view,pair.from,[worst.enemy])}))
  .filter(({pair,risk})=>pair.to===worst.enemy&&risk.kind==='bounded'&&risk.lower>=THREAT_ATTACK_ODDS)
  .sort((a,b)=>(b.risk.kind==='bounded'?b.risk.lower:0)-(a.risk.kind==='bounded'?a.risk.lower:0)
   ||(byId.get(b.pair.from)!.armies)-(byId.get(a.pair.from)!.armies)
   ||cmp(a.pair.from,b.pair.from));
 return answers[0]?{...answers[0]!.pair}:null;
}

/** The leader adjustment, or null when Standard's choice stands. Battles and raids against the
 * leader gain a weight: a favourable leader attack may replace Standard's attack, and a raid
 * targets the leader's largest adjacent country. The formula is the same for a human leader. */
function leaderAdjustment(view:ComputerStrategicView,base:Action|null):Action|null {
 const leader=findLeader(view);
 if(!leader||leader.id===view.playerId)return null;
 if(view.pendingRaid){
  const byId=new Map(view.countries.map(c=>[c.id,c]));
  const targets=view.countries.filter(c=>c.owner===leader.id&&c.neighbours.some(n=>byId.get(n)?.owner===view.playerId))
   .sort((a,b)=>b.armies-a.armies||cmp(a.id,b.id));
  return targets[0]?{kind:'raidTarget',province:targets[0]!.id}:null;
 }
 if(view.phase!=='attack'||view.pendingDiscard||view.pendingCapture||view.attacksThisTurn>=view.attackBudget)return null;
 if(base&&base.kind==='attack'&&view.countries.find(c=>c.id===base.to)?.owner===leader.id)return null;
 const byId=new Map(view.countries.map(c=>[c.id,c]));
 const candidates=view.attackPairs
  .map((pair)=>({pair,risk:estimateCapturePath(view,pair.from,[pair.to])}))
  .filter(({pair,risk})=>byId.get(pair.to)?.owner===leader.id&&risk.kind==='bounded'&&risk.lower>=LEADER_ATTACK_ODDS)
  .sort((a,b)=>(b.risk.kind==='bounded'?b.risk.lower:0)-(a.risk.kind==='bounded'?a.risk.lower:0)
   ||(byId.get(b.pair.to)!.armies)-(byId.get(a.pair.to)!.armies)
   ||cmp(a.pair.from,b.pair.from)||cmp(a.pair.to,b.pair.to));
 if(!candidates[0])return null;
 // The weight: a favourable leader attack outranks Standard's attack on a non-leader and
 // Standard's end-of-turn/transfer choice; Standard already attacking the leader stands.
 return {...candidates[0]!.pair};
}

/** The `hard-c1` plan: threat response, then Standard's composition, then the leader check. */
export function planHardAction(view:ComputerStrategicView):HardDecision {
 // A pending discard, raid or capture must be resolved first: no other command is legal then.
 const pending=view.pendingDiscard||view.pendingRaid||view.pendingCapture;
 const worst=pending?null:findThreats(view)[0]??null;
 if(worst){
  if(view.phase==='reinforce'&&view.reinforcementPool>0){
   return {action:{kind:'reinforce',province:worst.country,amount:view.reinforcementPool},reason:'threat-reinforce',threat:worst};
  }
  const attack=attackAnswer(view,worst);
  if(attack)return {action:attack,reason:'threat-attack',threat:worst};
 }
 const base=decideTacticalAction(view);
 const leader=leaderAdjustment(view,base);
 return leader?{action:leader,reason:'leader',threat:worst}
  :{action:base,reason:pending?'pending':'standard',threat:worst};
}

/** The `hard-c1` chooser: threat response, then Standard's composition, then the leader check. */
export function decideHardAction(view:ComputerStrategicView):Action|null {
 return planHardAction(view).action;
}
