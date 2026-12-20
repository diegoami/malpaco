import {describe,expect,it} from 'vitest';
import {malpacoRules,decideComputerAction,decideHardAction} from '../../src/core';
import {planTurn,LOOKAHEAD_PARAMETERS} from '../../src/core/computer-lookahead';
import {planOffensiveLarge} from '../../src/core/computer-campaign-large';
import {planOffensive} from '../../src/core/computer-offensive';
import {planHardAction} from '../../src/core/computer-hard';
import type {ComputerCountry,ComputerStrategicView} from '../../src/core/computer-view';
import type {Action,CardKind} from '../../src/core';

const combat=malpacoRules().combat;
const c=(id:string,owner:string,armies:number,neighbours:string[]):ComputerCountry=>({id,owner,armies,neighbours});

/** Recorded attack-phase positions from standard-v1 self-play on the development cohort (the
 * T186 scan for positions where Standard's offensive planner stops on its work budget),
 * compactly: countries as [id, owner, armies, neighbours], islands as [bonus, provinces],
 * attack pairs as [from, to], province ids without their prefix. */
interface RecordedPosition {c:[string,string,number,string[]][];i:[number,string[]][];a:[string,string][];playerId:string;attacksThisTurn:number;
 drawCount:number;discardCount:number;discardTop:CardKind|null;ownHand:CardKind[];handCounts:Record<string,number>;round:number;turnOrder:string[];
 roundOrder:string[];dominationTarget:number;capturedThisTurn:boolean;ties:'reroll'|'defender';capture:'all'|'choice'}
