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

const cases=(policies:string[],seed=0)=>arena().scheduleArena({cohort:'development',seeds:[seed],regions:[46],policies,ties:['reroll','defender']});

test('the oracle runner reproduces the arena\'s records for a policy that never attacks',()=>{
 const schedule=cases(['hold-v1','standard-v1']).filter(c=>c.firstOffset===0);
 expect(schedule.length).toBeGreaterThan(1);
 for(const c of schedule){
  const stats=probes().newForesightStats();
  const plain=arena().runArenaCase(c),oracle=probes().runForesightCase(c,'hold-v1',stats);
  expect(plain.row.status).toBe('finished');
  expect(oracle.row).toEqual(plain.row);
  expect(oracle.history).toEqual(plain.history);
  expect(stats).toEqual({attacks:0,withheld:0});
 }
});

test('with dice foresight every attack the probe makes wins its exchange, and losing ones are withheld',()=>{
 const c=cases(['hard-c1','standard-v1'])[0]!;
 const stats=probes().newForesightStats(),proof=probes().runForesightCase(c,'hard-c1',stats);
 expect(proof.row.status).toBe('finished');expect(proof.row.replayVerified).toBe(true);
 expect(stats.withheld).toBeGreaterThan(0);expect(stats.attacks).toBeGreaterThan(stats.withheld);
 // Replay the record: every exchange the foresight seat fought went its way.
 let state=structuredClone(proof.initial) as GameState,seen=0;
 for(const action of proof.history as Action[]){
  const seat=state.currentPlayer,result=core.apply(state,action);
  if(!result.ok)throw Error(result.error);
  if(action.kind==='attack'&&c.policies[seat]==='hard-c1'){seen++;expect(probes().attackerWins(result.outcome as AttackOutcome)).toBe(true);}
  state=result.state;
 }
 expect(seen).toBe(stats.attacks-stats.withheld);
 // The same case without foresight plays differently: the probe changes the game.
 expect(arena().runArenaCase(c).history).not.toEqual(proof.history);
});
