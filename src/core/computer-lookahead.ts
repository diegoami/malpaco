import type {Action} from './types';
import type {ComputerCountry,ComputerStrategicView} from './computer-view';
import {createArmyEvaluator} from './computer-army-evaluation';
import {planMovement} from './computer-positioning';
import {reserveTransfer} from './computer-movement';
import {campaignMinimum,estimateAttackCampaign,CAMPAIGN_MAX_CELLS,CAMPAIGN_SCALE} from './computer-campaign';
import {OFFENSIVE_PARAMETERS} from './computer-offensive';

/** [designed] T187: a bounded look at the whole turn (computer.md "Difficulty levels": Hard
 * foresees "the whole turn: a chain of battles ... and the board it leaves"). A plan is up to
 * `maxAttacks` attacks in order, each made only if the one before captured, then the script's
 * end-of-turn transfer. Its value is the exact expected value over the decisive exchanges (each
 * battle's campaign bounds), summed over the plan's leaves with outward-rounded integers; the
 * board each leaf leaves is scored by the shared exposure evaluator. The shortlists at depths 1,
 * 2 and 3 are the first `shortlist` attacks of planOffensive's ordering. `maxPositions` board
 * evaluations and `modelCellBudget` evaluator cells are the work budget of one decision; a leaf
 * that cannot be valued counts as the stop value. A battle spends its casualties from the turn's
 * exchanges before the next one (a captured branch: the target's armies and its expected own
 * losses, rounded up), and a board that holds the domination target is terminal. The next seats'
 * replies are not searched.
 * Searched: with shortlists 4, 2 and 1 a full tree values at most 29 boards (28 leaves and the
 * stop board), so 32 is a ceiling the tree cannot outgrow and the cell budget is the limit that
 * binds on large boards; one attack decision costs a few times Standard's, and the arena
 * reports the time. Utility constants are planOffensive's. Dev seeds 0-7 may tune the limits. */
export const LOOKAHEAD_PARAMETERS=Object.freeze({
 maxAttacks:3,shortlist:Object.freeze([4,2,1] as const),maxPositions:32,modelCellBudget:2_097_152,campaignReserve:CAMPAIGN_MAX_CELLS,
 maxCountries:OFFENSIVE_PARAMETERS.maxCountries,riskTolerance:OFFENSIVE_PARAMETERS.riskTolerance,incomeHorizon:OFFENSIVE_PARAMETERS.incomeHorizon,
 maxEnemySources:OFFENSIVE_PARAMETERS.maxEnemySources,landValue:OFFENSIVE_PARAMETERS.landValue,
 ownCasualtyValue:OFFENSIVE_PARAMETERS.ownCasualtyValue,enemyCasualtyValue:OFFENSIVE_PARAMETERS.enemyCasualtyValue,
 firstCardValue:OFFENSIVE_PARAMETERS.firstCardValue,eliminationValue:OFFENSIVE_PARAMETERS.eliminationValue,
});

/** The lookahead's limits and utility constants. T194's heavy probe passes larger shortlists and
 * budgets (tools/arena/policies.ts); every product and candidate decision uses LOOKAHEAD_PARAMETERS. */
export type LookaheadParameters={readonly [K in Exclude<keyof typeof LOOKAHEAD_PARAMETERS,'shortlist'>]:number}&{readonly shortlist:readonly number[]};

/** T195: an optional cost charged to every board the lookahead values, after the exposure
 * evaluator: `cost` in the value's scale (CAMPAIGN_SCALE per unit) and the evaluator `cells` it
 * spent, or null when it cannot be valued (the leaf then counts as the stop value). It is told
 * the evaluator cells left in the decision's budget and must stay within them. It is not asked
 * about a board that holds the domination target: that board is a won game, terminal, and no
 * seat replies to it (T195 review R1). Off by default: without it planTurn is T187's, decision for decision. */
export type BoardCost=(board:ComputerStrategicView,cellsLeft:number)=>{readonly cost:number;readonly cells:number}|null;

