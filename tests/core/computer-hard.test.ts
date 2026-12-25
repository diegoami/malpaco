import {describe,expect,it} from 'vitest';
import {createGame,decideComputerAction,decideTacticalAction,defaultOptions,malpacoRules} from '../../src/core';
import {planOffensive} from '../../src/core/computer-offensive';
import {planOffensiveLarge} from '../../src/core/computer-campaign-large';
import {computerView} from '../../src/core/computer-view';
import {findLeader} from '../../src/core/computer-leader';
import {decideHardAction,planHardAction,HARD_PARAMETERS,LEADER_ATTACK_ODDS} from '../../src/core/computer-hard';
import {findThreats,THREAT_TOLERANCE} from '../../src/core/computer-threat';
import {CAPTURE_RISK_SCALE} from '../../src/core/computer-risk';
import type {ComputerCountry,ComputerStrategicView} from '../../src/core/computer-view';
import type {Action} from '../../src/core/types';
import type {CardKind} from '../../src/core/cards';

const combat=malpacoRules().combat;
/** A synthetic public view with the product's combat shape; adjacency is symmetric by construction. */
function view(countries:ComputerCountry[],overrides:Partial<ComputerStrategicView>={}):ComputerStrategicView {
 return {
  strategy:{islands:[],combat,reinforcementDivisor:3,turnSequence:'reinforcement',turnOrder:['me','other','L'],
   roundOrder:['me','other','L'],round:6,roundLimit:null,dominationTarget:35,capture:null,capturedThisTurn:false},
  playerId:'me',phase:'attack',cardStage:'raid-v1',pendingCapture:false,pendingDiscard:false,pendingRaid:false,
  ownHand:[],handCounts:{},drawCount:20,discardCount:3,discardTop:'Anchor',reinforcementPool:0,
  countries,attackPairs:[],movePairs:[],attacksThisTurn:0,attackBudget:countries.length,...overrides,
 };
}
const c=(id:string,owner:string,armies:number,neighbours:string[]):ComputerCountry=>({id,owner,armies,neighbours});
/** Fill attackPairs/movePairs from the board exactly as computerView does: the mover's legal
 * pairs only (legalAttacks and friendlySources list the active player's). */
function pairs(built:ComputerStrategicView):ComputerStrategicView {
 const byId=new Map(built.countries.map(x=>[x.id,x]));
 const mine=built.countries.filter(from=>from.owner===built.playerId);
 const attackPairs=mine.flatMap(from=>from.neighbours.flatMap(to=>{
  const target=byId.get(to)!;
  return target.owner!==from.owner&&from.armies>target.armies?[{kind:'attack' as const,from:from.id,to}]:[];
 }));
 const movePairs=mine.flatMap(from=>from.neighbours.flatMap(to=>{
  const target=byId.get(to)!;
  return target.owner===from.owner&&target.id!==from.id?[{kind:'friendlyMove' as const,from:from.id,to}]:[];
 }));
 return {...built,attackPairs,movePairs};
}
/** The leader-attack witness: L runs away with 30 of 46; Standard captures s, hard-c1 attacks the leader. */
function leaderWitness():ComputerStrategicView {
 return pairs(view([
  c('A','me',20,['LC']),c('LC','L',6,['A']),
  c('B','me',12,['s']),c('s','other',1,['B']),
  ...Array.from({length:8},(_,i)=>c(`m${i}`,'me',12,[`L${i}`])),
  ...Array.from({length:30},(_,i)=>c(`L${i}`,'L',3,[i===0?'A':`m${(i-1+8)%8}`])),
  ...Array.from({length:6},(_,i)=>c(`o${i}`,'other',3,[`L${8+i}`])),
 ]));
}
/** The ninth-stack threat witness: Standard keeps only eight enemy sources, the ninth borders V. */
function ninthStackWitness():ComputerStrategicView {
 return pairs(view([
  ...Array.from({length:8},(_,i)=>c(`T${i}`,'me',20,[`E${i}`])),
  ...Array.from({length:8},(_,i)=>c(`E${i}`,'other',12,[`T${i}`])),
  c('V','me',1,['E8']),c('E8','other',3,['V']),
  ...Array.from({length:9},(_,i)=>c(`m${i}`,'me',4,[i===0?'T0':`m${i-1}`])),
  ...Array.from({length:20},(_,i)=>c(`L${i}`,'L',3,[])),
 ],{phase:'reinforce',reinforcementPool:5}));
}

