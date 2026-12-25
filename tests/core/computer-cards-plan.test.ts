import {describe,expect,it} from 'vitest';
import {decideComputerAction,malpacoRules,type Action,type CardKind} from '../../src/core';
import {
 planCards,raidTargetFor,raidPlan,plannedFirstAttack,surgeNeeded,shieldChance,expectedRaidRemoval,expectedRaidStack,
 SURGE_INCOME,SURGE_HAND,RAID_MIN_STACK,ATTACK_THRESHOLD,RAID_MIN_UNSHIELDED,CARD_PARAMETERS,
} from '../../src/core/computer-cards-plan';
import {CAPTURE_RISK_SCALE,estimateCapturePath} from '../../src/core/computer-risk';
import {planOffensive} from '../../src/core/computer-offensive';
import type {ComputerCountry,ComputerStrategicView} from '../../src/core/computer-view';

/** A recorded attack-phase position from development play (standard-v1 self-play, development
 * seed 3), compactly: countries as [id, owner, armies, neighbours], islands as [bonus,
 * provinces], province ids without their prefix. */
/** Development seed 0, reroll: the planner stops with a move where the script would attack
 * province_9 -> province_7; valued without the legal moves it attacks instead. */
const RECORDED_STOP_WITH_MOVE=`{"c":[["0","seat2",1,["3","5","6","17"]],["1","seat1",3,["3","33","21"]],["2","seat2",1,["3","4","6"]],["3","seat1",1,["0","1","2","6"]],["4","seat2",1,["2","5","6"]],["5","seat1",2,["0","4","6"]],["6","seat1",1,["0","2","3","4","5"]],["7","seat2",1,["8","9","11","12","39"]],["8","seat2",1,["7","10","12","13"]],["9","seat1",7,["7","11","29"]],["10","seat2",1,["8","12","13"]],["11","seat2",3,["7","9","12","35"]],["12","seat2",1,["7","8","10","11"]],["13","seat2",1,["8","10"]],["14","seat2",1,["17","18","19"]],["15","seat2",1,["16","18","42","41"]],["16","seat2",1,["15","18","19"]],["17","seat2",1,["14","18","31","0"]],["18","seat1",1,["14","15","16","17","19"]],["19","seat2",1,["14","16","18"]],["20","seat2",1,["21","22","23","24"]],["21","seat2",3,["20","23","24","33","1"]],["22","seat2",1,["20","24"]],["23","seat2",1,["20","21"]],["24","seat1",3,["20","21","22"]],["25","seat1",9,["28","29","35"]],["26","seat1",1,["27","28"]],["27","seat1",1,["26","28","29","45"]],["28","seat1",2,["25","26","27","29"]],["29","seat1",1,["25","27","28","9"]],["30","seat1",1,["31","32"]],["31","seat2",1,["30","32","33","17"]],["32","seat1",2,["30","31"]],["33","seat2",2,["31","21","1"]],["34","seat1",1,["35","36","37"]],["35","seat1",4,["34","37","11","25"]],["36","seat1",2,["34","37"]],["37","seat1",1,["34","35","36"]],["38","seat2",1,["39","40","41"]],["39","seat2",2,["38","41","7","42"]],["40","seat2",2,["38","41"]],["41","seat1",2,["38","39","40","15"]],["42","seat2",1,["45","15","39"]],["43","seat1",2,["44"]],["44","seat1",1,["43","45"]],["45","seat1",1,["42","44","27"]]],"i":[[5,["0","1","2","3","4","5","6"]],[6,["7","8","9","10","11","12","13"]],[5,["14","15","16","17","18","19"]],[3,["20","21","22","23","24"]],[5,["25","26","27","28","29"]],[4,["30","31","32","33"]],[3,["34","35","36","37"]],[4,["38","39","40","41"]],[4,["42","43","44","45"]]],"playerId":"seat1","drawCount":38,"discardCount":0,"discardTop":null,"ownHand":["Compass"],"handCounts":{"seat1":1,"seat2":1},"round":2,"turnOrder":["seat1","seat2"],"roundOrder":["seat1","seat2"],"dominationTarget":35,"capturedThisTurn":true,"ties":"reroll","capture":"choice"}`;
const RECORDED_STOP=`{"c":[["0","seat1",1,["3","5","6","17"]],["1","seat1",2,["3","33","21"]],["2","seat2",1,["3","4","6"]],["3","seat2",1,["0","1","2","6"]],["4","seat2",1,["2","5","6"]],["5","seat1",1,["0","4","6"]],["6","seat2",1,["0","2","3","4","5"]],["7","seat1",1,["8","9","11","12","39"]],["8","seat1",1,["7","10","12","13"]],["9","seat1",1,["7","11","29"]],["10","seat1",1,["8","12","13"]],["11","seat1",2,["7","9","12","35"]],["12","seat1",1,["7","8","10","11"]],["13","seat1",1,["8","10"]],["14","seat2",1,["17","18","19"]],["15","seat1",1,["16","18","42","41"]],["16","seat2",1,["15","18","19"]],["17","seat2",1,["14","18","31","0"]],["18","seat1",1,["14","15","16","17","19"]],["19","seat2",1,["14","16","18"]],["20","seat1",2,["21","22","23","24"]],["21","seat1",1,["20","23","24","33","1"]],["22","seat1",2,["20","24"]],["23","seat1",1,["20","21"]],["24","seat1",1,["20","21","22"]],["25","seat1",1,["28","29","35"]],["26","seat1",1,["27","28"]],["27","seat1",1,["26","28","29","45"]],["28","seat1",2,["25","26","27","29"]],["29","seat1",10,["25","27","28","9"]],["30","seat1",1,["31","32"]],["31","seat1",1,["30","32","33","17"]],["32","seat1",1,["30","31"]],["33","seat1",1,["31","21","1"]],["34","seat1",1,["35","36","37"]],["35","seat1",1,["34","37","11","25"]],["36","seat1",2,["34","37"]],["37","seat1",1,["34","35","36"]],["38","seat2",2,["39","40","41"]],["39","seat2",2,["38","41","7","42"]],["40","seat2",2,["38","41"]],["41","seat1",3,["38","39","40","15"]],["42","seat1",2,["45","15","39"]],["43","seat1",2,["44"]],["44","seat1",1,["43","45"]],["45","seat1",1,["42","44","27"]]],"i":[[5,["0","1","2","3","4","5","6"]],[6,["7","8","9","10","11","12","13"]],[5,["14","15","16","17","18","19"]],[3,["20","21","22","23","24"]],[5,["25","26","27","28","29"]],[4,["30","31","32","33"]],[3,["34","35","36","37"]],[4,["38","39","40","41"]],[4,["42","43","44","45"]]],"playerId":"seat1","drawCount":35,"discardCount":0,"discardTop":null,"ownHand":["Compass","Compass","Anchor"],"handCounts":{"seat1":3,"seat2":2},"round":4,"turnOrder":["seat1","seat2"],"roundOrder":["seat1","seat2"],"dominationTarget":35,"capturedThisTurn":true,"ties":"reroll","capture":"choice"}`;
function recordedAttackView(json:string):ComputerStrategicView {
 const r=JSON.parse(json) as {c:[string,string,number,string[]][];i:[number,string[]][];playerId:string;drawCount:number;discardCount:number;
  discardTop:CardKind|null;ownHand:CardKind[];handCounts:Record<string,number>;round:number;turnOrder:string[];roundOrder:string[];
  dominationTarget:number;capturedThisTurn:boolean;ties:'reroll'|'defender';capture:'all'|'choice'};
 const id=(n:string)=>`province_${n}`;
 const countries=r.c.map(([n,owner,armies,neighbours])=>({id:id(n!),owner,armies,neighbours:neighbours.map(id)}));
 const byId=new Map(countries.map(x=>[x.id,x]));
 return {
  strategy:{islands:r.i.map(([bonus,provinces],k)=>({id:`island_${k}`,bonus,provinces:provinces.map(id)})),
   combat:{...combat,ties:r.ties,capture:r.capture},reinforcementDivisor:3,turnSequence:'reinforcement',turnOrder:r.turnOrder,
   roundOrder:r.roundOrder,round:r.round,roundLimit:null,dominationTarget:r.dominationTarget,capture:null,capturedThisTurn:r.capturedThisTurn},
  playerId:r.playerId,phase:'attack',cardStage:'raid-v1',pendingCapture:false,pendingDiscard:false,pendingRaid:false,
  ownHand:r.ownHand,handCounts:r.handCounts,drawCount:r.drawCount,discardCount:r.discardCount,discardTop:r.discardTop,reinforcementPool:0,
  countries,
  attackPairs:countries.filter(x=>x.owner===r.playerId&&x.armies>=combat.minArmiesToAttack)
   .flatMap(from=>from.neighbours.flatMap(to=>{const t=byId.get(to);return t&&t.owner!==r.playerId?[{kind:'attack' as const,from:from.id,to}]:[];})),
  movePairs:countries.filter(x=>x.owner===r.playerId&&x.armies>=2)
   .flatMap(from=>from.neighbours.flatMap(to=>byId.get(to)?.owner===r.playerId?[{kind:'friendlyMove' as const,from:from.id,to}]:[])),
  attacksThisTurn:0,attackBudget:countries.length,
 };
}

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
  // A one-army stack stays at one (raid.ts draws in 1..max(1, floor(armies/2))): nothing is removed.
  expect(expectedRaidRemoval(1)).toBe(0);
  expect(expectedRaidRemoval(2)).toBe(1);
  // The stack the raid leaves in expectation, rounded up to whole armies.
  expect([1,2,7,8,20].map(expectedRaidStack)).toEqual([1,1,2,3,6]);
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

 /** A front for the raid witnesses: S (mine) and U (mine, 1 army) face T; `pool` is the income. */
 const raidFront=(sArmies:number,tArmies:number,pool:number,handCounts:Record<string,number>,hand:CardKind[]=RAID_SET,extra:ComputerCountry[]=[])=>cardsView([
  c('S','me',sArmies,['T','U',...extra.map(x=>x.id)]),c('T','other',tArmies,['S']),c('U','me',1,['S']),
  ...extra.map(x=>({...x,neighbours:['S']})),...fill(43-extra.length),
 ],{hand,pool,handCounts:{me:hand.length,...handCounts}});

 it('raids the country the plan attacks when that turns a poor battle into a good one',()=>{
  // S (7) with the income (2) placed is 9 against T's 8: 0.500, poor. The raid leaves T in
  // expectation with 2.5, judged as 3 armies: 9 against 3 is 0.910, good. T's owner holds no
  // card, so no Shield can stop it.
  const view=raidFront(7,8,2,{other:0});
  expect(capture(9,8)).toBeLessThan(ATTACK_THRESHOLD);
  expect(capture(9,3)).toBeGreaterThanOrEqual(ATTACK_THRESHOLD);
  expect(plannedFirstAttack(view)).toMatchObject({from:'S',to:'T'});
  expect(raidPlan(view)).toMatchObject({target:'T',why:'planned'});
  expect(planCards(view)).toMatchObject({action:{kind:'tradeCards',handIndices:[0,1,2]},reason:'trade-raid',value:6});
  expect(raidTargetFor({...view,pendingRaid:true,ownHand:[]})).toBe('T');
  // Control: when the placed stack already makes it a good battle, no raid is needed.
  const good=raidFront(12,8,2,{other:0});
  expect(capture(14,8)).toBeGreaterThanOrEqual(ATTACK_THRESHOLD);
  expect(planCards(good).reason).toBe('keep');
 });

 it('raids to create the attack: a stack I cannot beat today and can after the raid\'s expected loss',()=>{
  // S (3) with the income placed is 5 against T's 8: 0.129, and no attack is planned. The raid
  // leaves T in expectation with 2.5, judged as 3: 5 against 3 is 0.656, good. At the raid's
  // worst outcome (4 armies) it would still be 0.500: this witness tells the design's expected
  // loss (computer.md A10) from a worst-outcome reading, and the raid-then-attack combination
  // from a rule that needs a first attack to exist already.
  const view=raidFront(3,8,2,{other:0});
  expect(plannedFirstAttack(view)).toBeNull();
  expect(capture(5,8)).toBeLessThan(ATTACK_THRESHOLD);
  expect(capture(5,3)).toBeGreaterThanOrEqual(ATTACK_THRESHOLD);
  expect(capture(5,4)).toBeLessThan(ATTACK_THRESHOLD);
  expect(raidPlan(view)).toMatchObject({target:'T',why:'planned',value:6});
  expect(planCards(view)).toMatchObject({reason:'trade-raid'});
  expect(raidTargetFor({...view,pendingRaid:true,ownHand:[]})).toBe('T');
 });

 it('raids the stack whose raid removes most, the plan\'s first target first',()=>{
  // One qualifying stack next to S (T, 8 armies) and one that is already a good battle (T2, 2
  // armies: 0.828): T is the target.
  const both=raidFront(3,8,2,{other:0},RAID_SET,[c('T2','other',2,['S'])]);
  expect(raidPlan(both)).toMatchObject({target:'T',why:'planned',value:6});
  // The plan's first attack is on a stack that is already a good battle (T, 2 armies, with S
  // placed at 5): it does not qualify, and the stack the raid would make beatable (T8) is.
  const first=raidFront(3,2,2,{other:0},RAID_SET,[c('T8','other',8,['S'])]);
  expect(plannedFirstAttack(first)).toMatchObject({to:'T'});
  expect(raidPlan(first)).toMatchObject({target:'T8',why:'planned',value:6});
  // With two stacks the raid makes beatable (T, 8 armies; T11, 11 armies, left with 3 in
  // expectation), the one whose raid removes most in expectation.
  const two=raidFront(3,8,2,{other:0},RAID_SET,[c('T11','other',11,['S'])]);
  expect(capture(5,3)).toBeGreaterThanOrEqual(ATTACK_THRESHOLD);
  expect(raidPlan(two)).toMatchObject({target:'T11',why:'planned',value:8});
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

 it('raids a leader\'s stack of at least RAID_MIN_STACK armies, and not a smaller one',()=>{
  const leaderBoard=(stack:number)=>cardsView([
   c('M','me',3,['m']),c('m','other',1,['M']),
   ...Array.from({length:29},(_,i)=>c(`l${i}`,'L',1,[`l${(i+1)%29}`])),
   c('LS','L',stack,['l0']),c('l29','L',1,['LS']),
   ...Array.from({length:8},(_,i)=>c(`o${i}`,'other',1,[])),
  ],{hand:RAID_SET,pool:2,handCounts:{me:3,L:0,other:0}});
  expect(raidPlan(leaderBoard(RAID_MIN_STACK))).toMatchObject({target:'LS',why:'leader'});
  expect(raidTargetFor({...leaderBoard(RAID_MIN_STACK),pendingRaid:true,ownHand:[]})).toBe('LS');
  expect(raidPlan(leaderBoard(RAID_MIN_STACK-1))).toBeNull();
  expect(planCards(leaderBoard(RAID_MIN_STACK-1)).reason).toBe('keep');
 });

 it('on equal value trades the army set, then the Surge, a Raid last',()=>{
  // Surge (the pool, 5) against an Anchor set (5): the army set, which never grows.
  const tie=cardsView([c('S','me',9,['T','U']),c('T','other',6,['S']),c('U','me',1,['S']),...fill(43)],
   {hand:['Surge','Surge','Wild','Anchor','Anchor'],pool:5,handCounts:{me:5,other:0}});
  expect(planCards(tie)).toMatchObject({action:{kind:'tradeCards',handIndices:[2,3,4]},reason:'trade-army',value:5});
  // A raid on T (7 armies, removal 5) against an Anchor set (5): the army set again.
  const raidTie=raidFront(6,7,2,{other:0},['Raid','Raid','Wild','Anchor','Anchor']);
  expect(raidPlan(raidTie)).toMatchObject({target:'T',why:'planned',value:5});
  expect(planCards(raidTie)).toMatchObject({action:{kind:'tradeCards',handIndices:[2,3,4]},reason:'trade-army',value:5});
  // The pool (6) against a leader's 8-army stack (removal 5.5, value 6): the Surge.
  const surgeTie=cardsView([
   c('M','me',3,['m']),c('m','other',1,['M']),
   ...Array.from({length:29},(_,i)=>c(`l${i}`,'L',1,[`l${(i+1)%29}`])),
   c('LS','L',8,['l0']),c('l29','L',1,['LS']),
  ],{hand:['Surge','Surge','Wild','Raid','Raid'],pool:6,handCounts:{me:5,L:0,other:0}});
  expect(raidPlan(surgeTie)).toMatchObject({target:'LS',why:'leader',value:6});
  expect(planCards(surgeTie)).toMatchObject({action:{kind:'tradeCards',handIndices:[0,1,2]},reason:'trade-surge',value:6});
 });

 it('does not forecast the script\'s two-army attack under the forfeit rule',()=>{
  // The offensive planner gives up (budget exhausted); Standard's script would attack from two
  // armies. Under the forfeit rule that attack is not offered, so the fallback plans none.
  const base=cardsView([c('S','me',2,['T']),c('T','other',1,['S']),...fill(44)],{hand:['Compass']});
  const forfeit={...base,strategy:{...base.strategy,combat:{...base.strategy.combat,failurePenalty:'forfeit' as const}}};
  const fallback=()=>({action:null});
  expect(plannedFirstAttack(base,fallback)).toMatchObject({kind:'attack',from:'S',to:'T'});
  expect(plannedFirstAttack(forfeit,fallback)).toBeNull();
 });

 it('places the income as Standard\'s allocation planner does, not as the script would',()=>{
  // The script puts the whole income on the strongest frontier country, A (10, facing an equal
  // stack). Standard's allocation planner puts it on B instead, the front where it changes
  // something: B (5) against T (6) becomes 7 against 6, a 0.500 battle the seat will attack, and
  // one the doubled pool makes good (9 against 6, 0.709). The plan follows the planner: its
  // first attack is B -> T, and the Surge is needed.
  const view=cardsView([c('A','me',10,['X']),c('X','other',10,['A']),c('B','me',5,['T']),c('T','other',6,['B']),...fill(42)],
   {hand:SURGE_SET,pool:2,handCounts:{me:3,other:0}});
  expect(decideComputerAction({...view,phase:'reinforce'})).toEqual({kind:'reinforce',province:'A',amount:2});
  expect(capture(7,6)).toBeLessThan(ATTACK_THRESHOLD);
  expect(capture(9,6)).toBeGreaterThanOrEqual(ATTACK_THRESHOLD);
  expect(plannedFirstAttack(view)).toMatchObject({from:'B',to:'T'});
  expect(surgeNeeded(view)).toBe(true);
  expect(planCards(view)).toMatchObject({action:{kind:'tradeCards',handIndices:[0,1,2]},reason:'trade-surge',value:2});
 });

 it('a reasoned stop is no first attack: the script\'s attack does not play when the planner stops',()=>{
  // Recorded from development play: the offensive planner ends the turn (a reasoned stop) where
  // the frozen script would attack province_1 -> province_3. In Standard's composition the
  // stop stands and that attack is never made, so the plan has no first attack here — a Raid
  // set is not spent on a battle the planner chose not to fight.
  const attack=recordedAttackView(RECORDED_STOP);
  expect(planOffensive(attack)).toMatchObject({reason:'candidate',action:{kind:'endTurn'}});
  expect(decideComputerAction(attack)).toEqual({kind:'attack',from:'province_1',to:'province_3'});
  const cards:ComputerStrategicView={...attack,phase:'cards',attackPairs:[],movePairs:[]};
  expect(plannedFirstAttack(cards)).toBeNull();
 });

 it('the plan\'s board carries the legal moves: a stop is valued against them, as in the attack phase',()=>{
  // Recorded from development play: with its legal moves available the offensive planner stops
  // with province_25 -> province_35 where the script would attack province_9 -> province_7. On a
  // board without move pairs the same planner attacks instead (the stop is worth less), so the
  // plan's board lists the moves as computerView would.
  const attack=recordedAttackView(RECORDED_STOP_WITH_MOVE);
  expect(attack.movePairs.length).toBeGreaterThan(0);
  expect(planOffensive(attack)).toMatchObject({reason:'candidate',action:{kind:'friendlyMove',from:'province_25',to:'province_35'}});
  expect(decideComputerAction(attack)).toEqual({kind:'attack',from:'province_9',to:'province_7'});
  expect(planOffensive({...attack,movePairs:[]}).action).toMatchObject({kind:'attack',from:'province_9',to:'province_7'});
  expect(plannedFirstAttack({...attack,phase:'cards',attackPairs:[],movePairs:[]})).toBeNull();
 });

 it('does not trade a Raid set outside the raid rules, and never in another phase',()=>{
  const view=cardsView([c('S','me',7,['T']),c('T','other',8,['S']),...fill(44)],{hand:RAID_SET,pool:2});
  expect(planCards({...view,cardStage:'trade-v1'}).reason).toBe('keep');
  expect(planCards({...view,phase:'reinforce'}).action).toEqual({kind:'skipCards'});
  expect(planCards({...view,pendingRaid:true}).action).toEqual({kind:'skipCards'});
  expect(planCards({...view,pendingDiscard:true}).action).toEqual({kind:'skipCards'});
 });
});
