import {expect,test} from 'vitest';
import * as core from '../../src/core';
import type {Action,AttackOutcome,GameState} from '../../src/core/types';
import type * as Arena from '../../tools/arena/model';
import type * as Probes from '../../tools/arena/probes';

// Loaded by glob so a missing module fails these tests instead of the whole file's import.
const modelModules=import.meta.glob('../../tools/arena/model.ts',{eager:true});
const probeModules=import.meta.glob('../../tools/arena/probes.ts',{eager:true});
function arena():typeof Arena {const api=Object.values(modelModules)[0];expect(api).toHaveProperty('runArenaCase',expect.any(Function));return api as typeof Arena;}
function probes():typeof Probes {const api=Object.values(probeModules)[0];expect(api).toHaveProperty('runForesightCase',expect.any(Function));return api as typeof Probes;}

const cases=(policies:string[],roundCap?:number)=>arena().scheduleArena({cohort:'development',seeds:[0],regions:[46],policies,ties:['reroll','defender'],...(roundCap?{roundCap}:{})});

test('the oracle runner reproduces the arena\'s records for a policy that never attacks',()=>{
 // A short round cap keeps the test quick: Standard needs many rounds against a policy that never attacks.
 const schedule=cases(['hold-v1','standard-v1'],12).filter(c=>c.firstOffset===0);
 expect(schedule.length).toBeGreaterThan(1);
 for(const c of schedule){
  const stats=probes().newForesightStats();
  const plain=arena().runArenaCase(c),oracle=probes().runForesightCase(c,'hold-v1',stats);
  expect(plain.row.replayVerified).toBe(true);expect(plain.history.length).toBeGreaterThan(50);
  expect(oracle.row).toEqual(plain.row);
  expect(oracle.history).toEqual(plain.history);
  expect(stats).toEqual({attacks:0,burned:0});
 }
},120_000);

test('with dice foresight the policy\'s chosen attacks win their exchanges; every losing exchange is a burn from the largest stack',()=>{
 const c=cases(['hard-c1','standard-v1'])[0]!;
 const stats=probes().newForesightStats(),proof=probes().runForesightCase(c,'hard-c1',stats);
 expect(proof.row.status).toBe('finished');expect(proof.row.replayVerified).toBe(true);
 expect(stats.burned).toBeGreaterThan(0);expect(stats.attacks).toBeGreaterThan(stats.burned);
 // Replay the record: each exchange the foresight seat lost was the burn the view called for.
 let state=structuredClone(proof.initial) as GameState,won=0,lost=0;
 for(const action of proof.history as Action[]){
  const seat=state.currentPlayer,view=core.computerView(state),result=core.apply(state,action);
  if(!result.ok)throw Error(result.error);
  if(action.kind==='attack'&&c.policies[seat]==='hard-c1'){
   if(probes().attackerWins(result.outcome as AttackOutcome))won++;
   else {lost++;expect(action).toEqual(probes().burnAttack(view));}
  }
  state=result.state;
 }
 expect(lost).toBe(stats.burned);expect(won).toBe(stats.attacks-stats.burned);
 // The same case without foresight plays differently: the probe changes the game.
 expect(arena().runArenaCase(c).history).not.toEqual(proof.history);
},180_000);