describe('hard-c1: leader check and threat response (T185)',()=>{
 it('attacks a leader Standard ignores, with odds above the floor',()=>{
  const witness=leaderWitness();
  const standard=decideTacticalAction(witness);
  expect(standard).toEqual({kind:'attack',from:'B',to:'s'});
  const hard=decideHardAction(witness);
  expect(hard).toEqual({kind:'attack',from:'A',to:'LC'});
  expect(witness.countries.find(x=>x.id==='LC')!.owner).toBe('L');
 });

 it('reinforces the threatened country Standard misses (the ninth enemy stack)',()=>{
  const witness=ninthStackWitness();
  expect(decideTacticalAction(witness)).toEqual({kind:'reinforce',province:'T0',amount:5});
  expect(decideHardAction(witness)).toEqual({kind:'reinforce',province:'V',amount:5});
 });

 it('answers the worst threat first: the bigger stack\'s victim gets the pool',()=>{
  const witness=pairs(view([
   ...Array.from({length:8},(_,i)=>c(`T${i}`,'me',20,[`E${i}`])),
   ...Array.from({length:8},(_,i)=>c(`E${i}`,'other',12,[`T${i}`])),
   c('V1','me',1,['W1']),c('W1','other',16,['V1','V2']),
   c('V2','me',1,['W1']),c('W0','me',2,['W2']),c('W2','other',8,['W0']),
   ...Array.from({length:9},(_,i)=>c(`m${i}`,'me',4,[i===0?'T0':`m${i-1}`])),
   ...Array.from({length:20},(_,i)=>c(`L${i}`,'L',3,[])),
  ],{phase:'reinforce',reinforcementPool:5}));
  expect(decideHardAction(witness)).toEqual({kind:'reinforce',province:'V1',amount:5});
 });

 it('attacks a massed border stack when the odds favour it, where Standard takes the cheap capture first',()=>{
  // The 12-stack can take T almost surely. Behind it stands an 80-stack, so the capture would be
  // exposed to a retake: Standard's planner rates it below the cheap capture B -> s and takes
  // that first. The candidate answers the threat first: S 60 against the stack is far above the
  // odds floor. (A faithful view lists only the mover's attack pairs; the first version of this
  // witness also listed the enemy's, which made Standard's planner bail out - fixed in pairs().)
  const witness=pairs(view([
   c('T','me',2,['e','S']),c('e','other',12,['T','S','f']),c('f','other',80,['e']),c('S','me',60,['e','T']),
   c('B','me',6,['s']),c('s','other2',1,['B']),
   ...Array.from({length:40},(_,i)=>c(`L${i}`,'L',3,[])),
  ]));
  expect(findThreats(witness)[0]).toMatchObject({country:'T',enemy:'e'});
  expect(decideTacticalAction(witness)).toEqual({kind:'attack',from:'B',to:'s'});
  expect(decideHardAction(witness)).toEqual({kind:'attack',from:'S',to:'e'});
  expect(planHardAction(witness).reason).toBe('threat-attack');
 });

 it('never moves armies for a threat: the turn\'s one transfer is Standard\'s own, not the threat response\'s',()=>{
  // The 6-stack threatens T and no attack answers it; S is an interior stack next to T, so the
  // transfer S -> T would answer it. Standard's movement planner makes that transfer itself.
  // The threat response has two answers, reinforcing and attacking: a transfer of its own,
  // bounded to the turns Standard would otherwise end, fired three times in 17 325 arena
  // decisions (T185 review R1), so it was removed and the candidate returns Standard's move.
  const witness=pairs(view([
   c('T','me',2,['e','S']),c('e','other',6,['T']),c('S','me',9,['T']),
   ...Array.from({length:42},(_,i)=>c(`L${i}`,'L',3,[])),
  ]));
  const standard=decideTacticalAction(witness);
  expect(standard).toMatchObject({kind:'friendlyMove',from:'S',to:'T'});
  expect(decideHardAction(witness)).toEqual(standard);
  expect(planHardAction(witness)).toMatchObject({reason:'standard',threat:{country:'T',enemy:'e'}});
 });

 it('returns Standard\'s action exactly when no leader and no threat exist',()=>{
  const witness=pairs(view([
   c('A','me',3,['s']),c('s','other',1,['A']),
   ...Array.from({length:30},(_,i)=>c(`L${i}`,'L',3,[])),
   ...Array.from({length:12},(_,i)=>c(`o${i}`,'other',3,[`L${i}`])),
  ]));
  const standard=decideTacticalAction(witness);
  expect(standard).toEqual({kind:'attack',from:'A',to:'s'});
  expect(decideHardAction(witness)).toEqual(standard);
 });

 it('raids the leader\'s largest adjacent country where Standard raids the largest enemy',()=>{
  const witness=pairs(view([
   c('LA','L',5,['mine']),c('mine','me',4,['LA']),c('X','other',9,['mine']),
   ...Array.from({length:44},(_,i)=>c(`L${i}`,'L',3,[])),
  ],{phase:'cards',pendingRaid:true}));
  expect(decideTacticalAction(witness)).toEqual({kind:'raidTarget',province:'X'});
  expect(decideHardAction(witness)).toEqual({kind:'raidTarget',province:'LA'});
 });

 it('reads no seat kinds: a human leader and a computer leader give the same real projection and decision',()=>{
  // Two real games that differ only in the leader seat's controller kind, in the attack phase
  // with the leader on 30 countries. The projection copies no controller flag, so the chooser
  // cannot treat a human leader differently from a computer one.
  const made=createGame({...defaultOptions(),seed:5,seats:[{kind:'computer'},{kind:'human'},{kind:'human'}],computerStrengths:['Standard']});
  if(!made.ok)throw Error(made.errors.join('; '));
  const human=structuredClone(made.state),me=human.players[0]!.id,leader=human.players[1]!.id;
  for(const province of human.map.provinces.slice(0,30))human.ownerOf[province.id]=leader;
  for(const province of human.map.provinces.slice(30))human.ownerOf[province.id]=me;
  human.phase='attack';human.reinforcementPool=0;
  const computer={...human,players:human.players.map((p,i)=>i===1?{...p,kind:'computer' as const}:p)};
  const a=computerView(human),b=computerView(computer);
  expect(a.phase).toBe('attack');
  expect(a).toEqual(b);
  expect(JSON.stringify([a,b])).not.toMatch(/"kind":"(human|computer)"/);
  expect(findLeader(a)).toEqual({id:leader,countries:30});
  expect(decideHardAction(a)).toEqual(decideHardAction(b));
  expect(decideHardAction(a)).not.toBeNull();
 });

 it('resolves a pending discard before answering any threat: no other command is legal',()=>{
  // Attack phase, a discard pending (a capture drew into a full hand - the shape the arena hit)
  // and an answer well above the odds floor available: S 24 against e 4 (23/27). Without the
  // guard the candidate answers the threat with that attack, which the engine refuses while a
  // discard is pending ("choose a discard before drawing") - the defect that produced 11 error
  // games in the first development run.
  const witness=pairs(view([
   c('T','me',2,['e','S']),c('e','other',4,['T','S']),c('S','me',24,['e','T']),
   ...Array.from({length:42},(_,i)=>c(`L${i}`,'L',3,[])),
  ],{phase:'attack',pendingDiscard:true,ownHand:['Anchor','Compass','Lantern','Anchor','Wild','Compass']}));
  expect(decideTacticalAction(witness)).toEqual({kind:'discardCard',handIndex:0});
  expect(decideHardAction(witness)).toEqual({kind:'discardCard',handIndex:0});
  expect(planHardAction(witness).reason).toBe('pending');
 });

 it('keeps its parameters inside the bounded-odds vocabulary and the design\'s leader numbers',()=>{
  expect(HARD_PARAMETERS.leaderCountries).toBe(28);
  expect(HARD_PARAMETERS.leaderAdjusted).toBe(22);
  expect(HARD_PARAMETERS.leaderRatio).toBe(1.5);
  expect(THREAT_TOLERANCE).toBe(CAPTURE_RISK_SCALE/2);
  expect(LEADER_ATTACK_ODDS).toBeGreaterThan(THREAT_TOLERANCE);
  expect(HARD_PARAMETERS.threatAttackOdds).toBeGreaterThanOrEqual(LEADER_ATTACK_ODDS);
 });
});


