import { activePlayer } from './state';
import { decideTacticalAction } from './computer';
import { decideHardAction } from './computer-hard';
import type { HardLevel } from './computer-hard';
import { computerView } from './computer-view';
import type { ComputerStrategicView } from './computer-view';
import type { Action,GameState } from './types';
import type { Difficulty } from './seats';

/**
 * T184: computer strength levels (owner decisions #499, decisions 1 and 5; computer.md A1–A3).
 * Standard is today's computer, decision for decision, and the default for new games. A level
 * changes decisions only — never armies, cards or dice — and sees public information only: no
 * hidden cards, draw order or RNG. The legacy "Normal" decides exactly like Standard.
 *
 * T188 (owner, 2026-12-20): Hard is a table, not a stronger player. No candidate beat Standard by
 * the margins (T194, T195), so the Hard computers play one each of the arena's candidates,
 * `hard-c1`, `hard-c2x` and `hard-c3`, in seat order: the first Hard seat is `hard-c1`, the second
 * `hard-c2x`, the third `hard-c3`, then the table starts again. Harder (T189) is still Standard's.
 */
export const HARD_TABLE: readonly HardLevel[] = Object.freeze(['hard-c1', 'hard-c2x', 'hard-c3'] as const);

/** `hardSeat` is the seat's place among the game's Hard computer seats, from 0; it only matters to Hard. */
export function decideLevelAction(level:Difficulty,view:ComputerStrategicView,hardSeat=0):Action|null {
 if(level==='Hard')return decideHardAction(view,HARD_TABLE[((hardSeat%HARD_TABLE.length)+HARD_TABLE.length)%HARD_TABLE.length]!);
 // Standard, the legacy Normal and Harder (wired in T189) decide as Standard.
 return decideTacticalAction(view);
}

/** The seat's place among the game's Hard computer seats, in player order (0 for the first). */
export function hardSeatOf(state:GameState,playerId:string):number {
 let place=0;
 for(const p of state.players){
  if(p.id===playerId)return place;
  if(p.kind==='computer'&&p.difficulty==='Hard')place++;
 }
 return 0;
}

/** Host eligibility only; decision code receives no GameState or controller flags. Moved here
 * from computer.ts by T184: the chooser is picked by the seat's level, in one dispatch. */
export function computerAction(state:GameState):Action|null {
 const mover=activePlayer(state);
 if(!mover||mover.kind!=='computer'||mover.eliminated||state.phase==='finished'||state.phase==='human-loss')return null;
 return decideLevelAction(mover.difficulty??'Standard',computerView(state),hardSeatOf(state,mover.id));
}
