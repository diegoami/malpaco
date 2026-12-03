import {generateLargerIslandGeographyWithRng} from './island-geography-v3';
import {DeterministicRng} from './rng';
import {generateIslandGeographyWithRng} from './island-geography';
import {generateIslandGeographyV2WithRng} from './island-geography-v2';
import type {GeographyResult} from './island-geography';
import type {GameMap, Province} from './types';
import {flavourNames,themeFor} from './flavour-names';
import {generatePangeaWithRng} from './pangea-geography';
import type {PangeaGeographyResult,PangeaRegionCount} from './pangea-geography';
import {generateContinentsWithRng} from './continents-geography';
import type {ContinentsGeographyResult,ContinentsRegionCount} from './continents-geography';
import type {NameChoice} from './flavour-names';

export type GeographicBoardResult =
  | (Extract<GeographyResult,{ok:true}> & {map:GameMap})
  | Extract<GeographyResult,{ok:false}>;

/** T35: already reserved T34 crossings become the authoritative playable edges.
 * C-BON-02 / decision 12; T24 contract.mjs bonus constraint: size/2 plus distinct
 * entrance countries, minimum 2. Positions stay Q2048.
 */
/** `generator` 1 is the frozen T34 witness generator; 2 is T95's grown islands (saves record which). */
export type GeographicGenerator=1|2|3;
/** T177: generator 4 is Pangea (pangea-geography.ts): one landmass of 46, 72 or 96 regions in macroregions.
 * Not yet reachable from the launcher or saves (T180); 1–3 are unchanged. */
export const PANGEA_GENERATOR=4;
/** T178: generator 5 is Continents (continents-geography.ts): several landmasses of 46, 72 or 96 regions
 * in all, joined by ocean routes. Not yet reachable from the launcher or saves (T180). */
export const CONTINENTS_GENERATOR=5;
export type MapGenerator=GeographicGenerator|typeof PANGEA_GENERATOR|typeof CONTINENTS_GENERATOR;
export type PangeaBoardResult=PangeaGeographyResult;
export type ContinentsBoardResult=ContinentsGeographyResult;
export function generateGeographicBoardWithRng(rng:DeterministicRng,options?:{attempts?:number;regionCount?:72|96},generator?:GeographicGenerator):GeographicBoardResult;
export function generateGeographicBoardWithRng(rng:DeterministicRng,options:{attempts?:number;regionCount?:PangeaRegionCount},generator:typeof PANGEA_GENERATOR):PangeaBoardResult;
export function generateGeographicBoardWithRng(rng:DeterministicRng,options:{attempts?:number;regionCount?:ContinentsRegionCount},generator:typeof CONTINENTS_GENERATOR):ContinentsBoardResult;
export function generateGeographicBoardWithRng(rng:DeterministicRng,options:{attempts?:number;regionCount?:PangeaRegionCount}={},generator:MapGenerator=1):GeographicBoardResult|PangeaBoardResult|ContinentsBoardResult {
  if(generator===PANGEA_GENERATOR)return generatePangeaWithRng(rng,options.regionCount??46,options);
  if(generator===CONTINENTS_GENERATOR)return generateContinentsWithRng(rng,options.regionCount??46,options);
  if(generator===3&&options.regionCount!==72&&options.regionCount!==96)throw Error('Larger geography requires 72 or 96 regions.');
  const partial=generator===3?generateLargerIslandGeographyWithRng(rng,options.regionCount as 72|96,options):generator===2?generateIslandGeographyV2WithRng(rng,options):generateIslandGeographyWithRng(rng,options);
  if(!partial.ok)return partial;
  const g=partial.geography;
  const provinces:Province[]=g.provinces.map((p,i)=>({
    id:p.id,name:`Country ${i+1}`,island:p.island,
    polygon:p.polygon.map(([x,y])=>[x,y] as const),labelAt:[...p.labelAt] as const,
    borders:[...p.borders],
    seaLanes:g.entranceReservations.flatMap(r=>r.from===p.id?[r.to]:r.to===p.id?[r.from]:[]),
  }));
  const map:GameMap={id:`geographic-${generator}-${generator===3?options.regionCount+'-':''}${g.seed}`,name:'Geographic islands',bounds:{...g.bounds},provinces,
    islands:g.islands.map((island,i)=>({id:island.id,name:`Island ${i+1}`,provinces:[...island.provinces],
      bonus:Math.max(2,Math.floor(island.provinces.length/2)+provinces.filter(p=>p.island===island.id&&p.seaLanes.length>0).length),
    })),
  };
  return {...partial,map};
}

export function generateGeographicBoard(seed:number,options?:{attempts?:number;regionCount?:72|96},generator?:GeographicGenerator):GeographicBoardResult;
export function generateGeographicBoard(seed:number,options:{attempts?:number;regionCount?:PangeaRegionCount},generator:typeof PANGEA_GENERATOR):PangeaBoardResult;
export function generateGeographicBoard(seed:number,options:{attempts?:number;regionCount?:ContinentsRegionCount},generator:typeof CONTINENTS_GENERATOR):ContinentsBoardResult;
export function generateGeographicBoard(seed:number,options:{attempts?:number;regionCount?:PangeaRegionCount}={},generator:MapGenerator=1):GeographicBoardResult|PangeaBoardResult|ContinentsBoardResult {
  if(generator===PANGEA_GENERATOR)return generateGeographicBoardWithRng(new DeterministicRng(seed),options,PANGEA_GENERATOR);
  if(generator===CONTINENTS_GENERATOR)return generateGeographicBoardWithRng(new DeterministicRng(seed),options,CONTINENTS_GENERATOR);
  return generateGeographicBoardWithRng(new DeterministicRng(seed),options as {attempts?:number;regionCount?:72|96},generator);
}

/** T94: rename a generated map's islands and countries from a theme; numbered keeps the map as it is. */
export function nameGeographicMap(map:GameMap,choice:NameChoice,seed:number):GameMap {
  const theme=themeFor(choice,seed);
  if(!theme)return map;
  const area=(id:string)=>map.provinces.filter(p=>p.island===id).reduce((sum,p)=>sum+Math.abs(p.polygon.reduce((a,[x,y],i)=>{const [u,v]=p.polygon[(i+1)%p.polygon.length]!;return a+x*v-u*y;},0)),0);
  const names=flavourNames(theme,seed,map.islands.map(i=>({id:i.id,provinces:i.provinces,area:area(i.id)})));
  return {...map,provinces:map.provinces.map(p=>({...p,name:names.provinces[p.id]!})),islands:map.islands.map(i=>({...i,name:names.islands[i.id]!}))};
}