/** A recorded attack-phase position from development play (standard-v1 against standard-v1,
 * development cohort), compactly: countries as [id, owner, armies, neighbours], islands as
 * [bonus, provinces], attack pairs as [from, to], province ids without their prefix. */
interface RecordedPosition {
 c:[string,string,number,string[]][];i:[number,string[]][];a:[string,string][];playerId:string;attacksThisTurn:number;
 drawCount:number;discardCount:number;discardTop:CardKind|null;ownHand:CardKind[];handCounts:Record<string,number>;
 round:number;turnOrder:string[];roundOrder:string[];dominationTarget:number|null;capturedThisTurn:boolean;
 ties:'reroll'|'defender';capture:'all'|'choice';
}
/** Development seed 16, defender ties, round 16: stacks to 59 armies. Standard's planner stops on
 * its cell budget (845 706 cells) and the script attacks 21 -> 23. */
const RECORDED_RANKED=`{"c":[["0","seat2",1,["1","2","3","4","5","6"]],["1","seat2",4,["0","2","3","25"]],["2","seat2",9,["0","1","6"]],["3","seat2",3,["0","1"]],["4","seat2",1,["0","5","6","14","38"]],["5","seat2",1,["0","4"]],["6","seat2",8,["0","2","4"]],["7","seat1",2,["10","11","12","45"]],["8","seat1",14,["9","10","12","20","36"]],["9","seat1",1,["8","11","12"]],["10","seat1",1,["7","8","12"]],["11","seat1",1,["7","9","12"]],["12","seat1",1,["7","8","9","10","11"]],["13","seat2",1,["14","15","16","17","18"]],["14","seat2",13,["13","17","38","4"]],["15","seat2",1,["13","16","27"]],["16","seat2",1,["13","15","18"]],["17","seat2",1,["13","14","18","31"]],["18","seat2",1,["13","16","17"]],["19","seat2",1,["22","23","39"]],["20","seat2",3,["21","22","23","8","33"]],["21","seat1",7,["20","23","45"]],["22","seat2",1,["19","20","23"]],["23","seat2",2,["19","20","21","22"]],["24","seat2",1,["26","27","28"]],["25","seat2",1,["28","1"]],["26","seat2",1,["24","27","40"]],["27","seat2",1,["24","26","28","15"]],["28","seat2",1,["24","25","27"]],["29","seat2",1,["30","31","32"]],["30","seat2",1,["29","31"]],["31","seat2",1,["29","30","32","17"]],["32","seat2",1,["29","31","41","43"]],["33","seat1",9,["35","36","20"]],["34","seat1",1,["35","36"]],["35","seat1",1,["33","34","36"]],["36","seat1",1,["33","34","35","8"]],["37","seat2",1,["38","39"]],["38","seat2",1,["37","14","4"]],["39","seat2",1,["37","19"]],["40","seat2",1,["42","26"]],["41","seat2",1,["42","32","43"]],["42","seat2",2,["40","41"]],["43","seat2",53,["44","45","41","32"]],["44","seat2",59,["43","45"]],["45","seat1",52,["43","44","7","21"]]],"i":[[5,["0","1","2","3","4","5","6"]],[5,["7","8","9","10","11","12"]],[6,["13","14","15","16","17","18"]],[5,["19","20","21","22","23"]],[5,["24","25","26","27","28"]],[4,["29","30","31","32"]],[4,["33","34","35","36"]],[3,["37","38","39"]],[3,["40","41","42"]],[3,["43","44","45"]]],"a":[["8","20"],["21","20"],["21","23"],["33","20"],["45","43"],["45","44"]],"playerId":"seat1","attacksThisTurn":0,"drawCount":11,"discardCount":21,"discardTop":"Wild","ownHand":["Shield","Lantern","Anchor"],"handCounts":{"seat1":3,"seat2":5},"round":16,"turnOrder":["seat1","seat2"],"roundOrder":["seat1","seat2"],"dominationTarget":35,"capturedThisTurn":false,"ties":"defender","capture":"choice"}`;
/** Development seed 2, defender ties, round 2: stacks to 17 armies. Standard's planner stops on
 * its budget (the move-in planning needs position headroom it no longer has) and the script
 * attacks 17 -> 14. */
