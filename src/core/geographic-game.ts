import {generateGeographicBoardWithRng,nameGeographicMap,PANGEA_GENERATOR,CONTINENTS_GENERATOR} from './geographic-board';
import type {GeographicGenerator,MapGenerator} from './geographic-board';
import {DeterministicRng} from './rng';
import {createGameWithRng} from './setup';
import {validateGameOptions,resolveMapType} from './options';
import {victoryRules} from './state';
import {nameMap,loreRng} from './lore-names';
import type {GameOptions,MapType} from './options';
import type {GameState,RuleSet,RngSnapshot} from './types';
import type {IslandGeography,GeographyFailure} from './island-geography';
import type {PangeaGeography} from './pangea-geography';
import type {ContinentsGeography} from './continents-geography';

/** The accepted geometry of any generated map: islands (Archipelago) or landmasses of macroregions. */
export type MatchGeography=IslandGeography|PangeaGeography|ContinentsGeography;
interface Metadata {attempts:number;failures:GeographyFailure[];rng:RngSnapshot}
export type GeographicGameResult =
 | ({ok:true;state:GameState;geography:MatchGeography}&Metadata)
 | ({ok:false;errors:string[]}&Metadata);

/** T180: the generator a map type is built with; Archipelago keeps the caller's (1, 2 or 3). */
export function mapGeneratorFor(mapType:MapType,archipelago:GeographicGenerator):MapGenerator {
 return mapType==='pangea'?PANGEA_GENERATOR:mapType==='continents'?CONTINENTS_GENERATOR:archipelago;
}

/** Existing modern rules/deal, on the same stream after accepted geography.
 * T180: generators 4 (Pangea) and 5 (Continents) take the options' resolved map type and are
 * always lore-named (T179) from their own stream, so the deal draws as it would for a numbered map.
 */
export function createGeographicGame(options:GameOptions,rules:RuleSet=victoryRules(options),generationOptions:{attempts?:number}={},generator:MapGenerator=1):GeographicGameResult {
  const validated=validateGameOptions(options),rng=new DeterministicRng(validated.seed),mapType=resolveMapType(validated.mapType,validated.seed);
  if((generator===PANGEA_GENERATOR)!==(mapType==='pangea')||(generator===CONTINENTS_GENERATOR)!==(mapType==='continents'))throw Error(`Map type ${mapType} does not match generator ${generator}.`);
  if(generator===PANGEA_GENERATOR||generator===CONTINENTS_GENERATOR){
   const board=generator===PANGEA_GENERATOR?generateGeographicBoardWithRng(rng,{...generationOptions,regionCount:validated.regionCount??46},PANGEA_GENERATOR):generateGeographicBoardWithRng(rng,{...generationOptions,regionCount:validated.regionCount??46},CONTINENTS_GENERATOR);
   if(!board.ok)return {...board,errors:[`${mapType==='pangea'?'Pangea':'Continents'} generation exhausted its ${board.attempts}-attempt budget. Retry with another seed.`,...board.failures.flatMap(f=>f.constraints)]};
   const map=nameMap(board.map,loreRng(validated.seed));
   const created=createGameWithRng(validated,rng,()=>({ok:true,map}),rules,true);
   const metadata={attempts:board.attempts,failures:board.failures,rng:rng.snapshot()};
   if(!created.ok)return {...created,...metadata};
   return {...created,...metadata,geography:board.geography};
  }
  if(generator===3&&(validated.regionCount===undefined||validated.names!=='numbered'))throw Error('Larger-map prototype requires explicit regionCount and numbered names.');
  if(generator!==3&&validated.regionCount!==undefined)throw Error('Map size requires geographic/3.');
  const board=generateGeographicBoardWithRng(rng,{...generationOptions,...(generator===3?{regionCount:validated.regionCount}:{})},generator);
  if(!board.ok)return {...board,errors:[
    `Geographic board generation exhausted its ${board.attempts}-attempt budget. Retry with another seed.`,
    ...board.failures.flatMap(f=>f.constraints),
  ]};
  const created=createGameWithRng(validated,rng,()=>({ok:true,map:nameGeographicMap(board.map,validated.names??'numbered',validated.seed)}),rules,generator===3);
  const metadata={attempts:board.attempts,failures:board.failures,rng:rng.snapshot()};
  if(!created.ok)return {...created,...metadata};
  return {...created,...metadata,geography:board.geography};
}
