import {expect,test} from 'vitest';
import games from '../../fixtures/arena/standard-060-games.json';
import type * as Arena from '../../tools/arena/model';

interface RecordedGame {readonly name:string;readonly case:Arena.ArenaCase;readonly initial:unknown;readonly initialHash:string;readonly finalHash:string;readonly status:string;readonly actions:number;readonly winner:string|null}
const recordedGames=(games as {readonly sourceCommit:string;readonly chooser:string;readonly games:readonly RecordedGame[]}).games;

const modules=import.meta.glob('../../tools/arena/model.ts',{eager:true});
function arena():typeof Arena {const api=Object.values(modules)[0];expect(api).toHaveProperty('runArenaCase',expect.any(Function));return api as typeof Arena;}

test('the recorded reroll duel re-decides through standard-v1 to its recorded hashes',()=>{
  const api=arena();
  const game=recordedGames.find(g=>g.name==='arch-46-seed0-reroll-duel')!;
  replayRecordedGame(api,game);
},30_000);

test('the recorded four-seat defender game re-decides through standard-v1 to its recorded hashes',()=>{
  const api=arena();
  const game=recordedGames.find(g=>g.name==='arch-46-seed1-defender-four')!;
  replayRecordedGame(api,game);
// 60 s (the owner, 2026-12-27): the same replay takes 14 to over 30 s depending on the CI runner.
},60_000);

function replayRecordedGame(api:typeof Arena,game:RecordedGame):void{
  const scheduled=api.scheduleArena({cohort:game.case.cohort,seeds:[game.case.seed],regions:[game.case.regions],
    policies:game.case.policies,ties:[game.case.ties],actionCap:game.case.actionCap,roundCap:game.case.roundCap,
    ...(game.case.mapType?{mapTypes:[game.case.mapType]}:{})});
  const match=scheduled.find(c=>c.id===game.case.id);
  expect(match,`recorded case ${game.case.id} stays schedulable`).toBeDefined();
  const proof=api.runArenaCase(match!);
  expect(proof.row.status,game.name).toBe('finished');
  expect(proof.row.actions).toBe(game.actions);
  expect(proof.row.initialHash).toBe(game.initialHash);
  expect(proof.row.finalHash).toBe(game.finalHash);
  expect(proof.row.winner).toBe(game.winner);
  expect(proof.row.winnerPolicy).toBe('standard-v1');
  expect(api.hashArena(game.initial)).toBe(game.initialHash);
}
