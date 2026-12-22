import { NAME_THEMES } from "./flavour-names";
import type { NameChoice } from "./flavour-names";
// GameOptions: the 11 options the player picks on the setup screen, every
// one open to every player (C-SET-01; the locks C-SET-02 / C-SET-04 are
// dropped). Animation speed and sound are presentation-only — they never
// change a rule — but they are stored with the rest so a saved game restores
// the player's choice (design/core-rules.md § Setup → Options, the owner
// 2026-10-12). Each constant cites the spec claim it traces to (rule 17).
//
// C-SET-01 (change): the options screen holds every option open to every
//   player. Dropping C-SET-02 (locked options) and C-SET-04 (registration).
// C-STA-03 / decision 6: a per-human share setting, even by default.
//   When no human seat is in the list, the field is ignored.
// C-PLY-01..03 / decisions 1 and 3: seats are 2..4, each human or computer;
//   the default is one human and three computers. The per-computer strengths
//   live in options.computerStrengths, one entry per computer seat in seat
//   order.
// C-RND-01: the seed is shown and reproducible.
// decision 9: domination win on by default; switchable off.
// decision 10: round limit off by default; 20, 30 or 40.
// variety.md decision V9: event frequency is Off / Rare / Normal / Often.
// computer.md decisions A1–A3 / owner decisions #499 (T184): each computer seat defaults to
// Standard — today's computer, decision for decision; "Normal" is accepted as the legacy name.
// Animation speed and sound stay in the file (a saved game restores them)
// but the rules engine never reads them.

import { SeatsError, validateSeats, hasHuman } from "./seats";
import { DeterministicRng } from "./rng";
import type { Difficulty, SeatSpec } from "./seats";

/** [designed] Owner-selected T110 base-income divisors; minimum 2 and island bonuses stay separate. */
export type ReinforcementDivisor = 1 | 3 | 5 | 7;
export const REINFORCEMENT_DIVISORS:readonly ReinforcementDivisor[]=[1,3,5,7];

/** The per-country starting-armies range (decision 4). */
export type StartingArmiesRange = "1-2" | "1-3" | "1-4";

/** How often a hazard is drawn (variety.md V9). */
export type EventFrequency = "Off" | "Rare" | "Normal" | "Often";

/** The optional round limit (decision 10). */
export type RoundLimit = 20 | 30 | 40;

/** Presentation-only animation speed (design/core-rules.md § Setup → Options, 2026-10-12). */
export type AnimationSpeed = "slow" | "normal" | "fast";

/**
 * T180: the kind of map a game is played on (owner decisions #480). `seed` lets the match seed
 * pick one of the three, uniformly, from its own stream (`resolveMapType`).
 */
export type MapType = "archipelago" | "continents" | "pangea";
export type MapTypeChoice = MapType | "seed";
export const MAP_TYPES: readonly MapType[] = ["archipelago", "continents", "pangea"];
export const MAP_TYPE_CHOICES: readonly MapTypeChoice[] = ["seed", ...MAP_TYPES];
/**
 * [designed] The salt of the map-type stream (T180; searched the existing salts: names 0x6e616d65,
 * lore 0x6c6f7265, seats by number). A sub-stream of the seed, so resolving `seed` never reads or
 * advances the game's stream or any other: Archipelago with seed N still gets today's board for
 * seed N. The search started at "mapt" (0x6d617074) and took the first salt at which the seeds the
 * project has long pinned in tests, reports and links (PINNED_ARCHIPELAGO_SEEDS) resolve to
 * Archipelago, so their recorded games keep meaning what they did; seeds 1–60 then split 25
 * Archipelago, 18 Continents, 17 Pangea.
 */
export const PINNED_ARCHIPELAGO_SEEDS: readonly number[] = [0, 1, 7, 11, 42, 1506, 1994];
export const MAP_TYPE_SALT = 0x6d61707d;
/** The map type `choice` resolves to on `seed`: itself, or for `seed` one draw over MAP_TYPES. Pure. */
export function resolveMapType(choice: MapTypeChoice | undefined, seed: number): MapType {
  if (choice === undefined) return "archipelago";
  if (choice !== "seed") return choice;
  return MAP_TYPES[DeterministicRng.subStream(seed, MAP_TYPE_SALT).nextInt(0, MAP_TYPES.length - 1)]!;
}

