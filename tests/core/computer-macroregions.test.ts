import {expect,test} from 'vitest';
import * as core from '../../src/core';

// T182 (#487): the adopted computer (T141's decideTacticalAction) on hand-built
// macroregion positions. One landmass, so every entrance into a macroregion is a
// land border (no sea lanes at all), as on Pangea and inside a Continents landmass.
// Each pair of candidate captures has equal odds (same source and target armies);
// the retained script's tie-break picks the capture that does not touch a
// macroregion, so a preference for the other one comes from the macroregion value.
type Region={id:string;bonus:number;provinces:string[]};
function position(armies:Record<string,number>,owners:Record<string,string>,edges:[string,string][],regions:Region[]):core.GameState {
 const ids=Object.keys(armies),regionOf=(id:string)=>regions.find(r=>r.provinces.includes(id))!.id;
 const map:core.GameMap={id:'macroregions',name:'Macroregion positions',bounds:{x:0,y:0,width:100,height:100},
  islands:regions.map(r=>({...r,name:r.id,landmass:'land'})),landmasses:[{id:'land',name:'Land',macroregions:regions.map(r=>r.id)}],
  provinces:ids.map(id=>({id,name:id,island:regionOf(id),borders:edges.flatMap(([a,b])=>a===id?[b]:b===id?[a]:[]),seaLanes:[],polygon:[],labelAt:[0,0]}))};
 expect(core.landmassErrors(map)).toEqual([]);
 // Entrances are land borders across macroregions, never sea lanes.
 expect(map.provinces.some(p=>p.borders.some(n=>regionOf(n)!==p.island))).toBe(true);
 const rules=core.victoryRules();
 const s=core.newGame(map,{...rules,victoryOptions:{...rules.victoryOptions!,dominationWin:false}},
  [{id:'own',name:'Own',kind:'computer',eliminated:false},{id:'enemy',name:'Enemy',kind:'computer',eliminated:false},{id:'third',name:'Third',kind:'computer',eliminated:false}],182);
 s.ownerOf={...owners};s.armies={...armies};s.currentPlayer=0;s.history=[];s.phase='attack';s.reinforcementPool=0;
 return s;
}
const decide=(s:core.GameState)=>core.decideTacticalAction(core.computerView(s));
const own=(...ids:string[])=>Object.fromEntries(ids.map(id=>[id,'own']));
const enemy=(...ids:string[])=>Object.fromEntries(ids.map(id=>[id,'enemy']));
const third=(...ids:string[])=>Object.fromEntries(ids.map(id=>[id,'third']));

/** `c` takes `n` and completes macroregion `goal`; `a` takes `m`, which completes nothing. */
function completing(goalBonus:number){
 return position({a:5,c:5,m:1,n:1,z:1,e1:1,e2:1,h1:3,h2:3},
  {...own('a','c','h1','h2'),...enemy('m','n','z'),...third('e1','e2')},
  [['a','m'],['c','n'],['a','c'],['m','z'],['n','e1'],['e1','e2'],['h1','a'],['h2','c'],['h1','h2'],['z','e2']],
  [{id:'goal',bonus:goalBonus,provinces:['c','n']},{id:'other',bonus:3,provinces:['a','m','z']},
   {id:'east',bonus:2,provinces:['e1','e2']},{id:'home',bonus:2,provinces:['h1','h2']}]);
}
test('completing a macroregion is preferred over an equal capture that completes nothing',()=>{
 const s=completing(4),v=core.computerView(s);
 expect(v.attackPairs).toEqual(expect.arrayContaining([{kind:'attack',from:'a',to:'m'},{kind:'attack',from:'c',to:'n'}]));
 expect(core.decideComputerAction(v)).toEqual({kind:'attack',from:'a',to:'m'});
 expect(decide(s)).toEqual({kind:'attack',from:'c',to:'n'});
 // Control: the same board with a worthless macroregion no longer prefers it.
 expect(decide(completing(0))).toEqual({kind:'attack',from:'a',to:'m'});
});

/** `enemy` holds macroregion `held` complete; `s` can break it at `q1`, `a` can take `m`, which breaks nothing
 * (`open` also has third's `y`). Both targets have one enemy neighbour of one army behind them. */
function breaking(heldBonus:number){
 return position({a:5,s:5,m:1,z:1,y:1,q1:1,q2:1,t1:1,t2:1,h1:3,h2:3},
  {...own('a','s','h1','h2'),...enemy('m','z','q1','q2'),...third('y','t1','t2')},
  [['a','m'],['s','q1'],['a','s'],['m','z'],['q1','q2'],['z','y'],['q2','t1'],['t1','t2'],['y','t2'],['h1','a'],['h2','s'],['h1','h2']],
  [{id:'held',bonus:heldBonus,provinces:['q1','q2']},{id:'open',bonus:3,provinces:['m','z','y']},
   {id:'base',bonus:2,provinces:['a','s','h1','h2']},{id:'far',bonus:2,provinces:['t1','t2']}]);
}
test("breaking an opponent's complete macroregion is preferred at equal odds",()=>{
 const s=breaking(4),v=core.computerView(s);
 expect(v.attackPairs).toEqual(expect.arrayContaining([{kind:'attack',from:'a',to:'m'},{kind:'attack',from:'s',to:'q1'}]));
 expect(core.decideComputerAction(v)).toEqual({kind:'attack',from:'a',to:'m'});
 expect(decide(s)).toEqual({kind:'attack',from:'s',to:'q1'});
 expect(decide(breaking(0))).toEqual({kind:'attack',from:'a',to:'m'});
});
