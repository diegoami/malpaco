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

/** The table's candidate for a seat, from the seat's own index only: a normal game's human has seat
 * 0, so seats 1, 2 and 3 are `hard-c1`, `hard-c2x` and `hard-c3`, and the table starts again after
 * that (seat 0 of an all-computer game plays the last). It reads no other seat's controller. */
export function hardCandidateOf(seat:number):HardLevel {
 const n=HARD_TABLE.length;
 return HARD_TABLE[((((seat-1)%n)+n)%n)]!;
}

/**
 * T191 (owner decisions #499, decision 7): under the original failed-attack rule (the view's
 * `failurePenalty` is `forfeit`) a computer never attacks from a country with exactly two armies,
 * at every level: a lost battle there leaves one army and forfeits the country, the only attack
 * that can. The rule is read from the view, never from the state. The level's own decision is
 * asked again on a view without those attacks, so everything else it decides stays its own; if it
 * still names such an attack the turn ends. With the rule off the decision passes through untouched.
 * [designed] The threshold is the rule's own: one army left is the only forfeit (computer.md C-CMB-09).
 */
export function avoidForfeit(view:ComputerStrategicView,decide:(view:ComputerStrategicView)=>Action|null):Action|null {
 const action=decide(view);
 if(view.strategy.combat.failurePenalty!=='forfeit'||action?.kind!=='attack')return action;
 const armies=new Map(view.countries.map(c=>[c.id,c.armies]));
 const risky=(a:Action|null)=>a?.kind==='attack'&&armies.get(a.from)===2;
 if(!risky(action))return action;
 const safe={...view,attackPairs:view.attackPairs.filter(a=>armies.get(a.from)!==2)};
 const again=decide(safe);
 return risky(again)?{kind:'endTurn'}:again;
}

/** `seat` is the deciding seat's index, 0-based in player order; it only matters to Hard. */
export function decideLevelAction(level:Difficulty,view:ComputerStrategicView,seat=1):Action|null {
 // Standard, the legacy Normal and Harder (wired in T189) decide as Standard.
 return avoidForfeit(view,v=>level==='Hard'?decideHardAction(v,hardCandidateOf(seat)):decideTacticalAction(v));
}

/** Host eligibility only; decision code receives no GameState or controller flags. Moved here
 * from computer.ts by T184: the chooser is picked by the seat's level, in one dispatch. */
export function computerAction(state:GameState):Action|null {
 const mover=activePlayer(state);
 if(!mover||mover.kind!=='computer'||mover.eliminated||state.phase==='finished'||state.phase==='human-loss')return null;
 return decideLevelAction(mover.difficulty??'Standard',computerView(state),state.currentPlayer);
}
