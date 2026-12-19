import type {ComputerCountry,ComputerStrategicView} from './computer-view';
import type {Action} from './types';
import {CARD_COMPOSITION,classifyCardSet,type CardKind,type TradeableCardKind} from './cards';
import {decideComputerAction} from './computer';
import {planAllocation} from './computer-allocation';
import {planOffensive} from './computer-offensive';
import {findLeader} from './computer-leader';
import {CAPTURE_RISK_SCALE,estimateCapturePath} from './computer-risk';

/**
 * T186 Hard candidate `hard-c2`: card timing (computer.md "Cards", A7 and A10). Arena-only;
 * Standard's card script is not edited.
 *
 * The cards phase comes before placement, so "the plan" here is what the seat would do with the
 * turn if it kept its cards: Standard's own placement (planAllocation, step by step), then the
 * first attack the offensive planner chooses, or the script's first attack when that planner
 * gives up. Everything is read from the public view; no draw order, no other hand.
 */

/** computer.md "Cards" (A7): the Surge set is traded once the income is at least this. */
export const SURGE_INCOME=8;
/** computer.md "Cards" (A7): a hand of this many cards risks a discard on the next capture. */
export const SURGE_HAND=4;
/** computer.md "Cards" (A10): a leader's stack is raided when it holds at least this. */
export const RAID_MIN_STACK=8;
/** computer.md "Difficulty levels": Normal's ATTACK_THRESHOLD, 0.60, of CAPTURE_RISK_SCALE. A
 * battle is poor while its capture upper bound is below it and good once its lower bound is. */
export const ATTACK_THRESHOLD=600_000;

/** [designed] T186: a Raid set is traded only while the raid lands (is not shielded) with a
 * chance of at least one half. Searched: computer.md lowers a raid's value by the Shield chance
 * but states no floor for trading; half keeps the trade honest while the estimate is coarse (only
 * the top of the discard pile is public). Dev seeds 0-7 may tune it; the strength cohort waits. */
export const RAID_MIN_UNSHIELDED=500_000;

/** The card plan's tunables, listed in the arena's policy descriptor like the planners'. */
export const CARD_PARAMETERS=Object.freeze({
 surgeIncome:SURGE_INCOME,surgeHand:SURGE_HAND,raidMinStack:RAID_MIN_STACK,
 attackThreshold:ATTACK_THRESHOLD,raidMinUnshielded:RAID_MIN_UNSHIELDED,
});

const ARMY_GAIN={Anchor:5,Compass:8,Lantern:15} as const;
type Attack=Extract<Action,{kind:'attack'}>;
type Offensive=(board:ComputerStrategicView)=>{readonly action:Action|null};
const cmp=(a:string,b:string)=>a<b?-1:a>b?1:0;

/** One tradeable set in the hand: three indices, its kind and its Wilds. */
interface CardSet {readonly indices:[number,number,number];readonly kind:TradeableCardKind;readonly wilds:number}

/** Every set the hand makes, in the script's stable order (fewer Wilds, then indices). */
function setsInHand(hand:readonly CardKind[]):CardSet[] {
 const sets:CardSet[]=[];
 for(let a=0;a<hand.length;a++)for(let b=a+1;b<hand.length;b++)for(let c=b+1;c<hand.length;c++){
  const indices=[a,b,c] as [number,number,number],kind=classifyCardSet(indices.map(i=>hand[i]!));
  if(kind)sets.push({indices,kind,wilds:indices.filter(i=>hand[i]==='Wild').length});
 }
 return sets.sort((a,b)=>a.wilds-b.wilds||a.indices[0]-b.indices[0]||a.indices[1]-b.indices[1]||a.indices[2]-b.indices[2]);
}

/** The attack pairs the engine lists in the attack phase on this board: the mover's countries
 * with the minimum to attack, against adjacent enemy countries (legalAttacks, whyNot). */
function attackPairs(countries:readonly ComputerCountry[],me:string,minArmies:number):Attack[] {
 const byId=new Map(countries.map(c=>[c.id,c]));
 return countries.filter(c=>c.owner===me&&c.armies>=minArmies).flatMap(from=>
  from.neighbours.flatMap(to=>{const target=byId.get(to);return target&&target.owner&&target.owner!==me?[{kind:'attack' as const,from:from.id,to}]:[];}));
}

/** The board as the attack phase would see it after Standard's placement of the pool: the
 * allocation planner is asked step by step on hypothetical views until the pool is placed or it
 * stops placing (then the rest stays unplaced, as it would for Standard). */