const RECORDED_STOP=`{"c":[["0","seat2",2,["3","5","6","17"]],["1","seat1",1,["3","33","21"]],["2","seat1",1,["3","4","6"]],["3","seat1",2,["0","1","2","6"]],["4","seat2",1,["2","5","6"]],["5","seat2",1,["0","4","6"]],["6","seat2",1,["0","2","3","4","5"]],["7","seat2",2,["8","9","11","12","39"]],["8","seat2",3,["7","10","12","13"]],["9","seat2",1,["7","11","29"]],["10","seat2",3,["8","12","13"]],["11","seat2",3,["7","9","12","35"]],["12","seat1",3,["7","8","10","11"]],["13","seat2",1,["8","10"]],["14","seat2",1,["17","18","19"]],["15","seat1",1,["16","18","42","41"]],["16","seat2",1,["15","18","19"]],["17","seat1",17,["14","18","31","0"]],["18","seat2",1,["14","15","16","17","19"]],["19","seat2",1,["14","16","18"]],["20","seat2",2,["21","22","23","24"]],["21","seat2",1,["20","23","24","33","1"]],["22","seat1",3,["20","24"]],["23","seat2",1,["20","21"]],["24","seat1",3,["20","21","22"]],["25","seat1",5,["28","29","35"]],["26","seat1",1,["27","28"]],["27","seat1",1,["26","28","29","45"]],["28","seat1",1,["25","26","27","29"]],["29","seat1",1,["25","27","28","9"]],["30","seat1",1,["31","32"]],["31","seat1",1,["30","32","33","17"]],["32","seat1",2,["30","31"]],["33","seat1",2,["31","21","1"]],["34","seat1",1,["35","36","37"]],["35","seat1",4,["34","37","11","25"]],["36","seat1",2,["34","37"]],["37","seat1",2,["34","35","36"]],["38","seat2",1,["39","40","41"]],["39","seat2",14,["38","41","7","42"]],["40","seat2",1,["38","41"]],["41","seat2",1,["38","39","40","15"]],["42","seat2",1,["45","15","39"]],["43","seat1",2,["44"]],["44","seat1",3,["43","45"]],["45","seat2",1,["42","44","27"]]],"i":[[5,["0","1","2","3","4","5","6"]],[6,["7","8","9","10","11","12","13"]],[5,["14","15","16","17","18","19"]],[3,["20","21","22","23","24"]],[5,["25","26","27","28","29"]],[4,["30","31","32","33"]],[3,["34","35","36","37"]],[4,["38","39","40","41"]],[4,["42","43","44","45"]]],"a":[["3","0"],["3","6"],["12","7"],["12","8"],["12","10"],["12","11"],["17","14"],["17","18"],["17","0"],["22","20"],["24","20"],["24","21"],["33","21"],["35","11"],["44","45"]],"playerId":"seat1","attacksThisTurn":2,"drawCount":38,"discardCount":0,"discardTop":null,"ownHand":["Anchor"],"handCounts":{"seat1":1,"seat2":1},"round":2,"turnOrder":["seat1","seat2"],"roundOrder":["seat2","seat1"],"dominationTarget":35,"capturedThisTurn":true,"ties":"defender","capture":"choice"}`;
/** Development seed 0, reroll, round 2, the script's own move (reserveTransfer) where the
 * offensive planner has nothing to plan: Standard's movement planner moves other armies. */
