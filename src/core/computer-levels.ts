import { activePlayer } from './state';
import { decideTacticalAction } from './computer';
import { computerView } from './computer-view';
import type { ComputerStrategicView } from './computer-view';
import type { Action,GameState } from './types';
import type { Difficulty } from './seats';

/**
 * T184: computer strength levels (owner decisions #499, decisions 1 and 5; computer.md A1–A3).
 * Standard is today's computer, decision for decision, and the default for new games; Hard and
 * Harder are stronger levels adopted from the arena later (T188, T189). A level changes
 * decisions only — never armies, cards or dice — and sees public information only: no hidden
 * cards, draw order or RNG. The legacy "Normal" decides exactly like Standard.
 */
export function decideLevelAction(level:Difficulty,view:ComputerStrategicView):Action|null {
 void level;
 // Every level routes to Standard for now (T184); Hard and Harder are wired in T188/T189 from
 // arena-adopted candidates, never by editing Standard's planners.
 return decideTacticalAction(view);
}

/** Host eligibility only; decision code receives no GameState or controller flags. Moved here
 * from computer.ts by T184: the chooser is picked by the seat's level, in one dispatch. */
export function computerAction(state:GameState):Action|null {
 const mover=activePlayer(state);
 if(!mover||mover.kind!=='computer'||mover.eliminated||state.phase==='finished'||state.phase==='human-loss')return null;
 return decideLevelAction(mover.difficulty??'Standard',computerView(state));
}