/** The lowest starting-armies count for the per-country spread. */
export const MIN_STARTING_ARMIES = 1;
/** The highest starting-armies count for the per-country spread. */
export const MAX_STARTING_ARMIES = 4;
/** Per decision 6: the human share range. */
export const MIN_HUMAN_SHARE = -4;
export const MAX_HUMAN_SHARE = 4;
/** Save format version (C-SET-07): every stored file carries one. */
export const SAVE_FORMAT_VERSION = 1;

/**
 * The 11 options a new game starts with. Animation speed and sound are
 * presentation-only (design/core-rules.md § Setup → Options, the owner
 * 2026-10-12); the rules engine ignores them, yet they live here so a
 * saved game restores the player's choice.
 */
export interface GameOptions {
  /** 2..4 seats, each human or computer (C-PLY-01, C-PLY-02, decision 3). */
  readonly seats: readonly SeatSpec[];
  /** Decision 1: only the generated board is on the table. */
  readonly board: "generated";
  /** Range of the per-country starting-armies spread (decision 4). */
  readonly startingArmiesRange: StartingArmiesRange;
  /** −4..+4, applied per human seat in turn order (C-STA-03, decision 6). Ignored when no human seat is in the list. */
  readonly humanShare: number;
  /** One entry per computer seat, in seat order (computer.md A1–A3; T184: default Standard, the legacy "Normal" still loads). */
  readonly computerStrengths: readonly Difficulty[];
  /** Off / Rare / Normal / Often (variety.md V9). */
  readonly eventFrequency: EventFrequency;
  /** Decision 9: a 35-of-46 domination win on by default; switchable off. */
  readonly dominationWin: boolean;
  /** Decision 10: off by default; 20, 30 or 40 when on. */
  readonly roundLimit: RoundLimit | null;
  /** Game seed; any 32-bit unsigned integer (C-RND-01). */
  readonly seed: number;
  /** Presentation-only (T52). The rules engine never reads it. */
  readonly animationSpeed: AnimationSpeed;
  /** Presentation-only (T52). The rules engine never reads it. */
  readonly sound: boolean;
  /** T94: the generated map's regional names; absent in saves made before T94, which keep numbered names. */
  readonly names?: NameChoice;
  /** T110: present only for the configurable rules identity; older options keep their shape. */
  readonly reinforcementDivisor?: ReinforcementDivisor;
  /** Opt-in T42/T114 island rules; earlier records omit this field. */
  readonly islandRules?: 1;
  /** T111 versioned larger-map prototype. */
  readonly regionCount?:72|96;
  /** T142: explicit defender preset;absence preserves historical rerolled ties. */
  readonly combatPreset?:'defender-v1';
  /** T190: a failed attack loses its country and ends the turn, with either tie rule; absence keeps today's rule. */
  readonly failedAttack?:'forfeit';
  /**
   * T180: the map type. Absent means Archipelago, so every earlier save, replay and record keeps
   * its board; `seed` resolves through `resolveMapType`. Saves store the resolved type, and an
   * Archipelago game stores no field at all (its options keep their earlier shape).
   */
  readonly mapType?: MapTypeChoice;
}

/** Typed error from option validation. */
export class OptionsError extends Error {
  constructor(message: string, readonly field?: string) {
    super(message);
    this.name = "OptionsError";
  }
}

/** The canonical defaults per the Options table (design/core-rules.md § Setup). */
export function defaultOptions(): GameOptions {
  return {
    seats: [
      { kind: "human" },
      { kind: "computer" },
      { kind: "computer" },
      { kind: "computer" },
    ],
    board: "generated",
    startingArmiesRange: "1-3",
    humanShare: 0,
    computerStrengths: ["Standard", "Standard", "Standard"],
    eventFrequency: "Normal",
    dominationWin: true,
    roundLimit: null,
    seed: 0,
    animationSpeed: "normal",
    sound: true,
    names: "seed",
  };
}

const SEED_MAX = 0xffffffff;

function parseStartingArmiesRange(value: unknown): StartingArmiesRange {
  if (value === "1-2" || value === "1-3" || value === "1-4") return value;
  throw new OptionsError(
    `startingArmiesRange must be "1-2", "1-3" or "1-4" (got ${JSON.stringify(value)})`,
    "startingArmiesRange",
  );
}

