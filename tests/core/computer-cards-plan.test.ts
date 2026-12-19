import {describe,expect,it} from 'vitest';
import {decideComputerAction,malpacoRules,type Action,type CardKind} from '../../src/core';
import {
 planCards,raidTargetFor,raidPlan,plannedFirstAttack,surgeNeeded,shieldChance,expectedRaidRemoval,
 SURGE_INCOME,SURGE_HAND,RAID_MIN_STACK,ATTACK_THRESHOLD,RAID_MIN_UNSHIELDED,CARD_PARAMETERS,
} from '../../src/core/computer-cards-plan';
import {CAPTURE_RISK_SCALE,estimateCapturePath} from '../../src/core/computer-risk';
import type {ComputerCountry,ComputerStrategicView} from '../../src/core/computer-view';

const combat=malpacoRules().combat;
const c=(id:string,owner:string,armies:number,neighbours:string[]):ComputerCountry=>({id,owner,armies,neighbours});
const fill=(n:number)=>Array.from({length:n},(_,i)=>c(`L${i}`,'L',3,[]));

/** A cards-phase public view: no pair is listed yet (the engine lists attacks in the attack
 * phase), the pool is this turn's unplaced income, `hand` is the mover's. */
function cardsView(countries:ComputerCountry[],options:{hand?:CardKind[];pool?:number;handCounts?:Record<string,number>;discardCount?:number;discardTop?:CardKind|null;drawCount?:number;pendingRaid?:boolean}={}):ComputerStrategicView {
 return {
  strategy:{islands:[],combat,reinforcementDivisor:3,turnSequence:'reinforcement',turnOrder:['me','other','L'],
   roundOrder:['me','other','L'],round:6,roundLimit:null,dominationTarget:35,capture:null,capturedThisTurn:false},
  playerId:'me',phase:'cards',cardStage:'raid-v1',pendingCapture:false,pendingDiscard:false,pendingRaid:options.pendingRaid??false,
  ownHand:options.hand??[],handCounts:options.handCounts??{me:options.hand?.length??0},drawCount:options.drawCount??20,
  discardCount:options.discardCount??0,discardTop:options.discardTop??null,reinforcementPool:options.pool??0,
  countries,attackPairs:[],movePairs:[],attacksThisTurn:0,attackBudget:countries.length,...options,
 };
}
const SURGE_SET:CardKind[]=['Surge','Surge','Surge'];
const RAID_SET:CardKind[]=['Raid','Raid','Raid'];
const capture=(a:number,d:number)=>{const v=cardsView([c('S','me',a,['T']),c('T','other',d,['S'])]);const r=estimateCapturePath(v,'S',['T']);return r.kind==='bounded'?r.lower:null;};
/** The plain front of the Surge witnesses: S (mine) faces T (6 armies); U is an interior 1. */
const front=(sArmies:number,pool:number,hand:CardKind[])=>cardsView([
 c('S','me',sArmies,['T','U']),c('T','other',6,['S']),c('U','me',1,['S']),...fill(43),
],{hand,pool,handCounts:{me:hand.length,other:0}});