export interface TurnLookahead {
 readonly action:Action|null;
 /** candidate: the best plan starts with an attack worth more than stopping; stop: no plan is
  * worth more than stopping, so the turn's stop action stands; phase: nothing to plan. */
 readonly reason:'candidate'|'stop'|'phase';
 /** The chosen plan's attacks in order; empty for a stop. */
 readonly attacks:readonly Extract<Action,{kind:'attack'}>[];
 /** The chosen plan's expected gain over stopping: an interval over the battles' capture and
  * casualty bounds. Each battle's branches are judged at their expected losses, so this is an
  * estimate where a per-terminal figure would be a bound. */
 readonly utility:{readonly lower:number;readonly upper:number;readonly scale:number}|null;
 /** Chance that the chosen plan's leaves already hold the domination target (or the board). */
 readonly winningChance:{readonly lower:number;readonly upper:number;readonly scale:number}|null;
 /** Board evaluations and evaluator cells spent by this module; they never exceed the budget. */
 readonly positions:number;readonly modelCells:number;readonly campaigns:number;
 /** Every first attack of the shortlist with the best plan that starts with it: its bounds, its
  * chance of reaching the domination target, and the plan. The chosen plan is among them. */
 readonly ranked:readonly {readonly attack:Extract<Action,{kind:'attack'}>;readonly lower:number;readonly upper:number;
  readonly winning:number;readonly plan:readonly Extract<Action,{kind:'attack'}>[]}[];
 /** Standard's movement planner's own evaluations for the stop action (its budget, not this module's). */
 readonly movementCandidates:number;
}
type Attack=Extract<Action,{kind:'attack'}>;
type Interval={readonly lo:number;readonly hi:number};
type Countries=readonly ComputerCountry[];
type Node={readonly utility:Interval;readonly winning:Interval;readonly attacks:readonly Attack[]};
const cmp=(a:string,b:string)=>a<b?-1:a>b?1:0;
const ZERO:Interval={lo:0,hi:0};

/** The turn's best plan, or a reasoned stop. Pure: it reads the public view only, models the dice
 * by the campaign model's probabilities and never touches a game stream, so the same view gives
 * the same decision. */
