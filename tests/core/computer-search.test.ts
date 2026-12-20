import {describe,expect,it} from 'vitest';
import {planTurn,LOOKAHEAD_PARAMETERS} from '../../src/core/computer-lookahead';
import {planSearchTurn,replyCost,SEARCH_PARAMETERS} from '../../src/core/computer-search';
import {planHardAction} from '../../src/core/computer-hard';
import {c,RECORDED,short,board,fill} from './recorded-attack-views';
import type {ComputerCountry,ComputerStrategicView} from '../../src/core/computer-view';

/** A board with three seats in turn order me, o1, o2, and the cost the reply model charges it. */
const three=(countries:ComputerCountry[])=>board(countries,{strategy:{...board([]).strategy,turnOrder:['me','o1','o2'],roundOrder:['me','o1','o2']}});
const costOf=(view:ComputerStrategicView)=>replyCost(view)(view)!;
/** The reply model charges the board as given, not a plan's: a filler of far-away countries keeps
 * the seats' country counts, and so their incomes, apart from the pairs under test. */
const far=(owner:string,n:number)=>Array.from({length:n},(_,i)=>c(`${owner}_far${i}`,owner,1,[]));

describe('the opponents\' replies (T195, hard-c4)',()=>{
 it('states its weight',()=>{
  expect(SEARCH_PARAMETERS.replyPercent).toBe(100);
 });

 it('charges nothing when no opponent can take anything of ours',()=>{
  const view=three([c('m','me',5,['a']),c('a','o1',2,['m']),...far('o1',2),...far('o2',3),...far('me',1)]);
  expect(costOf(view)).toMatchObject({cost:0});
 });

 it('charges the expected loss of an opponent\'s best attack when it lands on us',()=>{
  const view=three([c('m','me',2,['a']),c('a','o1',12,['m']),...far('o1',2),...far('o2',3),...far('me',1)]);
  const {cost}=costOf(view);
  expect(cost).toBeGreaterThan(0);
  // Weighted by the share: half the weight, half the cost (to the integer).
  expect(replyCost(view,{replyPercent:50})(view)!.cost).toBe(Math.floor(cost/2));
  expect(replyCost(view,{replyPercent:0})(view)!.cost).toBe(0);
 });

 it('charges nothing when the opponent has a better target elsewhere: only its best attack counts',()=>{
  // o1's stack borders our small country m and o2's last country z (an elimination).
  const bait=three([c('m','me',3,['a']),c('a','o1',12,['m','z']),c('z','o2',1,['a']),...far('o1',2),...far('me',1)]);
  expect(costOf(bait).cost).toBe(0);
  // Give o2 a second country and make z strong: now we are the better target.
  const noBait=three([c('m','me',3,['a']),c('a','o1',12,['m','z']),c('z','o2',11,['a']),...far('o2',1),...far('o1',2),...far('me',1)]);
  expect(costOf(noBait).cost).toBeGreaterThan(0);
 });

 it('sums the replies of different opponents, each one attack',()=>{
  const one=three([c('m1','me',2,['a1']),c('a1','o1',12,['m1']),c('m2','me',2,[]),...far('o1',2),...far('o2',3),...far('me',1)]);
  const both=three([c('m1','me',2,['a1']),c('a1','o1',12,['m1']),c('m2','me',2,['a2']),c('a2','o2',12,['m2']),...far('o1',2),...far('o2',2),...far('me',1)]);
  expect(costOf(both).cost).toBeGreaterThan(costOf(one).cost);
  // Two weak countries of ours next to one opponent's stack still cost one attack, not two.
  const twoNext=three([c('m1','me',2,['a1']),c('m2','me',2,['a1']),c('a1','o1',12,['m1','m2']),...far('o1',2),...far('o2',3),...far('me',1)]);
  const single=three([c('m1','me',2,['a1']),c('m2','me',2,[]),c('a1','o1',12,['m1']),...far('o1',2),...far('o2',3),...far('me',1)]);
  expect(costOf(twoNext).cost).toBe(costOf(single).cost);
 });

 it('counts the opponent\'s income on its attacking stack',()=>{
  // 3 armies against our 5 cannot capture on their own; with nine countries' income (3) they can,
  // with one country's income (the minimum, 2) they cannot.
  const rich=three([c('m','me',5,['a']),c('a','o1',3,['m']),...far('o1',8),...far('o2',3),...far('me',1)]);
  expect(costOf(rich).cost).toBeGreaterThan(0);
  const poor=three([c('m','me',5,['a']),c('a','o1',3,['m']),...far('o2',3),...far('me',1)]);
  expect(costOf(poor).cost).toBe(0);
 });

 it('is a pure function of the public board, and states the evaluator cells it spent',()=>{
  const view=RECORDED[0]!;
  const a=replyCost(view)(view),b=replyCost(view)(view);
  expect(a).toEqual(b);
  expect(a!.cells).toBeGreaterThan(0);
  // Cached campaigns cost nothing the second time within one decision.
  const model=replyCost(view);
  const first=model(view)!,second=model(view)!;
  expect(second.cost).toBe(first.cost);
  expect(second.cells).toBe(0);
 });

 it('changes the decision on recorded positions where the single worst threat is not the whole story',()=>{
  // Development seed 16 (RECORDED[0]): hard-c3 opens 21->23 for 12.1; with the replies charged
  // the best plan opens 33->20 (the plan hard-c2x opens with).
  const chain=RECORDED[0]!;
  expect(planTurn(chain).attacks.map(short)).toEqual(['21->23','23->19','19->39']);
  const searched=planSearchTurn(chain);
  expect(searched.attacks.map(short)).toEqual(['33->20','21->23','20->22']);
  // Development seed 12 (RECORDED[3]): hard-c3 stops; the replies make a plan worth more than stopping.
  const stop=RECORDED[3]!;
  expect(planTurn(stop).reason).toBe('stop');
  expect(planSearchTurn(stop)).toMatchObject({reason:'candidate'});
  expect(planSearchTurn(stop).attacks.map(short)).toEqual(['45->44']);
 });

 it('with the weight at zero is T187\'s lookahead, decision for decision',()=>{
  for(const view of RECORDED){
   const off=planSearchTurn(view,{replyPercent:0}),plain=planTurn(view);
   expect(off.action).toEqual(plain.action);
   expect(off.attacks).toEqual(plain.attacks);
   expect(off.utility).toEqual(plain.utility);
  }
 });

 it('works within its declared budget on every recorded view',()=>{
  for(const view of RECORDED){
   const turn=planSearchTurn(view);
   expect(turn.positions).toBeGreaterThan(0);
   expect(turn.positions).toBeLessThanOrEqual(LOOKAHEAD_PARAMETERS.maxPositions);
   expect(turn.modelCells).toBeLessThanOrEqual(LOOKAHEAD_PARAMETERS.modelCellBudget);
  }
  // A reply model that cannot value a board counts its leaf as the stop value; the decision
  // still completes inside the budget.
  const blind=planTurn(RECORDED[0]!,LOOKAHEAD_PARAMETERS,()=>null);
  expect(blind.positions).toBeLessThanOrEqual(LOOKAHEAD_PARAMETERS.maxPositions);
  // The replies' evaluator cells are charged to the decision's budget.
  expect(planSearchTurn(RECORDED[0]!).modelCells).toBeGreaterThan(planTurn(RECORDED[0]!).modelCells);
 });

 it('gives the same decision when hidden hands, the draw pile or the RNG snapshot change',()=>{
  const view=RECORDED[0]!;
  const baseline=planSearchTurn(view);
  for(const handCounts of [{},{seat1:0,seat2:0},{seat1:5,seat2:5},{seat1:3,seat2:2,x:4}])expect(planSearchTurn({...view,handCounts})).toEqual(baseline);
  for(const drawCount of [1,11,39])for(const discardCount of [1,21,39])for(const discardTop of [null,'Anchor','Shield','Squall'] as const){
   expect(planSearchTurn({...view,drawCount,discardCount,discardTop})).toEqual(baseline);
  }
  const guarded={...view,ownHand:[...view.ownHand]};
  for(const field of ['rng','computerRngs','cards','seed','drawPile','hands'])Object.defineProperty(guarded,field,{get(){throw Error(`${field} read`);},configurable:true});
  expect(planSearchTurn(guarded)).toEqual(baseline);
  expect(planSearchTurn(guarded)).toEqual(planSearchTurn(guarded));
 });

 it('is hard-c4: the chooser plays the search\'s first attack, and hard-c3 stays T187\'s',()=>{
  const chain=RECORDED[0]!;
  expect(planHardAction(chain,'hard-c4')).toMatchObject({reason:'standard',offensive:'lookahead'});
  expect(short(planHardAction(chain,'hard-c4').action as Extract<ComputerStrategicView['attackPairs'][number],{kind:'attack'}>)).toBe('33->20');
  expect(short(planHardAction(chain,'hard-c3').action as Extract<ComputerStrategicView['attackPairs'][number],{kind:'attack'}>)).toBe('21->23');
  expect(fill(0)).toEqual([]);
 });
});