/** Development seed 16, defender ties, round 16. The single-battle choice is 33 -> 20. */
const RECORDED_CHAIN=`{"c":[["0","seat2",1,["1","2","3","4","5","6"]],["1","seat2",4,["0","2","3","25"]],["2","seat2",9,["0","1","6"]],["3","seat2",3,["0","1"]],["4","seat2",1,["0","5","6","14","38"]],["5","seat2",1,["0","4"]],["6","seat2",8,["0","2","4"]],["7","seat1",2,["10","11","12","45"]],["8","seat1",14,["9","10","12","20","36"]],["9","seat1",1,["8","11","12"]],["10","seat1",1,["7","8","12"]],["11","seat1",1,["7","9","12"]],["12","seat1",1,["7","8","9","10","11"]],["13","seat2",1,["14","15","16","17","18"]],["14","seat2",13,["13","17","38","4"]],["15","seat2",1,["13","16","27"]],["16","seat2",1,["13","15","18"]],["17","seat2",1,["13","14","18","31"]],["18","seat2",1,["13","16","17"]],["19","seat2",1,["22","23","39"]],["20","seat2",3,["21","22","23","8","33"]],["21","seat1",7,["20","23","45"]],["22","seat2",1,["19","20","23"]],["23","seat2",2,["19","20","21","22"]],["24","seat2",1,["26","27","28"]],["25","seat2",1,["28","1"]],["26","seat2",1,["24","27","40"]],["27","seat2",1,["24","26","28","15"]],["28","seat2",1,["24","25","27"]],["29","seat2",1,["30","31","32"]],["30","seat2",1,["29","31"]],["31","seat2",1,["29","30","32","17"]],["32","seat2",1,["29","31","41","43"]],["33","seat1",9,["35","36","20"]],["34","seat1",1,["35","36"]],["35","seat1",1,["33","34","36"]],["36","seat1",1,["33","34","35","8"]],["37","seat2",1,["38","39"]],["38","seat2",1,["37","14","4"]],["39","seat2",1,["37","19"]],["40","seat2",1,["42","26"]],["41","seat2",1,["42","32","43"]],["42","seat2",2,["40","41"]],["43","seat2",53,["44","45","41","32"]],["44","seat2",59,["43","45"]],["45","seat1",52,["43","44","7","21"]]],"i":[[5,["0","1","2","3","4","5","6"]],[5,["7","8","9","10","11","12"]],[6,["13","14","15","16","17","18"]],[5,["19","20","21","22","23"]],[5,["24","25","26","27","28"]],[4,["29","30","31","32"]],[4,["33","34","35","36"]],[3,["37","38","39"]],[3,["40","41","42"]],[3,["43","44","45"]]],"a":[["8","20"],["21","20"],["21","23"],["33","20"],["45","43"],["45","44"]],"playerId":"seat1","attacksThisTurn":0,"drawCount":11,"discardCount":21,"discardTop":"Wild","ownHand":["Shield","Lantern","Anchor"],"handCounts":{"seat1":3,"seat2":5},"round":16,"turnOrder":["seat1","seat2"],"roundOrder":["seat1","seat2"],"dominationTarget":35,"capturedThisTurn":false,"ties":"defender","capture":"choice"}`;
/** Development seed 11, defender ties, round 11: stacks to 62 armies. */
const RECORDED_BIG=`{"c":[["0","seat2",1,["1","2","3","4","5","6"]],["1","seat2",4,["0","2","3","25"]],["2","seat2",9,["0","1","6"]],["3","seat2",3,["0","1"]],["4","seat2",1,["0","5","6","14","38"]],["5","seat2",1,["0","4"]],["6","seat2",8,["0","2","4"]],["7","seat1",1,["10","11","12","45"]],["8","seat1",1,["9","10","12","20","36"]],["9","seat1",1,["8","11","12"]],["10","seat1",2,["7","8","12"]],["11","seat1",1,["7","9","12"]],["12","seat1",1,["7","8","9","10","11"]],["13","seat2",1,["14","15","16","17","18"]],["14","seat2",1,["13","17","38","4"]],["15","seat2",13,["13","16","27"]],["16","seat2",1,["13","15","18"]],["17","seat2",1,["13","14","18","31"]],["18","seat2",1,["13","16","17"]],["19","seat1",8,["22","23","39"]],["20","seat1",3,["21","22","23","8","33"]],["21","seat1",1,["20","23","45"]],["22","seat1",5,["19","20","23"]],["23","seat1",1,["19","20","21","22"]],["24","seat2",1,["26","27","28"]],["25","seat2",1,["28","1"]],["26","seat2",1,["24","27","40"]],["27","seat2",1,["24","26","28","15"]],["28","seat2",1,["24","25","27"]],["29","seat2",1,["30","31","32"]],["30","seat2",1,["29","31"]],["31","seat2",1,["29","30","32","17"]],["32","seat2",1,["29","31","41","43"]],["33","seat1",9,["35","36","20"]],["34","seat1",1,["35","36"]],["35","seat1",1,["33","34","36"]],["36","seat1",1,["33","34","35","8"]],["37","seat1",22,["38","39"]],["38","seat2",15,["37","14","4"]],["39","seat1",1,["37","19"]],["40","seat2",1,["42","26"]],["41","seat2",1,["42","32","43"]],["42","seat2",2,["40","41"]],["43","seat2",59,["44","45","41","32"]],["44","seat2",1,["43","45"]],["45","seat1",62,["43","44","7","21"]]],"i":[[5,["0","1","2","3","4","5","6"]],[5,["7","8","9","10","11","12"]],[6,["13","14","15","16","17","18"]],[5,["19","20","21","22","23"]],[5,["24","25","26","27","28"]],[4,["29","30","31","32"]],[4,["33","34","35","36"]],[3,["37","38","39"]],[3,["40","41","42"]],[3,["43","44","45"]]],"a":[["37","38"],["45","43"],["45","44"]],"playerId":"seat1","attacksThisTurn":0,"drawCount":20,"discardCount":13,"discardTop":"Surge","ownHand":["Shield","Wild"],"handCounts":{"seat1":2,"seat2":5},"round":11,"turnOrder":["seat1","seat2"],"roundOrder":["seat1","seat2"],"dominationTarget":35,"capturedThisTurn":false,"ties":"defender","capture":"choice"}`;
/** Development seed 8, reroll, round 8. */
const RECORDED_MID=`{"c":[["0","seat2",1,["1","2","3","4","5","6"]],["1","seat2",2,["0","2","3","25"]],["2","seat2",1,["0","1","6"]],["3","seat2",1,["0","1"]],["4","seat2",1,["0","5","6","14","38"]],["5","seat2",1,["0","4"]],["6","seat2",2,["0","2","4"]],["7","seat1",1,["10","11","12","45"]],["8","seat1",1,["9","10","12","20","36"]],["9","seat1",1,["8","11","12"]],["10","seat1",1,["7","8","12"]],["11","seat1",1,["7","9","12"]],["12","seat1",1,["7","8","9","10","11"]],["13","seat2",1,["14","15","16","17","18"]],["14","seat2",18,["13","17","38","4"]],["15","seat2",1,["13","16","27"]],["16","seat2",1,["13","15","18"]],["17","seat2",1,["13","14","18","31"]],["18","seat2",1,["13","16","17"]],["19","seat1",1,["22","23","39"]],["20","seat1",1,["21","22","23","8","33"]],["21","seat1",1,["20","23","45"]],["22","seat1",1,["19","20","23"]],["23","seat1",1,["19","20","21","22"]],["24","seat2",1,["26","27","28"]],["25","seat2",1,["28","1"]],["26","seat2",1,["24","27","40"]],["27","seat2",1,["24","26","28","15"]],["28","seat2",1,["24","25","27"]],["29","seat2",1,["30","31","32"]],["30","seat2",1,["29","31"]],["31","seat2",1,["29","30","32","17"]],["32","seat2",41,["29","31","41","43"]],["33","seat1",1,["35","36","20"]],["34","seat1",1,["35","36"]],["35","seat1",1,["33","34","36"]],["36","seat1",1,["33","34","35","8"]],["37","seat2",1,["38","39"]],["38","seat2",1,["37","14","4"]],["39","seat1",1,["37","19"]],["40","seat2",1,["42","26"]],["41","seat2",17,["42","32","43"]],["42","seat2",1,["40","41"]],["43","seat1",14,["44","45","41","32"]],["44","seat1",1,["43","45"]],["45","seat1",1,["43","44","7","21"]]],"i":[[5,["0","1","2","3","4","5","6"]],[5,["7","8","9","10","11","12"]],[6,["13","14","15","16","17","18"]],[5,["19","20","21","22","23"]],[5,["24","25","26","27","28"]],[4,["29","30","31","32"]],[4,["33","34","35","36"]],[3,["37","38","39"]],[3,["40","41","42"]],[3,["43","44","45"]]],"a":[["32","43"],["41","43"]],"playerId":"seat2","attacksThisTurn":0,"drawCount":28,"discardCount":2,"discardTop":"Anchor","ownHand":["Compass","Raid","Shield","Anchor","Raid"],"handCounts":{"seat1":5,"seat2":5},"round":8,"turnOrder":["seat2","seat1"],"roundOrder":["seat2","seat1"],"dominationTarget":35,"capturedThisTurn":false,"ties":"reroll","capture":"choice"}`;
/** Development seed 12, defender ties, round 12: every plan is worth less than stopping. */
const RECORDED_STOP=`{"c":[["0","seat2",1,["1","2","3","4","5","6"]],["1","seat2",4,["0","2","3","25"]],["2","seat2",9,["0","1","6"]],["3","seat2",3,["0","1"]],["4","seat2",1,["0","5","6","14","38"]],["5","seat2",1,["0","4"]],["6","seat2",8,["0","2","4"]],["7","seat1",1,["10","11","12","45"]],["8","seat1",1,["9","10","12","20","36"]],["9","seat1",1,["8","11","12"]],["10","seat1",2,["7","8","12"]],["11","seat1",1,["7","9","12"]],["12","seat1",1,["7","8","9","10","11"]],["13","seat2",13,["14","15","16","17","18"]],["14","seat2",1,["13","17","38","4"]],["15","seat2",1,["13","16","27"]],["16","seat2",1,["13","15","18"]],["17","seat2",1,["13","14","18","31"]],["18","seat2",1,["13","16","17"]],["19","seat1",8,["22","23","39"]],["20","seat1",1,["21","22","23","8","33"]],["21","seat1",7,["20","23","45"]],["22","seat1",5,["19","20","23"]],["23","seat1",1,["19","20","21","22"]],["24","seat2",1,["26","27","28"]],["25","seat2",1,["28","1"]],["26","seat2",1,["24","27","40"]],["27","seat2",1,["24","26","28","15"]],["28","seat2",1,["24","25","27"]],["29","seat2",1,["30","31","32"]],["30","seat2",1,["29","31"]],["31","seat2",1,["29","30","32","17"]],["32","seat2",1,["29","31","41","43"]],["33","seat1",9,["35","36","20"]],["34","seat1",1,["35","36"]],["35","seat1",1,["33","34","36"]],["36","seat1",1,["33","34","35","8"]],["37","seat1",17,["38","39"]],["38","seat2",23,["37","14","4"]],["39","seat1",1,["37","19"]],["40","seat2",1,["42","26"]],["41","seat2",1,["42","32","43"]],["42","seat2",2,["40","41"]],["43","seat2",58,["44","45","41","32"]],["44","seat2",1,["43","45"]],["45","seat1",60,["43","44","7","21"]]],"i":[[5,["0","1","2","3","4","5","6"]],[5,["7","8","9","10","11","12"]],[6,["13","14","15","16","17","18"]],[5,["19","20","21","22","23"]],[5,["24","25","26","27","28"]],[4,["29","30","31","32"]],[4,["33","34","35","36"]],[3,["37","38","39"]],[3,["40","41","42"]],[3,["43","44","45"]]],"a":[["37","38"],["45","43"],["45","44"]],"playerId":"seat1","attacksThisTurn":0,"drawCount":18,"discardCount":14,"discardTop":"Compass","ownHand":["Shield","Wild","Anchor"],"handCounts":{"seat1":3,"seat2":5},"round":12,"turnOrder":["seat1","seat2"],"roundOrder":["seat1","seat2"],"dominationTarget":35,"capturedThisTurn":false,"ties":"defender","capture":"choice"}`;
function recorded(json:string):ComputerStrategicView {
 const r=JSON.parse(json) as RecordedPosition,id=(n:string)=>`province_${n}`;
 const countries=r.c.map(([n,owner,armies,neighbours])=>({id:id(n!),owner,armies,neighbours:neighbours.map(id)}));
 const byId=new Map(countries.map(x=>[x.id,x]));
 return {
  strategy:{islands:r.i.map(([bonus,provinces],k)=>({id:`island_${k}`,bonus,provinces:provinces.map(id)})),
   combat:{...combat,ties:r.ties,capture:r.capture},reinforcementDivisor:3,turnSequence:'reinforcement',turnOrder:r.turnOrder,
   roundOrder:r.roundOrder,round:r.round,roundLimit:null,dominationTarget:r.dominationTarget,capture:null,capturedThisTurn:r.capturedThisTurn},
  playerId:r.playerId,phase:'attack',cardStage:'raid-v1',pendingCapture:false,pendingDiscard:false,pendingRaid:false,
  ownHand:r.ownHand,handCounts:r.handCounts,drawCount:r.drawCount,discardCount:r.discardCount,discardTop:r.discardTop,reinforcementPool:0,
  countries,
  attackPairs:r.a.map(([from,to])=>({kind:'attack' as const,from:id(from),to:id(to)})),
  // Move pairs as computerView lists them: each owned stack of two or more, to each owned neighbour.
  movePairs:countries.filter(x=>x.owner===r.playerId&&x.armies>=2)
   .flatMap(from=>from.neighbours.flatMap(to=>byId.get(to)?.owner===r.playerId?[{kind:'friendlyMove' as const,from:from.id,to}]:[])),
  attacksThisTurn:r.attacksThisTurn,attackBudget:countries.length,
 };
}
const RECORDED=[RECORDED_CHAIN,RECORDED_BIG,RECORDED_MID,RECORDED_STOP].map(recorded);
const short=(a:Extract<Action,{kind:'attack'}>)=>`${a.from.replace('province_','')}->${a.to.replace('province_','')}`;

