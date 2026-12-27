import {expect, it, vi} from 'vitest';
import {readFileSync} from 'node:fs';
import * as core from '../../src/core';

vi.mock('../../src/ui/dom', () => ({h: () => ({append() {}, addEventListener() {}})}));
vi.mock('../../src/ui/icons', () => ({glyph: () => ({})}));
import {HOW_TO} from '../../src/ui/help';

// T183 (#488): Help and the player guide explain the 0.6 map types and macroregion bonus.
const entry = (title: string) => HOW_TO.find(([t]) => t === title)?.[1] ?? '';
const guide = readFileSync('docs/play.md', 'utf8');

it('Help names the three map types and that Seed picks chooses one', () => {
  const text = entry('Map type');
  for (const word of ['Seed picks', 'Archipelago', 'Continents', 'Pangea (Atlantis)', 'ocean routes', 'heavy borders'])
    expect(text).toContain(word);
});

it('Help explains the macroregion bonus as the core computes it, and no continent bonus', () => {
  const text = entry('Macroregions');
  expect(text).toContain('half its regions plus half its entrances');
  expect(text).toContain('at least 2 and at most its number of regions');
  expect(text).toContain('A whole continent pays nothing extra');
  // The worded rule matches macroregionBonus at its edges: floor, the minimum of 2 and the size cap.
  expect([core.macroregionBonus(2, 0), core.macroregionBonus(5, 3), core.macroregionBonus(4, 4)]).toEqual([2, 3, 4]);
  expect(entry('Settings')).toContain('complete countries on Continents and Pangea');
  // Archipelago wording stays: island bonuses remain in Help.
  expect(entry('Settings')).toContain('complete islands');
});

it('the player guide carries the same explanation', () => {
  for (const words of ['Archipelago (default)', 'Seed picks', 'half its regions plus half its entrances',
    'Holding a whole continent pays nothing', 'Partial island control gives no island bonus'])
    expect(guide).toContain(words);
});
