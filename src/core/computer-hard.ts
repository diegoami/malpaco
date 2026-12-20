import type {ComputerStrategicView} from './computer-view';
import type {Action} from './types';
import {decideComputerAction,decideTacticalAction} from './computer';
import {planAllocation} from './computer-allocation';
import {planMovement} from './computer-positioning';
import {planOffensive} from './computer-offensive';
import {planOffensiveLarge} from './computer-campaign-large';
import {planCards,raidTargetFor,type CardPlanReason} from './computer-cards-plan';
import {planTurn,LOOKAHEAD_PARAMETERS} from './computer-lookahead';
import {planSearchTurn,SEARCH_PARAMETERS} from './computer-search';
import type {SearchParameters} from './computer-search';
import type {LookaheadParameters} from './computer-lookahead';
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

/** The arena-only Hard candidates. hard-c1 (T185): leader check and threat response. hard-c2
 * (T186): card timing too. hard-c2x (T186): every attack planned too, where Standard's planner
 * stops on its work budget. hard-c3 (T187): hard-c2x with a bounded look at the whole turn in
 * place of the single-battle planner. hard-c4 (T195): hard-c3 with a model of the opponents'
 * replies scoring each plan's end board. */
export type HardLevel='hard-c1'|'hard-c2'|'hard-c2x'|'hard-c3'|'hard-c4';

/** Why the candidate chose its action, for tests and arena instrumentation. */
export interface HardDecision {
 readonly action:Action|null;
 /** pending: a pending discard, raid or capture is resolved (Standard's, or the leader's raid
  * target); threat-*: the two answers to the worst threat; leader; standard; cards-plan (hard-c2
 * and hard-c2x): the card timing of computer-cards-plan. */
 readonly reason:'pending'|'threat-reinforce'|'threat-attack'|'leader'|'standard'|'cards-plan';
 readonly threat:Threat|null;
 /** hard-c2x and hard-c3: which planner decided an attack-phase action — planOffensive, the
  * large planner after planOffensive's budget stop, the whole-turn lookahead, its reasoned stop,
  * or neither (the frozen script then plays, as for Standard). */
 readonly offensive?:'planned'|'large'|'script'|'lookahead'|'stop';
 /** With reason cards-plan: what the card plan did. */
 readonly cardPlan?:CardPlanReason;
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

/** Standard's composition (decideTacticalAction) with its offensive step open: allocation, else
 * the frozen script; the offensive planner's action when it has one; movement after a stop.
 * decideTacticalAction is this with `offensive = planOffensive(...).action`. */
function composition(view:ComputerStrategicView,offensive:(view:ComputerStrategicView)=>Action|null):Action|null {
 const script=planAllocation(view).action??decideComputerAction(view);
 const attack=offensive(view);if(attack)return attack;
 return script?.kind==='friendlyMove'||script?.kind==='endTurn'?planMovement(view).action??script:script;
}

/** hard-c3's offensive step: the whole-turn lookahead's first attack, or its reasoned stop;
 * with nothing to plan, the composition goes on as Standard's. */
function lookaheadOffensive(view:ComputerStrategicView,lookahead:LookaheadParameters,replies:SearchParameters|null=null):{readonly action:Action|null;readonly how:'lookahead'|'stop'|'script'} {
 const turn=replies?planSearchTurn(view,replies,lookahead):planTurn(view,lookahead);
 if(turn.reason==='phase')return {action:null,how:'script'};
 return {action:turn.action,how:turn.reason==='candidate'?'lookahead':'stop'};
}

/** The offensive step with coverage (hard-c2x, hard-c3): planOffensive's choice when it decides;
 * where it stops on its work budget, the large planner ranks the same campaigns (hard-c2x);
 * hard-c3 plans the whole turn instead. When nothing decides, the script plays. */
function coveredOffensive(view:ComputerStrategicView,level:'hard-c2x'|'hard-c3'|'hard-c4',lookahead:LookaheadParameters,search:SearchParameters):{readonly action:Action|null;readonly how:'planned'|'large'|'script'|'lookahead'|'stop'} {
 if(level==='hard-c3'||level==='hard-c4')return lookaheadOffensive(view,lookahead,level==='hard-c4'?search:null);
 const planned=planOffensive(view);
 if(planned.action||planned.reason!=='budget')return {action:planned.action,how:planned.action?'planned':'script'};
 const large=planOffensiveLarge(view);
 return large.action?{action:large.action,how:'large'}:{action:null,how:'script'};
}

/** A candidate's plan. Every level: threat response first (survival outranks aggression), then
 * the base action (Standard's composition; hard-c2x's with attack coverage, hard-c3's with the
 * whole-turn lookahead), then the leader
 * check may replace it. hard-c2 and hard-c2x plan their cards in the cards phase. With no
 * behaviour active the action is Standard's, exactly. `lookahead` is hard-c3's limits: T187's unless
 * a measuring probe passes others (T194's heavy probe, tools/arena/policies.ts). */
export function planHardAction(view:ComputerStrategicView,level:HardLevel='hard-c1',lookahead:LookaheadParameters=LOOKAHEAD_PARAMETERS,search:SearchParameters=SEARCH_PARAMETERS):HardDecision {
 // T186: card timing. A pending raid lands where the card plan says; otherwise the plan trades
 // the set worth most this turn or keeps the cards.
 if(level!=='hard-c1'&&view.phase==='cards'&&!view.pendingDiscard&&!view.pendingCapture){
  if(view.pendingRaid){
   const target=raidTargetFor(view);
   return {action:target?{kind:'raidTarget',province:target}:decideTacticalAction(view),reason:'cards-plan',threat:null};
  }
  const plan=planCards(view);
  return {action:plan.action,reason:'cards-plan',threat:null,cardPlan:plan.reason};
 }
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
 const covered=level==='hard-c2x'||level==='hard-c3'||level==='hard-c4'?coveredOffensive(view,level,lookahead,search):null;
 const base=covered?composition(view,()=>covered.action):decideTacticalAction(view);
 const leader=leaderAdjustment(view,base);
 const detail=covered?{offensive:covered.how}:{};
 return leader?{action:leader,reason:'leader',threat:worst,...detail}
  :{action:base,reason:pending?'pending':'standard',threat:worst,...detail};
}

/** A candidate's chooser. `hard-c1` by default: T185's candidate, unchanged. */
export function decideHardAction(view:ComputerStrategicView,level:HardLevel='hard-c1',lookahead:LookaheadParameters=LOOKAHEAD_PARAMETERS,search:SearchParameters=SEARCH_PARAMETERS):Action|null {
 return planHardAction(view,level,lookahead,search).action;
}
