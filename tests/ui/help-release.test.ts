import {expect,it,vi} from 'vitest';
import {readFileSync} from 'node:fs';

vi.mock('../../src/ui/dom',()=>({h:()=>({append(){},addEventListener(){}})}));
vi.mock('../../src/ui/icons',()=>({glyph:()=>({})}));
import {HOW_TO} from '../../src/ui/help';

// T193: Help and the player guide cover the three 0.7.0 player-facing changes.
const settings=HOW_TO.find(([title])=>title==='Settings')?.[1]??'';
const guide=readFileSync('docs/play.md','utf8');

it('Help explains computer strength, the failed-attack setting and the suggestion line',()=>{
 for(const words of ['their strength (Standard, or Hard: a table of three different computers)','Failed attack','Attacker keeps its country','Attacker loses it (original)','suggests one to try after your 1st, 4th, 7th, ... finished game','its × hides it until the launcher is shown again'])expect(settings).toContain(words);
});

it('the player guide covers the same three changes and says a kept game keeps its choices',()=>{
 for(const words of ['Computer strength','Hard is a table of three different computers, not one stronger player','a kept game keeps its strength','Failed attack','Attacker loses it (original)','a kept game keeps its rule','Suggestion line','after your 1st, 4th, 7th, ... finished game'])expect(guide).toContain(words);
});
