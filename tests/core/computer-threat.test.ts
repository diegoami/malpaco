import {describe,expect,it} from 'vitest';
import {findThreats,THREAT_TOLERANCE,THREAT_ATTACK_ODDS} from '../../src/core/computer-threat';
import {CAPTURE_RISK_SCALE} from '../../src/core/computer-risk';
import {malpacoRules} from '../../src/core/state';
import type {ComputerCountry,ComputerStrategicView} from '../../src/core/computer-view';

const combat=malpacoRules().combat;
/** A small synthetic board: `edges` are adjacency pairs, countries carry owner/armies. */
function view(countries:ComputerCountry[],overrides:Partial<ComputerStrategicView>={}):ComputerStrategicView {
 return {
  strategy:{islands:[],combat,reinforcementDivisor:3,turnSequence:'reinforcement',turnOrder:['me','enemy'],
   roundOrder:['me','enemy'],round:3,roundLimit:null,dominationTarget:35,capture:null,capturedThisTurn:false},
  playerId:'me',phase:'reinforce',cardStage:null,pendingCapture:false,pendingDiscard:false,pendingRaid:false,
  ownHand:[],handCounts:{},drawCount:0,discardCount:0,discardTop:null,reinforcementPool:0,
  countries,attackPairs:[],movePairs:[],attacksThisTurn:0,attackBudget:countries.length,...overrides,
 };
}
const c=(id:string,owner:string,armies:number,neighbours:string[]):ComputerCountry=>({id,owner,armies,neighbours});

describe('threat detection (T185)',()=>{
 it('marks a country threatened when an adjacent enemy stack can probably take it next turn',()=>{
  const board=view([c('T','me',2,['E']),c('E','enemy',12,['T']),c('M','me',9,[])]);
  const threats=findThreats(board);
  expect(threats).toHaveLength(1);
  expect(threats[0]).toMatchObject({country:'T',enemy:'E'});
  expect(threats[0]!.lower).toBeGreaterThanOrEqual(THREAT_TOLERANCE);
  expect(threats[0]!.upper).toBeGreaterThan(threats[0]!.lower);
 });

 it('ignores stacks that cannot reach a country, and garrisons that hold',()=>{
  // A 12-stack two steps away is not a next-turn threat; a 2-stack against 8 armies is not.
  const board=view([c('T','me',2,['near']),c('near','me',3,['E']),c('E','enemy',12,['near']),
   c('G','me',8,['small']),c('small','enemy',2,['G'])]);
  const threats=findThreats(board);
  expect(threats.map(t=>t.country).sort()).toEqual(['near']);
 });

 it('never marks a seat threatened by its own countries or by empty stacks',()=>{
  const board=view([c('A','me',5,['B']),c('B','me',1,['A']),c('E','enemy',0,['A'])]);
  expect(findThreats(board)).toEqual([]);
 });

 it('orders threats worst first: bound, then the larger enemy stack, then the country id',()=>{
  const board=view([c('T1','me',2,['E1','E2']),c('E1','enemy',8,['T1','T2']),c('T2','me',2,['E1','E2']),
   c('E2','enemy',16,['T1','T2'])]);
  const threats=findThreats(board);
  expect(threats.length).toBeGreaterThanOrEqual(2);
  for(let i=1;i<threats.length;i++)expect(threats[i-1]!.lower).toBeGreaterThanOrEqual(threats[i]!.lower);
  // The 16-stack against the same-sized garrison is the worst: more armies, higher bound.
  expect(threats[0]!.enemy).toBe('E2');
 });

 it('never sums adjacent stacks: two that would take the country together are no threat',()=>{
  // 8 against 8 is below the tolerance (7/15); 16 against 8 would be far above it (15/23).
  const garrison=8;
  const paired=view([c('G','me',garrison,['E1','E2']),c('E1','enemy',8,['G']),c('E2','enemy',8,['G'])]);
  expect(findThreats(paired)).toEqual([]);
  // Control: one stack clearly above the garrison (10 against 8: 9/17) is a threat on its own.
  const single=view([c('G','me',garrison,['E']),c('E','enemy',10,['G'])]);
  expect(findThreats(single).map(t=>t.enemy)).toEqual(['E']);
 });

 it('finds no threat without a mover (spectator boards)',()=>{

  const board=view([c('T','me',2,['E']),c('E','enemy',12,['T'])],{playerId:null});
  expect(findThreats(board)).toEqual([]);
 });

 it('keeps its tolerances inside the capture-scale vocabulary',()=>{
  expect(THREAT_TOLERANCE).toBe(CAPTURE_RISK_SCALE/2);
  expect(THREAT_ATTACK_ODDS).toBeGreaterThan(THREAT_TOLERANCE);
  expect(THREAT_ATTACK_ODDS).toBeLessThanOrEqual(CAPTURE_RISK_SCALE);
 });
});
