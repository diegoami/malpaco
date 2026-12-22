// Save format: a versioned wrapper around a GameOptions object, plain
// readable JSON. C-SET-05 (change, decision 2): a saved game is settings +
// seed + the action list, restored by replaying them. C-SET-07 (change):
// every stored file carries a format version, and a file that fails
// validation (wrong version, missing field, value out of range) is ignored
// and the defaults are used. Plain, readable storage; no obfuscation.

import { OptionsError, SAVE_FORMAT_VERSION, validateGameOptions, type GameOptions } from "./options";

/** Typed error from save-format validation. The field is the offending field, if known. */
export class SaveFormatError extends Error {
  constructor(message: string, readonly field?: string) {
    super(message);
    this.name = "SaveFormatError";
  }
}

/**
 * Serialize a GameOptions object to plain JSON, wrapped with the format
 * version. Pure: deterministic and dependency-free.
 */
export const DEFENDER_OPTIONS_SAVE_VERSION=2;
/** [designed] T190: options with the failed-attack rule. A released reader ignores fields it does not
 * know, so under version 1 or 2 it would silently drop the rule; it refuses version 3 instead. */
export const FORFEIT_OPTIONS_SAVE_VERSION=3;
const optionsSaveVersion=(options:GameOptions):number=>options.failedAttack!==undefined?FORFEIT_OPTIONS_SAVE_VERSION:options.combatPreset!==undefined?DEFENDER_OPTIONS_SAVE_VERSION:SAVE_FORMAT_VERSION;
export function serializeOptions(options: GameOptions): string {
  const payload = { version: optionsSaveVersion(options), options };
  return JSON.stringify(payload);
}

/**
 * Deserialize a plain JSON string back to a GameOptions object. Throws a
 * typed SaveFormatError with the offending field on any failure. Pure.
 */
export function deserializeOptions(text: string): GameOptions {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new SaveFormatError("save file is not valid JSON");
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    throw new SaveFormatError("save file is not an object");
  }
  const obj = parsed as Record<string, unknown>;
  if (!("version" in obj)) {
    throw new SaveFormatError("missing field", "version");
  }
  if (obj.version !== SAVE_FORMAT_VERSION && obj.version !== DEFENDER_OPTIONS_SAVE_VERSION && obj.version !== FORFEIT_OPTIONS_SAVE_VERSION) {
    throw new SaveFormatError(
      `unsupported save format version: got ${JSON.stringify(obj.version)}, expected ${SAVE_FORMAT_VERSION}`,
      "version",
    );
  }
  if (!("options" in obj)) {
    throw new SaveFormatError("missing field", "options");
  }
  try {
    const options=validateGameOptions(obj.options);
    if(obj.version!==optionsSaveVersion(options))throw new SaveFormatError('Combat rules do not match options format version.','version');
    return options;
  } catch (e) {
    if (e instanceof OptionsError) throw new SaveFormatError(`options: ${e.message}`, e.field);
    throw e;
  }
}