/** A synthetic board with the product's combat shape. */
function board(countries:ComputerCountry[],overrides:Partial<ComputerStrategicView>={}):ComputerStrategicView {
 const byId=new Map(countries.map(x=>[x.id,x]));
 return {strategy:{islands:[],combat,reinforcementDivisor:3,turnSequence:'reinforcement',turnOrder:['me','other','L'],
   roundOrder:['me','other','L'],round:6,roundLimit:null,dominationTarget:35,capture:null,capturedThisTurn:false},
  playerId:'me',phase:'attack',cardStage:'raid-v1',pendingCapture:false,pendingDiscard:false,pendingRaid:false,
  ownHand:[],handCounts:{},drawCount:20,discardCount:3,discardTop:'Anchor',reinforcementPool:0,countries,
  attackPairs:countries.filter(x=>x.owner==='me'&&x.armies>=2).flatMap(from=>from.neighbours.flatMap(to=>byId.get(to)?.owner!=='me'?[{kind:'attack' as const,from:from.id,to}]:[])),
  movePairs:countries.filter(x=>x.owner==='me'&&x.armies>=2).flatMap(from=>from.neighbours.flatMap(to=>byId.get(to)?.owner==='me'?[{kind:'friendlyMove' as const,from:from.id,to}]:[])),
  attacksThisTurn:0,attackBudget:countries.length,...overrides};
}
const fill=(n:number)=>Array.from({length:n},(_,i)=>c(`L${i}`,'L',3,[]));

