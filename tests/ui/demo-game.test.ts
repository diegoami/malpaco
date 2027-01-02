import {describe, expect, it} from 'vitest';
import {apply, computerAction} from '../../src/core';
import {islandRulesFor} from '../../src/core/combat-presets';
import {createGeographicGame, mapGeneratorFor} from '../../src/core/geographic-game';
import {DEMO_SCENARIOS, demoMatch} from '../../src/ui/demoGame';

describe('the demo match rotation', () => {
  it('covers every map/rules pairing before repeating', () => {
    const captions = DEMO_SCENARIOS.map((_, index) => demoMatch(index, 1000).caption);
    expect(new Set(captions).size).toBe(12);
    expect(demoMatch(captions.length, 1000).caption).toBe(captions[0]);
  });

  // Exercise the product dispatcher and rules, including events, rather than the
  // arena's event-free variant. Use the same seeds across scenarios.
  const matrixTest = it.runIf(process.env['MALPACO_DEMO_MATRIX'] === '1');
  for (const [index, scenario] of DEMO_SCENARIOS.entries()) {
    matrixTest(`plays ${scenario.mapType}, ${scenario.combatRules}, ${scenario.failedAttack}`, () => {
      const wins = [0, 0, 0, 0];
      const attacks = [0, 0, 0, 0];
      const finishes: Record<string, number> = {};
      for (const seed of [1000, 1001, 1002, 1003]) {
        const {options} = demoMatch(index, seed);
        const rules = islandRulesFor(options);
        const game = createGeographicGame(options, rules, {}, mapGeneratorFor(scenario.mapType, 2));
        if (!game.ok) throw Error(`Seed ${seed}: ${game.errors.join(', ')}`);
        let state = game.state;
        while (!state.result && state.history.length < 20_000) {
          const action = computerAction(state);
          if (!action) throw Error(`Seed ${seed}: no AI action in ${state.phase}`);
          if (action.kind === 'attack') attacks[state.currentPlayer]!++;
          const result = apply(state, action);
          if (!result.ok) throw Error(`Seed ${seed}: rejected ${action.kind}: ${result.error}`);
          state = result.state;
        }
        expect(state.result, `seed ${seed} did not finish`).toBeDefined();
        const reason = state.result!.reason;
        finishes[reason] = (finishes[reason] ?? 0) + 1;
        const winner = state.players.findIndex(player => player.id === state.winner);
        if (winner !== -1) wins[winner]!++;
      }
      expect(attacks.every(count => count > 0), 'all four policies attacked').toBe(true);
      console.info(scenario, {finishes, wins, attacks});
    }, 180_000);
  }
});
