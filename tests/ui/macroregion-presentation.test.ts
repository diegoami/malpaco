// T181: Continents and Pangea drawings carry one coast per landmass and one border per pair of
// neighbouring macroregions; archipelago drawings carry neither.
import {describe,expect,it} from 'vitest';
import {CONTINENTS_GENERATOR,generateGeographicBoard,PANGEA_GENERATOR} from '../../src/core/geographic-board';
import {derivePresentation} from '../../src/ui/generatedGeographyPresentation';
import type {AcceptedGeometry} from '../../src/ui/generatedGeographyPresentation';

const board=(mapType:'continents'|'pangea',seed:number,regionCount:46|72|96)=>{
 const r=mapType==='pangea'?generateGeographicBoard(seed,{regionCount},PANGEA_GENERATOR):generateGeographicBoard(seed,{regionCount},CONTINENTS_GENERATOR);
 if(!r.ok)throw Error(`${mapType} ${seed} failed`);return r;
};
describe('T181 landmass drawing',()=>{
 for(const [mapType,seed,size] of [['continents',3,46],['pangea',3,46],['continents',3,96],['pangea',3,96]] as const)it(`${mapType} seed ${seed} at ${size}: one border per macroregion adjacency, one coast per landmass`,()=>{
  const r=board(mapType,seed,size),map=r.map,t=performance.now(),drawing=derivePresentation(r.geography as AcceptedGeometry);
  console.log(mapType,size,Math.round(performance.now()-t),'ms');
  const macro=new Map(map.provinces.map(p=>[p.id,p.island])),pairs=new Set(map.provinces.flatMap(p=>p.borders.filter(b=>macro.get(b)!==p.island).map(b=>[p.island,macro.get(b)!].sort().join('|'))));
  expect(drawing.macroBorders!.map(b=>b.between.join('|')).sort()).toEqual([...pairs].sort());
  for(const b of drawing.macroBorders!)expect(b.lines.length).toBeGreaterThan(0);
  const geography=r.geography as AcceptedGeometry;
  expect(drawing.landmasses!.map(l=>l.id)).toEqual(geography.landmasses!.map(l=>l.id));
  drawing.landmasses!.forEach((l,j)=>expect(l.coast.length).toBe(geography.landmasses![j]!.coast.length));
 },120000);
});
