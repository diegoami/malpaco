import {describe,expect,it} from 'vitest';
import {createGame,decideTacticalAction,defaultOptions,malpacoRules} from '../../src/core';
import {computerView} from '../../src/core/computer-view';
import {findLeader} from '../../src/core/computer-leader';
import {decideHardAction,planHardAction,HARD_PARAMETERS,LEADER_ATTACK_ODDS} from '../../src/core/computer-hard';
import {findThreats,THREAT_TOLERANCE} from '../../src/core/computer-threat';
import {CAPTURE_RISK_SCALE} from '../../src/core/computer-risk';
import type {ComputerCountry,ComputerStrategicView} from '../../src/core/computer-view';
import type {Action} from '../../src/core/types';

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
