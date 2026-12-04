# 0.6.0 scope and contracts

Milestone 0.6.0; owner decisions in #480 (2026-12-03). Two new map types join today's
Archipelago, and both introduce **macroregions**.

- **Continents**: several landmasses joined by sea lanes. Each landmass is named after a real
  continent (Europe, Asia, Africa, America…). Each macroregion is a country of that continent
  (Germany, Italy). Each region is one of that country's historical regions (Bayern, Sachsen;
  Toscana, Puglia).
- **Pangea (Atlantis)**: one landmass carved into macroregions, with original fictional names.

How the pieces fit:

- **Bonus**: a complete macroregion pays its bonus. A landmass pays nothing extra. The
  macroregion is the existing bonus unit (`Island`, `bonuses.ts`), so income code is reused.
  The formula is `[designed]` (rule 13: the originals have only islands).
- **Lore**: names come from seeded, rotating pools. Two games on Europe do not show the same
  countries and regions. Names never affect geometry or play (as T94).
- **Sizes**: 46/72/96 for every map type. **Default**: the seed picks the map type; an explicit
  choice overrides it.
- **Look**: land borders inside a landmass, with **thick borders** between macroregions. Only
  the owner judges the screenshots (rule 16).
- **Computer**: values macroregions like islands; an AI-vs-AI arena run on the new maps checks
  for stalls and snowballing.
- **Saves**: new generator identities. Every existing save, replay and Archipelago seed
  reproduces byte-for-byte.

Queue (merge-after edges are in each task file):

T176 model → T177 Pangea → T178 Continents; T179 lore (after T176); T180 setting and identity
(after T177, T179); T181 presentation (after T180); T182 computer and arena (after T178,
T180); T183 Help, manual and candidate (after all).

Out of scope: landmass or continent bonuses, macroregion tints, labels or holder outlines,
curved labels (#174), terrain (#119), new AI personalities, Android/Windows packaging changes.