describe('card timing (T186, computer.md "Cards")',()=>{
 it('states the design constants and the declared floor',()=>{
  expect([SURGE_INCOME,SURGE_HAND,RAID_MIN_STACK]).toEqual([8,4,8]);
  expect(ATTACK_THRESHOLD).toBe(600_000);
  expect(RAID_MIN_UNSHIELDED).toBe(CAPTURE_RISK_SCALE/2);
  expect(CARD_PARAMETERS).toMatchObject({surgeIncome:8,surgeHand:4,raidMinStack:8,attackThreshold:600_000,raidMinUnshielded:500_000});
 });

 it('estimates the Shield chance with the design model: 13% for one card, 36% for three, 54% for five',()=>{
  // computer.md: u=30 unseen, s=4 Shields among them. 40 cards, 3 in this hand, 7 discarded.
  const base=cardsView([c('A','me',1,['B']),c('B','other',1,['A'])],{hand:RAID_SET,handCounts:{me:3,other:1},discardCount:7});
  // 1 - C(26,h)/C(30,h), written out so the arithmetic is checkable against the design's table.
  const choose=(n:number,k:number)=>{let r=1;for(let i=1;i<=k;i++)r=r*(n-k+i)/i;return r;};
  const chance=(held:number)=>Math.round(CAPTURE_RISK_SCALE*(1-choose(26,held)/choose(30,held)));
  expect(shieldChance({...base,handCounts:{me:3,other:1}},'other')).toBe(chance(1));
  expect([1,3,5].map(held=>Math.round(100*chance(held)/CAPTURE_RISK_SCALE))).toEqual([13,36,54]);
  expect(shieldChance({...base,handCounts:{me:3,other:3}},'other')).toBe(chance(3));
  expect(shieldChance({...base,handCounts:{me:3,other:5}},'other')).toBe(chance(5));
  // A Shield on top of the discard pile is seen: three remain unseen, so 1 - 27/30 for one card.
  expect(shieldChance({...base,discardTop:'Shield',handCounts:{me:3,other:1}},'other')).toBe(Math.round(CAPTURE_RISK_SCALE*(1-27/30)));
  expect(shieldChance({...base,handCounts:{me:3,other:0}},'other')).toBe(0);
 });

 it('values a raid by the armies it removes: 14.5 from a 20-army stack (variety.md model)',()=>{
  expect(expectedRaidRemoval(20)).toBe(14.5);
  expect(expectedRaidRemoval(8)).toBe(5.5);
  expect(expectedRaidRemoval(1)).toBe(0.5);
 });

 it('trades an army set at once, and keeps a Surge set no plan needs',()=>{
  // Three Surges, income 3, a 3-card hand: the turn is not big, the hand not full, and no
  // battle needs the doubled pool. The script trades the Surge set now (its gain is the pool).
  const view=front(9,3,SURGE_SET);
  expect(surgeNeeded(view)).toBe(false);
  expect(decideComputerAction(view)).toEqual({kind:'tradeCards',handIndices:[0,1,2]});
  expect(planCards(view)).toEqual({action:{kind:'skipCards'},reason:'keep',value:0});
  const anchor=cardsView([c('S','me',9,['T']),c('T','other',6,['S']),...fill(44)],{hand:['Anchor','Anchor','Anchor','Lantern'],pool:3,handCounts:{me:4,other:0}});
  expect(planCards(anchor)).toMatchObject({action:{kind:'tradeCards',handIndices:[0,1,2]},reason:'trade-army',value:5});
 });

 it('spends the Surge set on a planned offensive that needs it',()=>{
  // With the income (2) placed, S has 7 against T's 6: a 0.500 battle, below the 0.60 threshold.
  // The doubled pool makes it 9 against 6: 0.709. So the plan needs the Surge.
  const view=front(5,2,SURGE_SET);
  expect(capture(7,6)).toBeLessThan(ATTACK_THRESHOLD);
  expect(capture(9,6)).toBeGreaterThanOrEqual(ATTACK_THRESHOLD);
  expect(plannedFirstAttack(view)).toMatchObject({kind:'attack',from:'S',to:'T'});
  expect(surgeNeeded(view)).toBe(true);
  expect(planCards(view)).toEqual({action:{kind:'tradeCards',handIndices:[0,1,2]},reason:'trade-surge',value:2});
  // Control: with S at 8 the placed stack is already 10 against 6 (0.788): nothing needs it.
  expect(surgeNeeded(front(8,2,SURGE_SET))).toBe(false);
  expect(planCards(front(8,2,SURGE_SET)).reason).toBe('keep');
 });

 it('spends the Surge set on a big turn or a hand that risks a discard, plan or no plan',()=>{
  expect(planCards(front(9,SURGE_INCOME,SURGE_SET))).toMatchObject({action:{kind:'tradeCards'},reason:'trade-surge',value:8});
  expect(planCards(front(9,SURGE_INCOME-1,SURGE_SET)).reason).toBe('keep');
  const four:CardKind[]=['Surge','Surge','Surge','Anchor'];
  expect(planCards(front(9,3,four))).toMatchObject({action:{kind:'tradeCards',handIndices:[0,1,2]},reason:'trade-surge'});
  // Four cards make an army set tradeable too; the larger value wins (Anchor 5 against pool 3).
  expect(planCards(front(9,3,four)).action).toMatchObject({kind:'tradeCards',handIndices:[0,1,2]});
  const lantern:CardKind[]=['Surge','Surge','Surge','Lantern','Anchor'];
  expect(planCards(front(9,3,lantern))).toMatchObject({reason:'trade-surge'});
  expect(planCards(front(9,6,['Anchor','Anchor','Wild','Surge','Surge']))).toMatchObject({reason:'trade-surge',value:6});
  expect(planCards(front(9,4,['Anchor','Anchor','Wild','Surge','Surge']))).toMatchObject({reason:'trade-army',value:5});
 });

 it('raids the country the plan attacks when that turns a poor battle into a good one',()=>{
  // S (7) with the income (2) placed is 9 against T's 8: 0.500, poor. The raid's worst outcome
  // leaves T with 4: 9 against 4 is 0.887, good. The target holds no card, so no Shield can stop it.
  const view=cardsView([c('S','me',7,['T','U']),c('T','other',8,['S']),c('U','me',1,['S']),...fill(43)],
   {hand:RAID_SET,pool:2,handCounts:{me:3,other:0}});
  expect(capture(9,8)).toBeLessThan(ATTACK_THRESHOLD);
  expect(capture(9,4)).toBeGreaterThanOrEqual(ATTACK_THRESHOLD);
  expect(plannedFirstAttack(view)).toMatchObject({from:'S',to:'T'});
  expect(raidPlan(view)).toMatchObject({target:'T',why:'planned'});
  expect(planCards(view)).toMatchObject({action:{kind:'tradeCards',handIndices:[0,1,2]},reason:'trade-raid',value:6});
  expect(raidTargetFor({...view,pendingRaid:true,ownHand:[]})).toBe('T');
  // Control: when the placed stack already makes it a good battle, the Raid set is kept.
  const good=cardsView([c('S','me',12,['T','U']),c('T','other',8,['S']),c('U','me',1,['S']),...fill(43)],
   {hand:RAID_SET,pool:2,handCounts:{me:3,other:0}});
  expect(capture(14,8)).toBeGreaterThanOrEqual(ATTACK_THRESHOLD);
  expect(planCards(good).reason).toBe('keep');
 });

 it('raids a leader\'s stack of at least RAID_MIN_STACK armies, and not a smaller one',()=>{
  const leaderBoard=(stack:number)=>cardsView([
   c('M','me',3,['m']),c('m','other',3,['M']),
   ...Array.from({length:29},(_,i)=>c(`l${i}`,'L',1,[`l${(i+1)%29}`])),
   c('LS','L',stack,['l0']),c('l29','L',1,['LS']),
   ...Array.from({length:8},(_,i)=>c(`o${i}`,'other',1,[])),
  ],{hand:RAID_SET,pool:2,handCounts:{me:3,L:0,other:0}});
  expect(raidPlan(leaderBoard(RAID_MIN_STACK))).toMatchObject({target:'LS',why:'leader'});
  expect(raidTargetFor({...leaderBoard(RAID_MIN_STACK),pendingRaid:true,ownHand:[]})).toBe('LS');
  expect(raidPlan(leaderBoard(RAID_MIN_STACK-1))).toBeNull();
  expect(planCards(leaderBoard(RAID_MIN_STACK-1)).reason).toBe('keep');
 });

 it('keeps the Raid set when the target is more likely than not to hold a Shield',()=>{
  // 30 cards unseen, 4 Shields among them, 5 cards in the target's hand: a 54% chance (the
  // design's model). The unshielded chance, 46%, is below the declared floor.
  const view=cardsView([c('S','me',7,['T','U']),c('T','other',8,['S']),c('U','me',1,['S']),...fill(43)],
   {hand:RAID_SET,pool:2,handCounts:{me:3,other:5},discardCount:7});
  expect(shieldChance(view,'other')).toBeGreaterThan(CAPTURE_RISK_SCALE-RAID_MIN_UNSHIELDED);
  expect(raidPlan(view)).toBeNull();
  expect(planCards(view).reason).toBe('keep');
  // One card in the target's hand: 13%, well under the floor.
  const open={...view,handCounts:{me:3,other:1}};
  expect(raidPlan(open)).toMatchObject({target:'T',why:'planned',value:5});
 });

 it('does not trade a Raid set outside the raid rules, and never in another phase',()=>{
  const view=cardsView([c('S','me',7,['T']),c('T','other',8,['S']),...fill(44)],{hand:RAID_SET,pool:2});
  expect(planCards({...view,cardStage:'trade-v1'}).reason).toBe('keep');
  expect(planCards({...view,phase:'reinforce'}).action).toEqual({kind:'skipCards'});
  expect(planCards({...view,pendingRaid:true}).action).toEqual({kind:'skipCards'});
  expect(planCards({...view,pendingDiscard:true}).action).toEqual({kind:'skipCards'});
 });
});