export function planTurn(view:ComputerStrategicView,parameters:LookaheadParameters=LOOKAHEAD_PARAMETERS,boardCost?:BoardCost):TurnLookahead {
 const p=parameters,S=CAMPAIGN_SCALE,me=view.playerId;
 let positions=0,modelCells=0,campaigns=0;
 const ranked:{attack:Attack;lower:number;upper:number;winning:number;plan:readonly Attack[]}[]=[];
 const result=(reason:TurnLookahead['reason'],action:Action|null=null,attacks:readonly Attack[]=[],
  utility:TurnLookahead['utility']=null,winningChance:TurnLookahead['winningChance']=null,movementCandidates=0):TurnLookahead=>
  ({action,reason,attacks,utility,winningChance,positions,modelCells,campaigns,movementCandidates,ranked});
 if(!me||view.phase!=='attack'||view.pendingRaid||view.pendingDiscard||view.pendingCapture||view.attacksThisTurn>=view.attackBudget)return result('phase');
 const player=me;
 const rootById=new Map(view.countries.map(c=>[c.id,c]));
 const stronger=(pairs:readonly Attack[],byId:Map<string,ComputerCountry>)=>pairs.filter(a=>(byId.get(a.from)?.armies??0)>(byId.get(a.to)?.armies??0));
 const won=(cs:Countries)=>{const count=cs.filter(c=>c.owner===player).length;return count===cs.length||view.strategy.dominationTarget!==null&&count>=view.strategy.dominationTarget;};
 if(won(view.countries))return result('candidate',{kind:'endTurn'});
 // T196: the plan reads boards, not view.attackPairs, so the forfeit minimum must apply here.
 const minArmies=campaignMinimum(view.strategy.combat);
 const index=(cs:Countries)=>new Map(cs.map(c=>[c.id,c]));
 const pairsOf=(cs:Countries):Attack[]=>{const m=index(cs);return cs.filter(c=>c.owner===player&&c.armies>=minArmies)
  .flatMap(from=>from.neighbours.flatMap(to=>{const t=m.get(to);return t&&t.owner!==player?[{kind:'attack' as const,from:from.id,to}]:[];}));};
 const movesOf=(cs:Countries)=>{const m=index(cs);return cs.filter(c=>c.owner===player&&c.armies>=2)
  .flatMap(from=>from.neighbours.flatMap(to=>m.get(to)?.owner===player?[{kind:'friendlyMove' as const,from:from.id,to}]:[]));};
 const boardOf=(cs:Countries,used:number,captured:boolean):ComputerStrategicView=>({playerId:player,phase:'attack',cardStage:view.cardStage,
  pendingCapture:false,pendingDiscard:false,pendingRaid:false,ownHand:[],handCounts:{},drawCount:0,discardCount:0,discardTop:null,reinforcementPool:0,
  countries:cs,attackPairs:pairsOf(cs),movePairs:movesOf(cs),attacksThisTurn:used,attackBudget:view.attackBudget,
  strategy:{...view.strategy,capture:null,capturedThisTurn:view.strategy.capturedThisTurn||captured}});
 if(!stronger(pairsOf(view.countries),rootById).length)return result('phase');
 function income(owner:string,cs:Countries):number{
  const ids=new Set(cs.filter(c=>c.owner===owner).map(c=>c.id));
  if(!ids.size||view.strategy.turnSequence!=='reinforcement')return 0;
  return Math.max(2,Math.floor(ids.size/view.strategy.reinforcementDivisor))+view.strategy.islands.filter(i=>i.provinces.length&&i.provinces.every(id=>ids.has(id))).reduce((n,i)=>n+i.bonus,0);
 }
 /** Land and income less exposure, as planOffensive's value(): one board evaluation, or null when
  * the budget is spent or the evaluator cannot score the board. */
 function value(cs:Countries,used:number):number|null{
  if(positions>=p.maxPositions||p.modelCellBudget-modelCells<=0)return null;
  positions++;
  const v=boardOf(cs,used,false);
  const ev=createArmyEvaluator(v,{maxCountries:p.maxCountries,riskTolerance:p.riskTolerance,incomeHorizon:p.incomeHorizon,
   maxEnemySources:p.maxEnemySources,modelCellBudget:p.modelCellBudget-modelCells},{defenseOnly:true});
  if(ev.kind==='unsupported')return null;
  let exposure=0;
  if(ev.kind==='ready'){
   const score=ev.assess({countries:cs,strategy:v.strategy});modelCells+=ev.modelCells;
   if(ev.stopped)return null;exposure=score.risks[0]??0;
  }
  let n=(cs.filter(c=>c.owner===player).length*p.landValue+p.incomeHorizon*income(player,cs))*S-exposure;
  if(boardCost&&!won(cs)){
   const extra=boardCost(v,p.modelCellBudget-modelCells);
   if(!extra||extra.cells>p.modelCellBudget-modelCells)return null;
   modelCells+=extra.cells;n-=extra.cost;
  }
  return Number.isSafeInteger(n)?n:null;
 }
 // The turn's stop action and board, as planOffensive values them.
 const stop=planMovement(view,{afterStopping:true});modelCells+=stop.modelCells;
 const stopAction:Action=stop.action??reserveTransfer(view)??{kind:'endTurn'};
 const moved=stopAction.kind==='friendlyMove'?(stopAction.amount??rootById.get(stopAction.from)!.armies-1):0;
 const root=view.countries.map(c=>({id:c.id,owner:c.owner,neighbours:c.neighbours,
  armies:c.armies+(stopAction.kind==='friendlyMove'?(c.id===stopAction.from?-moved:c.id===stopAction.to?moved:0):0)}));
 const stopValue=value(root,view.attacksThisTurn)??0;
 /** A leaf: the board as the plan leaves it, after the script's end-of-turn transfer (the move of
  * "k attacks, then the move"); its gain over stopping, or null when it cannot be valued. */
 function leaf(cs:Countries,used:number):number|null{
  const move=reserveTransfer(boardOf(cs,used,false));
  let after:Countries=cs;
  if(move){
   const amount=move.amount??cs.find(c=>c.id===move.from)!.armies-1;
   after=cs.map(c=>c.id===move.from?{...c,armies:c.armies-amount}:c.id===move.to?{...c,armies:c.armies+amount}:c);
  }
  const v=value(after,used);
  return v===null?null:v-stopValue;
 }
 const times=(w:Interval,n:Interval):Interval=>({lo:Math.min(S,Math.max(0,Math.floor(w.lo*n.lo/S))),hi:Math.min(S,Math.max(0,Math.ceil(w.hi*n.hi/S)))});
 const mul=(w:Interval,d:number):Interval=>{const a=w.lo*d,b=w.hi*d;return {lo:Math.floor(Math.min(a,b)/S),hi:Math.ceil(Math.max(a,b)/S)};};
 const add=(a:Interval,b:Interval):Interval=>({lo:a.lo+b.lo,hi:a.hi+b.hi});
 /** The plans that start at this board (the captured board of the previous battle, or the turn's):
  * the shortlist's attacks, each followed by its best continuation once it captured; a failed
  * battle ends the plan. `weight` is the chance of reaching this board, `casualties` the
  * expected casualties of the battles before it on the way here, each already weighted by the
  * chance of the branch it belongs to. */
 function expand(cs:Countries,used:number,depth:number,weight:Interval,casualties:Interval):Node{
  const b=boardOf(cs,used,depth>0),byL=index(cs),remaining=view.attackBudget-used;
  const ownerCount=(id:string)=>cs.filter(c=>c.owner===id).length;
  const ownIncome=income(player,cs);
  const swing=(a:Attack)=>{const enemy=byL.get(a.to)!.owner,changed=cs.map(c=>c.id===a.to?{...c,owner:player}:c);return income(player,changed)-ownIncome+income(enemy,cs)-income(enemy,changed);};
  const ordered=stronger(b.attackPairs,byL).sort((x,y)=>Number(ownerCount(byL.get(y.to)!.owner)===1)-Number(ownerCount(byL.get(x.to)!.owner)===1)
   ||Number(byL.get(y.to)!.armies<=remaining)-Number(byL.get(x.to)!.armies<=remaining)||swing(y)-swing(x)
   ||byL.get(x.to)!.armies-byL.get(y.to)!.armies||byL.get(y.from)!.armies-byL.get(x.from)!.armies||cmp(x.from,y.from)||cmp(x.to,y.to));
  const short=ordered.slice(0,depth<p.shortlist.length?p.shortlist[depth]??0:0);
  const leafNode=():Node=>{const d=leaf(cs,used)??0;return {utility:add(casualties,mul(weight,d)),winning:won(cs)?weight:ZERO,attacks:[]};};
  // A board that holds the domination target (or every country) is terminal: the win is earned
  // and no later battle may lose it. A board with no exchanges left cannot be attacked from.
  if(depth>=p.maxAttacks||!short.length||remaining<=0||depth>0&&won(cs))return leafNode();
  let best:Node|null=null;
  for(const a of short){
   if(p.modelCellBudget-modelCells<p.campaignReserve)break;
   const campaign=estimateAttackCampaign(b,a.from,a.to);
   if(campaign.kind==='unknown')break;
   campaigns++;modelCells+=campaign.cells;
   const source=byL.get(a.from)!,target=byL.get(a.to)!,available=Math.max(0,source.armies-1);
   const capL=campaign.capture.lower,capU=campaign.capture.upper,failL=S-capU,failU=S-capL;
   // Each branch's expected losses, conditional on that branch (its terminals weighted by their bounds).
   let ownCaptured=0,ownStopped=0,enemyStopped=0;
   for(const t of campaign.terminals){
    if(t.captured)ownCaptured+=t.lower*t.ownLosses;
    else{ownStopped+=t.upper*t.ownLosses;enemyStopped+=t.upper*t.enemyLosses;}
   }
   const capturedLosses=capL>0?Math.floor(ownCaptured/capL):0,stoppedLosses=failU>0?Math.floor(ownStopped/failU):0,stoppedEnemy=failU>0?Math.floor(enemyStopped/failU):0;
   const bonus=Number(!!view.cardStage&&!b.strategy.capturedThisTurn&&(view.drawCount>0||view.discardCount>0))*p.firstCardValue+Number(ownerCount(target.owner)===1)*p.eliminationValue;
   const capturedWeight=times(weight,{lo:capL,hi:capU}),failedWeight=times(weight,{lo:failL,hi:failU});
   const casC=(target.armies*p.enemyCasualtyValue-capturedLosses*p.ownCasualtyValue+bonus)*S;
   const casF=(stoppedEnemy*p.enemyCasualtyValue-stoppedLosses*p.ownCasualtyValue)*S;
   // Each branch's casualties are conditional on that branch, so they carry its probability too.
   const capturedCasualties=add(casualties,mul(capturedWeight,casC)),failedCasualties=add(casualties,mul(failedWeight,casF));
   // Not captured in expectation: both stacks keep their expected survivors.
   const failedBoard=cs.map(c=>c.id===a.from?{...c,armies:Math.max(1,c.armies-stoppedLosses)}:c.id===a.to?{...c,armies:Math.max(1,c.armies-stoppedEnemy)}:c);
   const failedValue=leaf(failedBoard,Math.min(view.attackBudget,used+stoppedLosses+stoppedEnemy))??0;
   const failedNode:Node={utility:add(failedCasualties,mul(failedWeight,failedValue)),winning:ZERO,attacks:[]};
   // Captured in expectation: the source keeps one army, the rest moves in (the engine's default).
   // One attack action is one exchange, so a battle spends its casualties from the turn's budget:
   // a captured branch the target's armies plus its own losses, a stopped branch both sides'
   // losses, rounded up so a continuation never receives more exchanges than were left.
   const capturedUsed=Math.min(view.attackBudget,used+target.armies+capturedLosses);
   const capturedBoard=cs.map(c=>c.id===a.from?{...c,armies:1}:c.id===a.to?{...c,owner:player,armies:Math.max(1,available-capturedLosses)}:c);
   const capturedNode:Node=depth+1<p.maxAttacks?expand(capturedBoard,capturedUsed,depth+1,capturedWeight,capturedCasualties)
    :{utility:add(capturedCasualties,mul(capturedWeight,leaf(capturedBoard,capturedUsed)??0)),winning:won(capturedBoard)?capturedWeight:ZERO,attacks:[]};
   const total:Node={utility:add(failedNode.utility,capturedNode.utility),
    winning:{lo:Math.max(failedNode.winning.lo,capturedNode.winning.lo),hi:Math.max(failedNode.winning.hi,capturedNode.winning.hi)},attacks:[a,...capturedNode.attacks]};
   if(depth===0)ranked.push({attack:a,lower:total.utility.lo,upper:total.utility.hi,winning:total.winning.lo,plan:total.attacks});
   if(!best||total.winning.lo>best.winning.lo||total.winning.lo===best.winning.lo&&total.utility.lo>best.utility.lo)best=total;
  }
  return best??leafNode();
 }
 const best=expand(view.countries,view.attacksThisTurn,0,{lo:S,hi:S},ZERO);
 if(best.attacks.length&&(best.utility.lo>0||best.winning.lo>0)){
  return result('candidate',best.attacks[0]!,best.attacks,{lower:best.utility.lo,upper:Math.max(best.utility.lo,best.utility.hi),scale:S},
   {lower:best.winning.lo,upper:Math.max(best.winning.lo,best.winning.hi),scale:S},stop.candidates);
 }
 return result('stop',stopAction,[],null,null,stop.candidates);
}
