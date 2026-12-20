import {expect,it,vi} from 'vitest';
import {readFileSync} from 'node:fs';

vi.mock('../../src/ui/dom',()=>({h:()=>({append(){},addEventListener(){}})}));
vi.mock('../../src/ui/icons',()=>({glyph:()=>({})}));
import {HOW_TO,computerStrengthText} from '../../src/ui/help';

// T188: Help names the running game's computer strength, and says what Hard is.
const entry=(title:string)=>HOW_TO.find(([t])=>t===title)?.[1]??'';
const guide=readFileSync('docs/play.md','utf8');

it('names the strength of the running game, by its computer seats',()=>{
 expect(computerStrengthText(['Standard','Standard','Standard'])).toBe('The computers play at Standard strength.');
 expect(computerStrengthText(['Normal','Normal'])).toBe('The computers play at Standard strength.');
 expect(computerStrengthText([])).toBe('There are no computer players in this game.');
 const hard=computerStrengthText(['Hard','Hard','Hard']);
 expect(hard).toContain('The computers play at Hard strength.');
 expect(hard).toContain('different table, not a stronger computer');
 expect(hard).not.toContain('Standard strength');
 expect(computerStrengthText(['Hard','Standard','Hard'])).toContain('2 of 3 computers play at Hard strength');
});

it('Help and the player guide name the setting and say Hard is a table',()=>{
 for(const words of ['their strength (Standard, or Hard: a table of three different computers)'])expect(entry('Settings')).toContain(words);
 for(const words of ['Computer strength','Hard is a table of three different computers, not one stronger player','a kept game keeps its strength'])expect(guide).toContain(words);
});
