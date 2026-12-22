import {validateGameOptions} from './options';
import type {GameOptions} from './options';
import {islandRules} from './state';
import type {RuleSet} from './types';
import type {MatchIdentity} from './match-save';
/** T142 owner-approved symmetric variant of the verified original tie advantage.
 * Economics,cards,events,gates,forfeit and setup remain the current island rules.
 * The old constructor/identity is immutable;only this explicit factory changes ties.
 */
export function defenderIslandRules(options:GameOptions):RuleSet {
 const o=validateGameOptions(options);if(o.combatPreset!=='defender-v1')throw Error('Defender preset must be explicit.');if(o.failedAttack!==undefined)throw Error('The failed-attack rule needs its distinct rules factory.');
 const {combatPreset:_preset,...legacy}=o,base=islandRules(legacy);
 return {...base,id:'island-defender-v1',combat:{...base.combat,ties:'defender'}};
}
const identity=(version:2|3):MatchIdentity=>Object.freeze({boardGenerator:Object.freeze({id:'geographic',version}),rules:Object.freeze({id:'island-defender',version:1}),actionSchemaVersion:5});
export const GEOGRAPHIC_DEFENDER_MATCH_IDENTITY=identity(2),GEOGRAPHIC_V3_DEFENDER_MATCH_IDENTITY=identity(3);
export function defenderMatchIdentity(version:2|3):MatchIdentity {if(version!==2&&version!==3)throw Error('Unsupported defender generator.');return version===2?GEOGRAPHIC_DEFENDER_MATCH_IDENTITY:GEOGRAPHIC_V3_DEFENDER_MATCH_IDENTITY;}

/** T190 (owner decisions #499, decision 7): the original's failed attack, with either tie rule.
 * C-CMB-09 (isle-wars-archaeology, manual/pro/reference.md): the source country goes to the
 * defender's owner with one army, the turn ends and the capture-card flag clears. Everything
 * else is the island rules with the same tie rule.
 */
export function forfeitIslandRules(options:GameOptions):RuleSet {
 const o=validateGameOptions(options);if(o.failedAttack!=='forfeit')throw Error('The failed-attack rule must be explicit.');
 const {failedAttack:_failed,...kept}=o,defender=o.combatPreset==='defender-v1',base=defender?defenderIslandRules(kept):islandRules(kept);
 return {...base,id:defender?'island-defender-forfeit-v1':'island-forfeit-v1',combat:{...base.combat,failurePenalty:'forfeit'}};
}
/** The island rules an options record names: either tie rule, with or without the forfeit. */
export function islandRulesFor(options:GameOptions):RuleSet {
 return options.failedAttack!==undefined?forfeitIslandRules(options):options.combatPreset!==undefined?defenderIslandRules(options):islandRules(options);
}
export type ForfeitRulesId='island-forfeit'|'island-defender-forfeit';
export type ForfeitGeneratorVersion=2|3|4|5;
/** [designed] T190 storage protocol: two new rules ids, each on every generator new games use
 * (geographic/2 and /3 Archipelago, /4 Pangea, /5 Continents). Searched the identities in
 * match-save.ts and above: none names a failed-attack rule, and all of them keep their bytes.
 */
const forfeitIdentities=(id:ForfeitRulesId):Readonly<Record<ForfeitGeneratorVersion,MatchIdentity>>=>{
 const at=(version:ForfeitGeneratorVersion):MatchIdentity=>Object.freeze({boardGenerator:Object.freeze({id:'geographic',version}),rules:Object.freeze({id,version:1}),actionSchemaVersion:5});
 return Object.freeze({2:at(2),3:at(3),4:at(4),5:at(5)});
};
const FORFEIT_IDENTITIES:Readonly<Record<ForfeitRulesId,Readonly<Record<ForfeitGeneratorVersion,MatchIdentity>>>>=Object.freeze({'island-forfeit':forfeitIdentities('island-forfeit'),'island-defender-forfeit':forfeitIdentities('island-defender-forfeit')});
export const isForfeitRulesId=(id:unknown):id is ForfeitRulesId=>id==='island-forfeit'||id==='island-defender-forfeit';
export function forfeitMatchIdentity(version:ForfeitGeneratorVersion,id:ForfeitRulesId):MatchIdentity {
 if(version!==2&&version!==3&&version!==4&&version!==5)throw Error('Unsupported forfeit generator.');
 return FORFEIT_IDENTITIES[id][version];
}
