import {describe,expect,it} from 'vitest';
import {decideTacticalAction,malpacoRules} from '../../src/core';
import {decideHardAction,HARD_PARAMETERS,LEADER_ATTACK_ODDS} from '../../src/core/computer-hard';
import {THREAT_TOLERANCE} from '../../src/core/computer-threat';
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
/** Fill attackPairs/movePairs from the board exactly as computerView does (all legal pairs). */
function pairs(built:ComputerStrategicView):ComputerStrategicView {
 const byId=new Map(built.countries.map(x=>[x.id,x]));
 const attackPairs=built.countries.flatMap(from=>from.neighbours.flatMap(to=>{
  const target=byId.get(to)!;
  return target.owner!==from.owner&&from.armies>target.armies?[{kind:'attack' as const,from:from.id,to}]:[];
 }));
 const movePairs=built.countries.flatMap(from=>from.neighbours.flatMap(to=>{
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

 it('attacks a massed border stack when the odds favour it, where Standard raids the small front',()=>{
  const witness=pairs(view([
   c('T','me',2,['e']),c('e','other',4,['T','S']),c('S','me',24,['e']),
   c('B','me',3,['s']),c('s','other',1,['B']),
   ...Array.from({length:40},(_,i)=>c(`L${i}`,'L',3,[])),
  ]));
  expect(decideTacticalAction(witness)).toEqual({kind:'attack',from:'B',to:'s'});
  expect(decideHardAction(witness)).toEqual({kind:'attack',from:'S',to:'e'});
 });

 it('moves toward the threatened country when no attack or placement can answer',()=>{
  const witness=pairs(view([
   c('T','me',2,['e']),c('e','other',12,['T','S']),c('S','me',9,['T']),
   ...Array.from({length:42},(_,i)=>c(`L${i}`,'L',3,[])),
  ],{phase:'redeploy'}));
  expect(decideTacticalAction(witness)).toEqual({kind:'endTurn'});
  expect(decideHardAction(witness)).toEqual({kind:'friendlyMove',from:'S',to:'T'});
 });

 it('does not pause its offence for a threat it cannot answer: Standard\'s attack stands',()=>{
  // The 16-stack is a threat, but the only answer (S 6 -> e) is below the attack odds floor.
  // The candidate keeps Standard's own attack instead of spending the turn on a transfer.
  const witness=pairs(view([
   c('T','me',2,['e']),c('e','other',16,['T','S']),c('S','me',6,['e']),
   c('B','me',12,['s']),c('s','other',1,['B']),
   ...Array.from({length:40},(_,i)=>c(`L${i}`,'L',3,[])),
  ]));
  const standard=decideTacticalAction(witness);
  expect(standard).toEqual({kind:'attack',from:'B',to:'s'});
  expect(decideHardAction(witness)).toEqual(standard);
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

 it('judges a human leader and a computer leader identically: the public view has no seat kinds',()=>{
  const witness=leaderWitness();
  for(const country of witness.countries)expect(Object.keys(country).sort()).toEqual(['armies','id','neighbours','owner']);
  // The chooser receives no controller flags, so the decision cannot depend on the leader's kind.
  expect(decideHardAction(witness)).toEqual({kind:'attack',from:'A',to:'LC'});
  expect(decideHardAction(structuredClone(witness))).toEqual(decideHardAction(witness));
 });

 it('resolves a pending discard before answering any threat: no other command is legal',()=>{
  const witness=pairs(view([
   c('T','me',2,['e']),c('e','other',12,['T','S']),c('S','me',9,['T']),
   ...Array.from({length:42},(_,i)=>c(`L${i}`,'L',3,[])),
  ],{phase:'attack',pendingDiscard:true,ownHand:['Anchor','Compass','Lantern','Anchor','Wild','Compass']}));
  // Without the guard this witness answered the threat with a friendlyMove, which the engine
  // refuses while a discard is pending ("choose a discard before drawing") - the defect that
  // produced 11 error games in the first development run. A discard pending mid-attack is the
  // shape the arena hit: a capture drew into a full hand.
  expect(decideHardAction(witness)).toEqual(decideTacticalAction(witness));
  expect(decideHardAction(witness)).toEqual({kind:'discardCard',handIndex:0});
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