describe('whole-turn lookahead (T187, hard-c3)',()=>{
 it('states its budget, and a full tree cannot outgrow it',()=>{
  expect(LOOKAHEAD_PARAMETERS.maxAttacks).toBe(3);
  expect(LOOKAHEAD_PARAMETERS.shortlist).toEqual([4,2,1]);
  // Leaves of a full tree: 4 failed at depth 1, 8 at depth 2, 8 failed and 8 final at depth 3,
  // and the stop board: 29 board evaluations, each one position.
  const full=[4,8,8,8].reduce((n,x)=>n+x,0)+1;
  expect(full).toBeLessThanOrEqual(LOOKAHEAD_PARAMETERS.maxPositions);
 });

 it('on a recorded position where the best first exchange leads to a worse turn, chooses the plan with the higher bound; hard-c2x does not',()=>{
  const view=RECORDED[0]!;
  // Standard's planner gives up on budget here; its single-battle successor (hard-c2x's large
  // planner) opens 33 -> 20, the best first exchange on its own.
  expect(planOffensive(view).reason).toBe('budget');
  expect(planOffensiveLarge(view).action).toMatchObject({kind:'attack',from:'province_33',to:'province_20'});
  const turn=planTurn(view);
  expect(turn.reason).toBe('candidate');
  expect(turn.attacks.map(short)).toEqual(['21->23','23->19','19->39']);
  expect(turn.utility!.lower).toBeGreaterThan(0);
  // Every first attack of the shortlist with the best plan that starts with it. The chosen one
  // has the higher bound; the turn after 33 -> 20 is worth a sixth less.
  const byFirst=new Map(turn.ranked.map(r=>[short(r.attack),r]));
  expect([...byFirst.keys()].sort()).toEqual(['21->20','21->23','33->20','8->20']);
  expect(byFirst.get('33->20')!.plan.map(short)).toEqual(['33->20','21->23','20->22']);
  expect(byFirst.get('33->20')!.lower).toBeGreaterThan(0);
  expect(byFirst.get('33->20')!.lower).toBeLessThan(turn.utility!.lower*5/6);
  expect(turn.utility!.lower).toBe(Math.max(...turn.ranked.map(r=>r.lower)));
  // hard-c3 opens its plan's first battle; hard-c2x the single-battle one.
  expect(decideHardAction(view,'hard-c3')).toEqual({kind:'attack',from:'province_21',to:'province_23'});
  expect(planHardAction(view,'hard-c3')).toMatchObject({reason:'standard',offensive:'lookahead'});
  expect(decideHardAction(view,'hard-c2x')).toEqual({kind:'attack',from:'province_33',to:'province_20'});
 });

 it('plans a chain: a battle is followed from the country it captures',()=>{
  // S (20) takes T1 (3) and the stack that moves in (16) then takes T2 (2), which only T1 reaches.
  const view=board([c('S','me',20,['T1']),c('T1','other',3,['S','T2']),c('T2','other',2,['T1']),...fill(43)]);
  const turn=planTurn(view);
  expect(turn.reason).toBe('candidate');
  expect(turn.attacks).toEqual([{kind:'attack',from:'S',to:'T1'},{kind:'attack',from:'T1',to:'T2'}]);
  expect(turn.utility!.lower).toBeGreaterThan(0);
  expect(turn.campaigns).toBe(2);
 });

 it('charges a battle its casualties from the turn\'s exchanges: a chain that outruns them is not planned (T187 review R1)',()=>{
  // S (20) takes T1 (2) and the stack moves on to T2 (1). One attack action is one exchange, so
  // taking T1 spends at least its two armies: with two exchanges left, none remain for T2,
  // which the plan used to model with an exchange the first battle had already spent.
  const countries=[c('S','me',20,['T1']),c('T1','other',2,['S','T2']),c('T2','other',1,['T1']),...fill(43)];
  const tight=board(countries,{attacksThisTurn:44});
  expect(tight.attackBudget-tight.attacksThisTurn).toBe(2);
  expect(planTurn(tight).attacks).toEqual([{kind:'attack',from:'S',to:'T1'}]);
  // The same chain with exchanges to spare is still planned whole.
  expect(planTurn(board(countries)).attacks).toEqual([{kind:'attack',from:'S',to:'T1'},{kind:'attack',from:'T1',to:'T2'}]);
 });

 it('keeps a capture that reaches the domination target as the win, and searches no further (T187 review R2)',()=>{
  // The attacker holds 34 of 46 countries, the target is 35: taking T1 wins. T2 behind it is a
  // 3-army country the planner used to add, so that a failed second battle dropped the win.
  const own=Array.from({length:33},(_,i)=>c(`M${i}`,'me',1,[]));
  const view=board([c('S','me',20,['T1']),c('T1','other',1,['S','T2']),c('T2','other',3,['T1']),...own,...fill(10)]);
  expect(view.countries.length).toBe(46);
  const turn=planTurn(view);
  expect(turn.attacks).toEqual([{kind:'attack',from:'S',to:'T1'}]);
  // The chance of the win is the capture's: a 20-army stack takes a 1-army country almost surely.
  expect(turn.winningChance!.lower).toBeGreaterThan(0.999*turn.winningChance!.scale);
 });

 it('stops when no plan is worth more than stopping, where the script and the single-battle planner would act',()=>{
  const view=RECORDED[3]!;
  expect(planOffensive(view).reason).toBe('budget');
  expect(decideComputerAction(view)).toMatchObject({kind:'attack'});
  const turn=planTurn(view);
  expect(turn.reason).toBe('stop');
  expect(turn.attacks).toEqual([]);
  expect(turn.action?.kind).not.toBe('attack');
  expect(turn.ranked.map(r=>short(r.attack))).toEqual(['45->44','45->43']);
  for(const r of turn.ranked){expect(r.lower).toBeLessThanOrEqual(0);expect(r.winning).toBe(0);}
 });

 it('works within its declared budget on every recorded view',()=>{
  for(const view of RECORDED){
   const turn=planTurn(view);
   expect(turn.positions).toBeGreaterThan(0);
   expect(turn.positions).toBeLessThanOrEqual(LOOKAHEAD_PARAMETERS.maxPositions);
   expect(turn.modelCells).toBeLessThanOrEqual(LOOKAHEAD_PARAMETERS.modelCellBudget);
  }
 });

 it('gives the same decision when hidden hands, the draw pile or the RNG snapshot change',()=>{
  const view=RECORDED[0]!;
  const baseline=planTurn(view);
  // What other seats hold is hidden: only the counts are public, and the plan does not read them.
  for(const handCounts of [{},{seat1:0,seat2:0},{seat1:5,seat2:5},{seat1:3,seat2:2,x:4}]){
   expect(planTurn({...view,handCounts})).toEqual(baseline);
  }
  // The draw pile's order and content are hidden; its size is public and one public fact is
  // used (a capture earns a card while cards remain), so sizes are varied within that fact.
  for(const drawCount of [1,11,39])for(const discardCount of [1,21,39])for(const discardTop of [null,'Anchor','Shield','Squall'] as const){
   expect(planTurn({...view,drawCount,discardCount,discardTop})).toEqual(baseline);
  }
  // No stream may reach the policy: a view whose stream and hidden-pile fields throw if read
  // decides the same, twice.
  const guarded={...view,ownHand:[...view.ownHand]};
  for(const field of ['rng','computerRngs','cards','seed','drawPile','hands'])Object.defineProperty(guarded,field,{get(){throw Error(`${field} read`);},configurable:true});
  expect(planTurn(guarded)).toEqual(baseline);
  expect(planTurn(guarded)).toEqual(planTurn(guarded));
 });

 it('plans nothing outside a free attack phase, or without a stronger stack to attack with',()=>{
  const view=RECORDED[0]!;
  expect(planTurn({...view,phase:'reinforce'})).toMatchObject({reason:'phase',action:null,positions:0});
  expect(planTurn({...view,pendingRaid:true}).reason).toBe('phase');
  expect(planTurn({...view,pendingDiscard:true}).reason).toBe('phase');
  expect(planTurn({...view,pendingCapture:true}).reason).toBe('phase');
  expect(planTurn({...view,attacksThisTurn:view.attackBudget}).reason).toBe('phase');
  const even=board([c('S','me',5,['T']),c('T','other',5,['S']),...fill(44)]);
  expect(planTurn(even)).toMatchObject({reason:'phase',action:null,positions:0});
 });
});
