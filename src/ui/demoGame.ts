import {MAP_TYPES} from '../core/options';
import type {GameOptions} from '../core/options';
import {defaultNextGameSettings, FAILED_ATTACK_LABELS, MAP_TYPE_LABELS, nextGameOptions} from './nextGameSettings';
import type {CombatRulesChoice, FailedAttackChoice} from './nextGameSettings';

const combatRules: readonly CombatRulesChoice[] = ['defender', 'legacy'];
const failedAttacks: readonly FailedAttackChoice[] = ['keep', 'forfeit'];
const ruleSets = failedAttacks.flatMap(failedAttack => combatRules.map(combatRules => ({combatRules, failedAttack})));

// Cycling through three maps and four rulesets pairs each map with every ruleset.
export const DEMO_SCENARIOS = Array.from({length: MAP_TYPES.length * ruleSets.length}, (_, index) =>
  ({mapType: MAP_TYPES[index % MAP_TYPES.length]!, ...ruleSets[index % ruleSets.length]!}));

export function demoMatch(index: number, seed: number): {options: GameOptions; caption: string} {
  const scenario = DEMO_SCENARIOS[index % DEMO_SCENARIOS.length]!;
  const options = nextGameOptions(seed, {...defaultNextGameSettings(), ...scenario});
  const ties = scenario.combatRules === 'defender' ? 'Defender wins ties' : 'Reroll ties';
  return {
    options: {
      ...options,
      seats: Array.from({length: 4}, () => ({kind: 'computer'})),
      computerStrengths: ['Standard', 'Hard', 'Hard', 'Hard'],
      // A round limit keeps a recording session moving even when a match has a stalemate.
      roundLimit: 40,
    },
    caption: [MAP_TYPE_LABELS[scenario.mapType], ties, FAILED_ATTACK_LABELS[scenario.failedAttack], '40-round limit'].join(' · '),
  };
}
