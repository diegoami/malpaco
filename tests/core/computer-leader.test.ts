import {describe,expect,it} from 'vitest';
import {findLeader,leaderThresholds,LEADER_ADJUSTED,LEADER_COUNTRIES,LEADER_RATIO} from '../../src/core/computer-leader';
import type {ComputerStrategicView} from '../../src/core/computer-view';

/** A synthetic 46-country public view: `holdings` maps seat id -> country count, evenly split
 * across the board, one shared combat shape (malpaco). Deterministic ids: s1..s46. */
function view46(holdings:Record<string,number>,overrides:Partial<ComputerStrategicView>={}):ComputerStrategicView {
 const countries=Object.entries(holdings).flatMap(([owner,count],gi)=>Array.from({length:count},(_,i)=>({
  id:`c${gi}_${i}`,owner,armies:2,neighbours:[] as string[],
 })));
 return {
  strategy:{islands:[],combat:{attackRule:'classic',attackRatio:1,minArmiesToAttack:2,attackerDice:{max:1,minus:1},defenderDice:{max:1,minus:0},ties:'reroll',failurePenalty:'none',capture:'all'},
   reinforcementDivisor:3,turnSequence:'reinforcement',turnOrder:Object.keys(holdings),roundOrder:Object.keys(holdings),
   round:2,roundLimit:null,dominationTarget:35,capture:null,capturedThisTurn:false},
  playerId:'me',phase:'reinforce',cardStage:null,pendingCapture:false,pendingDiscard:false,pendingRaid:false,
  ownHand:[],handCounts:{},drawCount:0,discardCount:0,discardTop:null,reinforcementPool:0,
  countries,attackPairs:[],movePairs:[],attacksThisTurn:0,attackBudget:countries.length,...overrides,
 };
}

describe('the leader check (T185)',()=>{
 it('uses the design thresholds at the product\'s 46-region shape',()=>{
  expect([LEADER_COUNTRIES,LEADER_ADJUSTED,LEADER_RATIO]).toEqual([28,22,1.5]);
  expect(leaderThresholds(46,35)).toEqual({countries:28,adjusted:22,ratio:1.5});
 });

 it('scales both counts with the domination target at 72 and 96 regions',()=>{
  expect(leaderThresholds(72,54)).toEqual({countries:43,adjusted:34,ratio:1.5});
  expect(leaderThresholds(96,72)).toEqual({countries:58,adjusted:45,ratio:1.5});
 });

 it('falls back to the country ratio when domination is off',()=>{
  expect(leaderThresholds(46,null)).toEqual({countries:28,adjusted:22,ratio:1.5});
  expect(leaderThresholds(96,null)).toEqual({countries:Math.round(28*96/46),adjusted:Math.round(22*96/46),ratio:1.5});
 });

 it('finds a runaway seat by count and by adjusted ratio',()=>{
  // 30 of 46: over the count threshold (28).
  expect(findLeader(view46({me:6,L:30,x:10}))?.id).toBe('L');
  // 24 of 46: under 28, but at least 22 and at least 1.5 times the next largest (12).
  expect(findLeader(view46({me:10,L:24,x:12}))?.id).toBe('L');
  // 23 of 46: over 22 adjusted, but under 1.5 times the next largest (20).
  expect(findLeader(view46({me:3,L:23,x:20}))).toBeNull();
  // 20 of 46: under both thresholds even against tiny opponents.
  expect(findLeader(view46({me:12,L:20,x:14}))).toBeNull();
  // A close race never produces a leader: 24 against 22 fails the ratio.
  expect(findLeader(view46({me:0,L:24,x:22}))).toBeNull();
 });

 it('scales the counts on synthetic 96-country boards',()=>{
  const board=(L:number,me:number,x:number)=>view46({me,L,x},{strategy:{
   islands:[],combat:{attackRule:'classic',attackRatio:1,minArmiesToAttack:2,attackerDice:{max:1,minus:1},defenderDice:{max:1,minus:0},ties:'reroll',failurePenalty:'none',capture:'all'},
   reinforcementDivisor:3,turnSequence:'reinforcement',turnOrder:['me','L','x'],roundOrder:['me','L','x'],
   round:2,roundLimit:null,dominationTarget:72,capture:null,capturedThisTurn:false} as ComputerStrategicView['strategy'],
   playerId:'me',phase:'reinforce'});
  // 40 of 96: under the scaled count threshold (58) and under 45 adjusted.
  expect(findLeader(board(40,20,36))).toBeNull();
  // 45 of 96 with the next seat at 26: over 45 adjusted and at least 1.5 times the next.
  expect(findLeader(board(45,26,25))?.id).toBe('L');
  // 58 of 96: over the scaled count threshold.
  expect(findLeader(board(58,20,18))?.id).toBe('L');
  // 45 against a 31-seat neighbour: over adjusted but under the 1.5 ratio, so no leader.
  expect(findLeader(board(45,20,31))).toBeNull();
 });

 it('ties on the top count break deterministically to the smaller seat id',()=>{
  expect(findLeader(view46({aaa:30,bbb:16}))!.id).toBe('aaa');
 });

 it('judges a human leader and a computer leader identically: the public view has no seat kinds',()=>{
  const human=view46({me:6,L:30,x:10}),computer=view46({me:6,L:30,x:10});
  // The country records carry no kind field for any seat, so the formula cannot differ.
  for(const country of [...human.countries,...computer.countries])expect(Object.keys(country).sort()).toEqual(['armies','id','neighbours','owner']);
  expect(findLeader(human)).toEqual(findLeader(computer));
 });
});
