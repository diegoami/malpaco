import type {ComputerStrategicView} from './computer-view';
import type {Action} from './types';
import {decideTacticalAction} from './computer';
import {findLeader,LEADER_ADJUSTED,LEADER_COUNTRIES,LEADER_RATIO} from './computer-leader';
import {findThreats,THREAT_ATTACK_ODDS,THREAT_TOLERANCE} from './computer-threat';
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

/** The candidate's answer to the worst threat, or null when it cannot answer. Answer the worst
 * threat first: reinforce it, move toward it, or attack that stack when the odds favour it.
 * A pending discard, raid or capture must be resolved first: no other command is legal then. */
function threatResponse(view:ComputerStrategicView):Action|null {
 if(view.pendingDiscard||view.pendingRaid||view.pendingCapture)return null;
 const threats=findThreats(view);
 const worst=threats[0];
 if(!worst)return null;
 if(view.phase==='reinforce'&&view.reinforcementPool>0)return {kind:'reinforce',province:worst.country,amount:view.reinforcementPool};
 if(view.phase==='attack'&&!view.pendingRaid&&!view.pendingDiscard&&!view.pendingCapture&&view.attacksThisTurn<view.attackBudget){
  const byId=new Map(view.countries.map(c=>[c.id,c]));
  const answers=view.attackPairs
   .map((pair)=>({pair,risk:estimateCapturePath(view,pair.from,[worst.enemy])}))
   .filter(({pair,risk})=>pair.to===worst.enemy&&risk.kind==='bounded'&&risk.lower>=THREAT_ATTACK_ODDS)
   .sort((a,b)=>(b.risk.kind==='bounded'?b.risk.lower:0)-(a.risk.kind==='bounded'?a.risk.lower:0)
    ||(byId.get(b.pair.from)!.armies)-(byId.get(a.pair.from)!.armies)
    ||(a.pair.from<b.pair.from?-1:a.pair.from>b.pair.from?1:0));
  if(answers[0])return {...answers[0]!.pair};
 }
 // Move toward it: the end-of-turn transfer walks an adjacent owned stack into the threatened
 // country. Only in the redeploy phase, where the move is the turn's remaining business: an
 // attack-phase threat that no attack can answer is left to Standard's own plans rather than
 // pausing the candidate's offence for it (the first development run showed the passive shape
 // loses duels: hard-c1 stopped attacking whenever any stack stood near its border).
 const moves=view.movePairs
  .filter((pair)=>pair.to===worst.country)
  .sort((a,b)=>{
   const from=(pair:Extract<Action,{kind:'friendlyMove'}>)=>view.countries.find(c=>c.id===pair.from)?.armies??0;
   return from(b)-from(a)||(a.from<b.from?-1:a.from>b.from?1:0);
  });
 if(moves[0]&&view.phase==='redeploy')return {...moves[0]};
 return null;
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
   .sort((a,b)=>b.armies-a.armies||(a.id<b.id?-1:a.id>b.id?1:0));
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
   ||(a.pair.from<b.pair.from?-1:a.pair.from>b.pair.from?1:0)||(a.pair.to<b.pair.to?-1:a.pair.to>b.pair.to?1:0));
 if(!candidates[0])return null;
 // The weight: a favourable leader attack outranks Standard's attack on a non-leader and
 // Standard's end-of-turn/transfer choice; Standard already attacking the leader stands.
 return {...candidates[0]!.pair};
}

/** The `hard-c1` chooser: threat response, then Standard's composition, then the leader check. */
export function decideHardAction(view:ComputerStrategicView):Action|null {
 const threat=threatResponse(view);
 if(threat)return threat;
 const base=decideTacticalAction(view);
 return leaderAdjustment(view,base)??base;
}