function parseHumanShare(value: unknown, seats: readonly SeatSpec[]): number {
  if (typeof value !== "number" || !Number.isInteger(value)) {
    throw new OptionsError(`humanShare must be an integer (got ${JSON.stringify(value)})`, "humanShare");
  }
  // Per design: a setting applies "per human seat". When no human seat is
  // present the field is irrelevant; the value is ignored (and any value,
  // including out-of-range, is accepted).
  if (!hasHuman(seats)) return value;
  if (value < MIN_HUMAN_SHARE || value > MAX_HUMAN_SHARE) {
    throw new OptionsError(
      `humanShare must be between ${MIN_HUMAN_SHARE} and ${MAX_HUMAN_SHARE} (got ${value})`,
      "humanShare",
    );
  }
  return value;
}

function parseComputerStrengths(
  value: unknown,
  seats: readonly SeatSpec[],
): readonly Difficulty[] {
  if (!Array.isArray(value)) {
    throw new OptionsError(
      `computerStrengths must be an array (got ${JSON.stringify(value)})`,
      "computerStrengths",
    );
  }
  const expected = seats.filter((s) => s.kind === "computer").length;
  if (value.length !== expected) {
    throw new OptionsError(
      `computerStrengths must have one entry per computer seat (got ${value.length}, expected ${expected})`,
      "computerStrengths",
    );
  }
  for (let i = 0; i < value.length; i++) {
    const v = value[i];
    // T184: the level names are Standard, Hard and Harder; legacy "Normal" keeps loading (every
    // released version wrote it) and "Easy" is rejected — no released version ever wrote it.
    if (v !== "Standard" && v !== "Hard" && v !== "Harder" && v !== "Normal") {
      throw new OptionsError(
        `computerStrengths[${i}] must be "Standard", "Hard", "Harder" or the legacy "Normal" (got ${JSON.stringify(v)})`,
        `computerStrengths[${i}]`,
      );
    }
  }
  return value as readonly Difficulty[];
}

function parseEventFrequency(value: unknown): EventFrequency {
  if (value === "Off" || value === "Rare" || value === "Normal" || value === "Often") return value;
  throw new OptionsError(
    `eventFrequency must be "Off", "Rare", "Normal" or "Often" (got ${JSON.stringify(value)})`,
    "eventFrequency",
  );
}

function parseRoundLimit(value: unknown): RoundLimit | null {
  if (value === null) return null;
  if (value === 20 || value === 30 || value === 40) return value;
  throw new OptionsError(
    `roundLimit must be null, 20, 30 or 40 (got ${JSON.stringify(value)})`,
    "roundLimit",
  );
}

function parseDominationWin(value: unknown): boolean {
  if (typeof value === "boolean") return value;
  throw new OptionsError(
    `dominationWin must be a boolean (got ${JSON.stringify(value)})`,
    "dominationWin",
  );
}

function parseSeed(value: unknown): number {
  if (typeof value !== "number" || !Number.isInteger(value)) {
    throw new OptionsError(`seed must be an integer (got ${JSON.stringify(value)})`, "seed");
  }
  if (value < 0 || value > SEED_MAX) {
    throw new OptionsError(
      `seed must be a 32-bit unsigned integer 0..${SEED_MAX} (got ${value})`,
      "seed",
    );
  }
  return value;
}

function parseBoard(value: unknown): "generated" {
  if (value === "generated") return value;
  throw new OptionsError(`board must be "generated" (got ${JSON.stringify(value)})`, "board");
}

function parseAnimationSpeed(value: unknown): AnimationSpeed {
  if (value === "slow" || value === "normal" || value === "fast") return value;
  throw new OptionsError(
    `animationSpeed must be "slow", "normal" or "fast" (got ${JSON.stringify(value)})`,
    "animationSpeed",
  );
}

function parseSound(value: unknown): boolean {
  if (typeof value === "boolean") return value;
  throw new OptionsError(`sound must be a boolean (got ${JSON.stringify(value)})`, "sound");
}

/**
 * Validate and normalise an unknown into a GameOptions record, throwing an
 * OptionsError with the offending field on any failure. Pure.
 */