const RECORDED_MOVEMENT=`{"c":[["0","seat2",1,["3","5","6","17"]],["1","seat1",1,["3","33","21"]],["2","seat1",1,["3","4","6"]],["3","seat1",1,["0","1","2","6"]],["4","seat2",1,["2","5","6"]],["5","seat2",1,["0","4","6"]],["6","seat2",1,["0","2","3","4","5"]],["7","seat2",1,["8","9","11","12","39"]],["8","seat2",1,["7","10","12","13"]],["9","seat2",1,["7","11","29"]],["10","seat2",2,["8","12","13"]],["11","seat2",1,["7","9","12","35"]],["12","seat2",1,["7","8","10","11"]],["13","seat2",1,["8","10"]],["14","seat2",2,["17","18","19"]],["15","seat2",1,["16","18","42","41"]],["16","seat2",1,["15","18","19"]],["17","seat2",1,["14","18","31","0"]],["18","seat2",1,["14","15","16","17","19"]],["19","seat2",1,["14","16","18"]],["20","seat2",1,["21","22","23","24"]],["21","seat2",1,["20","23","24","33","1"]],["22","seat1",1,["20","24"]],["23","seat1",1,["20","21"]],["24","seat1",3,["20","21","22"]],["25","seat1",1,["28","29","35"]],["26","seat1",1,["27","28"]],["27","seat1",2,["26","28","29","45"]],["28","seat1",1,["25","26","27","29"]],["29","seat1",1,["25","27","28","9"]],["30","seat2",2,["31","32"]],["31","seat2",7,["30","32","33","17"]],["32","seat2",1,["30","31"]],["33","seat2",1,["31","21","1"]],["34","seat2",1,["35","36","37"]],["35","seat1",1,["34","37","11","25"]],["36","seat1",2,["34","37"]],["37","seat2",1,["34","35","36"]],["38","seat2",1,["39","40","41"]],["39","seat2",3,["38","41","7","42"]],["40","seat2",1,["38","41"]],["41","seat2",2,["38","39","40","15"]],["42","seat2",1,["45","15","39"]],["43","seat1",2,["44"]],["44","seat1",1,["43","45"]],["45","seat2",1,["42","44","27"]]],"i":[[5,["0","1","2","3","4","5","6"]],[6,["7","8","9","10","11","12","13"]],[5,["14","15","16","17","18","19"]],[3,["20","21","22","23","24"]],[5,["25","26","27","28","29"]],[4,["30","31","32","33"]],[3,["34","35","36","37"]],[4,["38","39","40","41"]],[4,["42","43","44","45"]]],"a":[],"playerId":"seat2","attacksThisTurn":22,"drawCount":38,"discardCount":0,"discardTop":null,"ownHand":["Compass"],"handCounts":{"seat1":1,"seat2":1},"round":2,"turnOrder":["seat2","seat1"],"roundOrder":["seat2","seat1"],"dominationTarget":35,"capturedThisTurn":true,"ties":"reroll","capture":"choice"}`;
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
  attacksThisTurn:r.attacksThisTurn,attackBudget:r.c.length,
 };
}