function placedBoard(view:ComputerStrategicView):ComputerStrategicView {
 const me=view.playerId!;
 let countries=view.countries.map(c=>({...c})),pool=view.reinforcementPool;
 for(let step=0;pool>0&&step<64;step++){
  const hypothetical:ComputerStrategicView={...view,phase:'reinforce',reinforcementPool:pool,countries,
   attackPairs:[],movePairs:[],attacksThisTurn:0,pendingCapture:false,pendingRaid:false,pendingDiscard:false};
  const action=planAllocation(hypothetical).action??decideComputerAction(hypothetical);
  if(!action||action.kind!=='reinforce'||!Number.isSafeInteger(action.amount)||action.amount<=0||action.amount>pool)break;
  countries=countries.map(c=>c.id===action.province?{...c,armies:c.armies+action.amount}:c);pool-=action.amount;
 }
 return {...view,phase:'attack',reinforcementPool:0,countries,attackPairs:attackPairs(countries,me,view.strategy.combat.minArmiesToAttack),
  movePairs:[],attacksThisTurn:0,pendingCapture:false,pendingRaid:false,pendingDiscard:false};
}

/** The turn as the seat would play it without a Surge or a Raid: the placed board and the first
 * attack on it — the offensive planner's choice, or the script's first attack when the planner
 * gives up (what Standard then plays). Computed once per card decision. */
interface TurnPlan {readonly board:ComputerStrategicView;readonly first:Attack|null}
function turnPlan(view:ComputerStrategicView,offensive:Offensive):TurnPlan {
 const board=placedBoard(view);
 if(!board.attackPairs.length)return {board,first:null};
 const planned=offensive(board).action;
 const first=planned?.kind==='attack'?planned:decideComputerAction(board);
 return {board,first:first?.kind==='attack'?first:null};
}

/** The plan's first attack this turn, or null when the seat would not attack. */
export function plannedFirstAttack(view:ComputerStrategicView,offensive:Offensive=planOffensive):Attack|null {
 return view.playerId?turnPlan(view,offensive).first:null;
}

/** The chance, of CAPTURE_RISK_SCALE, that `owner` holds a Shield: computer.md's model,
 * 1 - C(u-s,h)/C(u,h), with u cards unseen by this seat (not in its hand, not discarded), s of
 * them Shields, and h cards in the target's hand. Only the top of the discard pile is public, so
 * Shields buried there still count as unseen: the estimate errs towards "shielded". */
export function shieldChance(view:ComputerStrategicView,owner:string):number {
 const deck=Object.values(CARD_COMPOSITION).reduce((n,x)=>n+x,0);
 const unseen=deck-view.ownHand.length-view.discardCount;
 const shields=CARD_COMPOSITION.Shield!-view.ownHand.filter(k=>k==='Shield').length-Number(view.discardTop==='Shield');
 const hand=view.handCounts[owner]??0;
 if(hand<=0||shields<=0||unseen<hand||unseen-shields<0)return 0;
 const comb=(n:number,k:number)=>{let r=1;for(let i=1;i<=k;i++)r=r*(n-k+i)/i;return r;};
 return Math.round(CAPTURE_RISK_SCALE*(1-comb(unseen-shields,hand)/comb(unseen,hand)));
}

/** The enemy armies a raid on a stack of `armies` removes in expectation: an unshielded stack
 * becomes uniform in 1..floor(armies/2) (raid.ts). */
export const expectedRaidRemoval=(armies:number)=>Math.max(0,armies-(1+Math.floor(armies/2))/2);

/** The raid worth a set: `planned` when it turns this turn's first battle from a poor one into a
 * good one even at the raid's worst outcome, else `leader` for a leader's largest stack of at
 * least RAID_MIN_STACK armies. Its value is the armies it removes in expectation, less the
 * chance a Shield cancels it; a raid shielded more often than not is not worth a set. */
export interface RaidPlan {readonly target:string;readonly why:'planned'|'leader';readonly value:number}
function raidFor(view:ComputerStrategicView,plan:TurnPlan):RaidPlan|null {
 if(view.cardStage!=='raid-v1')return null;
 const byId=new Map(plan.board.countries.map(c=>[c.id,c]));
 const worth=(target:ComputerCountry,why:RaidPlan['why'])=>{
  const unshielded=CAPTURE_RISK_SCALE-shieldChance(view,target.owner);
  return unshielded>=RAID_MIN_UNSHIELDED?{target:target.id,why,value:Math.round(expectedRaidRemoval(target.armies)*unshielded/CAPTURE_RISK_SCALE)}:null;
 };
 if(plan.first){
  const from=byId.get(plan.first.from),target=byId.get(plan.first.to);
  if(from&&target&&target.armies>=2){
   // The worst raid outcome leaves floor(armies/2) armies: judge the battle on that board.
   const halved=target.armies-Math.max(1,Math.floor(target.armies/2));
   const raided:ComputerStrategicView={...plan.board,countries:plan.board.countries.map(c=>c.id===target.id?{...c,armies:c.armies-halved}:c)};
   const before=estimateCapturePath(plan.board,from.id,[target.id]),worst=estimateCapturePath(raided,from.id,[target.id]);
   if(before.kind==='bounded'&&before.upper<ATTACK_THRESHOLD&&worst.kind==='bounded'&&worst.lower>=ATTACK_THRESHOLD){
    const plan2=worth(target,'planned');if(plan2)return plan2;
   }
  }
 }
 const leader=findLeader(view);
 if(leader&&leader.id!==view.playerId){
  const stack=view.countries.filter(c=>c.owner===leader.id).sort((a,b)=>b.armies-a.armies||cmp(a.id,b.id))[0];
  if(stack&&stack.armies>=RAID_MIN_STACK){const plan2=worth(stack,'leader');if(plan2)return plan2;}
 }
 return null;
}
export function raidPlan(view:ComputerStrategicView,offensive:Offensive=planOffensive):RaidPlan|null {
 return view.playerId?raidFor(view,turnPlan(view,offensive)):null;
}