export function validateGameOptions(value: unknown): GameOptions {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new OptionsError("options must be an object");
  }
  const obj = value as Record<string, unknown>;
  if (!("seats" in obj)) throw new OptionsError("missing field", "seats");
  let seats: readonly SeatSpec[];
  try {
    seats = validateSeats(obj.seats);
  } catch (e) {
    if (e instanceof SeatsError) throw new OptionsError(`seats: ${e.message}`, e.field);
    throw e;
  }
  for (const f of [
    "board",
    "startingArmiesRange",
    "humanShare",
    "computerStrengths",
    "eventFrequency",
    "dominationWin",
    "roundLimit",
    "seed",
    "animationSpeed",
    "sound",
  ] as const) {
    if (!(f in obj)) throw new OptionsError("missing field", f);
  }
  const options:GameOptions = {
    ...(Object.hasOwn(obj,'combatPreset')?{combatPreset:parseCombatPreset(obj.combatPreset)}:{}),
    ...(Object.hasOwn(obj,'failedAttack')?{failedAttack:parseFailedAttack(obj.failedAttack)}:{}),
    ...(Object.hasOwn(obj,"islandRules")?{islandRules:parseIslandRules(obj.islandRules)}:{}),
    ...(Object.hasOwn(obj,"regionCount")?{regionCount:parseRegionCount(obj.regionCount)}:{}),
    ...(Object.hasOwn(obj,"mapType")?{mapType:parseMapType(obj.mapType)}:{}),
    seats,
    board: parseBoard(obj.board),
    startingArmiesRange: parseStartingArmiesRange(obj.startingArmiesRange),
    humanShare: parseHumanShare(obj.humanShare, seats),
    computerStrengths: parseComputerStrengths(obj.computerStrengths, seats),
    eventFrequency: parseEventFrequency(obj.eventFrequency),
    dominationWin: parseDominationWin(obj.dominationWin),
    roundLimit: parseRoundLimit(obj.roundLimit),
    seed: parseSeed(obj.seed),
    animationSpeed: parseAnimationSpeed(obj.animationSpeed),
    sound: parseSound(obj.sound),
    ...(obj.names === undefined ? {} : {names: parseNames(obj.names)}),
    ...(obj.reinforcementDivisor === undefined && !Object.hasOwn(obj,"reinforcementDivisor") ? {} : {reinforcementDivisor: parseReinforcementDivisor(obj.reinforcementDivisor)}),
  };
  if(options.combatPreset!==undefined&&(options.islandRules!==1||options.humanShare!==0||options.reinforcementDivisor!==undefined))throw new OptionsError('Defender combat requires explicit island rules and neutral fixed-income options.','combatPreset');
  if(options.failedAttack!==undefined&&(options.islandRules!==1||options.humanShare!==0||options.reinforcementDivisor!==undefined))throw new OptionsError('The failed-attack rule requires explicit island rules and neutral fixed-income options.','failedAttack');
  return options;
}

function parseFailedAttack(value:unknown):'forfeit' {if(value==='forfeit')return value;throw new OptionsError('Unsupported failed-attack rule.','failedAttack');}
function parseCombatPreset(value:unknown):'defender-v1' {if(value==='defender-v1')return value;throw new OptionsError('Unsupported combat preset.','combatPreset');}

function parseNames(value: unknown): NameChoice {
  if (value === "seed" || value === "numbered" || (NAME_THEMES as readonly unknown[]).includes(value)) return value as NameChoice;
  throw new OptionsError(`names must be seed, numbered or one of ${NAME_THEMES.join(", ")} (got ${JSON.stringify(value)})`, "names");
}
export function parseReinforcementDivisor(value:unknown):ReinforcementDivisor {
 if(value===1||value===3||value===5||value===7)return value;
 throw new OptionsError('reinforcementDivisor must be 1, 3, 5 or 7.','reinforcementDivisor');
}

function parseIslandRules(value:unknown):1 {if(value===1)return 1;throw new OptionsError('Unsupported islandRules.','islandRules');}

export function parseMapType(value:unknown):MapTypeChoice {if((MAP_TYPE_CHOICES as readonly unknown[]).includes(value))return value as MapTypeChoice;throw new OptionsError(`mapType must be one of ${MAP_TYPE_CHOICES.join(", ")} (got ${JSON.stringify(value)})`,'mapType');}

export function parseRegionCount(value:unknown):72|96 {if(value===72||value===96)return value;throw new OptionsError('regionCount must be 72 or 96.','regionCount');}