describe('hard-c2 and hard-c2x (T186): every attack planned, and card timing',()=>{
 it('on a recorded big-stack position where Standard gives up on budget, hard-c2x ranks the campaigns and attacks elsewhere',()=>{
  const view=recorded(RECORDED_RANKED);
  // Standard gives up: the planner stops on its work budget and the frozen script's attack plays.
  expect(planOffensive(view)).toMatchObject({reason:'budget',action:null,modelCells:845706,positions:52});
  expect(decideTacticalAction(view)).toEqual({kind:'attack',from:'province_21',to:'province_23'});
  // The large planner ranks the same shortlist: a different attack, with its expected gain.
  const large=planOffensiveLarge(view);
  expect(large).toMatchObject({reason:'candidate',action:{kind:'attack',from:'province_33',to:'province_20'},positions:28});
  expect(large.utility!.lower).toBeGreaterThan(0);
  expect(view.attackPairs).toContainEqual(large.action);
  // hard-c2x makes that attack; hard-c2 and hard-c1 make Standard's.
  const c2x=planHardAction(view,'hard-c2x');
  expect(c2x).toMatchObject({reason:'standard',offensive:'large',action:{kind:'attack',from:'province_33',to:'province_20'}});
  expect(planHardAction(view,'hard-c2').action).toEqual({kind:'attack',from:'province_21',to:'province_23'});
  expect(decideHardAction(view)).toEqual(decideTacticalAction(view));
  expect(planHardAction(view,'hard-c2x')).toEqual(c2x);
 });

 it('on a recorded position where Standard gives up, hard-c2x can stop instead: a reasoned stop',()=>{
  const view=recorded(RECORDED_STOP);
  expect(planOffensive(view)).toMatchObject({reason:'budget',action:null});
  expect(decideTacticalAction(view)).toEqual({kind:'attack',from:'province_17',to:'province_14'});
  const large=planOffensiveLarge(view);
  expect(large).toMatchObject({reason:'stop',action:{kind:'friendlyMove',from:'province_25',to:'province_35',amount:4}});
  expect(planHardAction(view,'hard-c2x')).toMatchObject({reason:'standard',offensive:'large',
   action:{kind:'friendlyMove',from:'province_25',to:'province_35',amount:4}});
  expect(planHardAction(view,'hard-c2').action).toEqual({kind:'attack',from:'province_17',to:'province_14'});
 });

 it('where Standard\'s planner decides, hard-c2x is Standard, decision for decision',()=>{
  // No coverage without a budget stop: on every earlier witness board of this file the offensive
  // step is Standard's own, so hard-c2x and hard-c1 return the same action as Standard's layers.
  for(const build of [leaderWitness,ninthStackWitness])for(const phase of ['attack','reinforce'] as const){
   const view={...build(),phase,reinforcementPool:phase==='reinforce'?5:0};
   expect(planOffensive(view).reason).not.toBe('budget');
   expect(decideHardAction(view,'hard-c2x')).toEqual(decideHardAction(view,'hard-c1'));
  }
 });

 it('keeps Standard\'s movement step: where the movement planner overrides the script\'s move, hard-c2x is Standard',()=>{
  // Nothing to plan here (no bigger-stack attack), so coverage is not consulted. The script
  // would move province_31 -> province_33; Standard's composition lets its movement planner
  // choose instead. A composition that returned the script's action would fail this witness.
  const view=recorded(RECORDED_MOVEMENT);
  expect(planOffensive(view)).toMatchObject({reason:'phase',action:null});
  expect(decideComputerAction(view)).toEqual({kind:'friendlyMove',from:'province_31',to:'province_33'});
  expect(decideTacticalAction(view)).toEqual({kind:'friendlyMove',from:'province_39',to:'province_7',amount:2});
  expect(planHardAction(view,'hard-c2x')).toMatchObject({reason:'standard',offensive:'script',
   action:{kind:'friendlyMove',from:'province_39',to:'province_7',amount:2}});
  expect(decideHardAction(view,'hard-c2x')).toEqual(decideTacticalAction(view));
 });

 it('hard-c2 plans its cards; hard-c1 keeps the script\'s timing',()=>{
  const base=leaderWitness();
  const cards:ComputerStrategicView={...base,phase:'cards',attackPairs:[],reinforcementPool:3,ownHand:['Surge','Surge','Surge'],handCounts:{me:3}};
  // Nothing needs the doubled pool, the turn is small and the hand is short: hard-c2 keeps the set.
  expect(decideComputerAction(cards)).toEqual({kind:'tradeCards',handIndices:[0,1,2]});
  expect(planHardAction(cards,'hard-c1').action).toEqual({kind:'tradeCards',handIndices:[0,1,2]});
  expect(planHardAction(cards,'hard-c2')).toMatchObject({reason:'cards-plan',cardPlan:'keep',action:{kind:'skipCards'}});
  expect(planHardAction(cards,'hard-c2x').action).toEqual({kind:'skipCards'});
  // A pending raid lands where the card plan says: no raid of the plan is worth a set on this
  // board, so T185's leader rule names the target, the leader's largest adjacent country.
  const pending:ComputerStrategicView={...base,phase:'cards',attackPairs:[],pendingRaid:true};
  expect(planHardAction(pending,'hard-c2')).toMatchObject({reason:'cards-plan',action:{kind:'raidTarget',province:'LC'}});
  expect(decideHardAction(pending,'hard-c2')).toEqual(decideHardAction(pending,'hard-c1'));
 });
});