/** Whether the doubled pool turns some battle of this turn from poor to good: on the placed
 * board, an attack pair whose capture upper bound is below ATTACK_THRESHOLD but whose lower bound
 * reaches it once the income is added once more to the same source. */
function surgeFor(view:ComputerStrategicView,plan:TurnPlan):boolean {
 const income=view.reinforcementPool;
 if(!(income>0))return false;
 return plan.board.attackPairs.some((pair)=>{
  const poor=estimateCapturePath(plan.board,pair.from,[pair.to]);
  if(poor.kind!=='bounded'||poor.upper>=ATTACK_THRESHOLD)return false;
  const doubled=estimateCapturePath(plan.board,pair.from,[pair.to],income);
  return doubled.kind==='bounded'&&doubled.lower>=ATTACK_THRESHOLD;
 });
}
export function surgeNeeded(view:ComputerStrategicView,offensive:Offensive=planOffensive):boolean {
 return view.playerId?surgeFor(view,turnPlan(view,offensive)):false;
}

export type CardPlanReason='trade-army'|'trade-surge'|'trade-raid'|'keep';
/** The card plan (computer.md "Cards"): army sets are traded at once; the Surge set when the
 * turn is big enough or the plan needs the doubled pool; the Raid set on a target worth it. Each
 * allowed set is valued in the armies it is worth this turn and the best is traded; on equal
 * value army sets first (they never grow), then the Surge, a Raid last. `keep` is skipCards. */
export function planCards(view:ComputerStrategicView,offensive:Offensive=planOffensive):
 {readonly action:Extract<Action,{kind:'tradeCards'|'skipCards'}>;readonly reason:CardPlanReason;readonly value:number} {
 const skip={kind:'skipCards' as const};
 if(!view.playerId||view.phase!=='cards'||view.pendingRaid||view.pendingDiscard)return {action:skip,reason:'keep',value:0};
 const sets=setsInHand(view.ownHand);
 const plan=sets.some(s=>s.kind==='Raid'||s.kind==='Surge')?turnPlan(view,offensive):null;
 const raid=plan?raidFor(view,plan):null;
 interface Option {readonly set:CardSet;readonly value:number;readonly allowed:boolean;readonly rank:number;readonly reason:CardPlanReason}
 const options:Option[]=[];
 const consider=(set:CardSet,value:number,allowed:boolean,rank:number,reason:CardPlanReason)=>{options.push({set,value,allowed,rank,reason});};
 for(const set of sets){
  if(set.kind==='Raid')consider(set,raid?.value??0,!!raid,2,'trade-raid');
  else if(set.kind==='Surge'){
   const big=view.reinforcementPool>=SURGE_INCOME||view.ownHand.length>=SURGE_HAND;
   consider(set,view.reinforcementPool,big||(plan?surgeFor(view,plan):false),1,'trade-surge');
  }else consider(set,ARMY_GAIN[set.kind],true,0,'trade-army');
 }
 const tradeable=options.filter(o=>o.allowed&&Number.isSafeInteger(o.value)&&o.value>0);
 // Stable preference on equal value: army sets first (they never grow), then the Surge, a Raid last.
 const best=tradeable.reduce<Option|null>((best,o)=>!best||o.value>best.value||o.value===best.value&&o.rank<best.rank?o:best,null);
 return best?{action:{kind:'tradeCards',handIndices:[...best.set.indices]},reason:best.reason,value:best.value}:{action:skip,reason:'keep',value:0};
}

/** Where a pending raid of this seat lands: the plan's target, else T185's leader rule (the
 * leader's largest adjacent country), else the script's (the largest adjacent enemy, else the
 * largest enemy). Null only when no enemy country exists. */
export function raidTargetFor(view:ComputerStrategicView,offensive:Offensive=planOffensive):string|null {
 if(!view.playerId)return null;
 const plan=turnPlan(view,offensive),raid=raidFor(view,plan);
 if(raid&&plan.board.countries.some(c=>c.id===raid.target&&c.owner&&c.owner!==view.playerId))return raid.target;
 const byId=new Map(view.countries.map(c=>[c.id,c])),leader=findLeader(view);
 if(leader&&leader.id!==view.playerId){
  const adjacent=view.countries.filter(c=>c.owner===leader.id&&c.neighbours.some(n=>byId.get(n)?.owner===view.playerId))
   .sort((a,b)=>b.armies-a.armies||cmp(a.id,b.id))[0];
  if(adjacent)return adjacent.id;
 }
 const scripted=decideComputerAction(view);
 return scripted?.kind==='raidTarget'?scripted.province:null;
}
