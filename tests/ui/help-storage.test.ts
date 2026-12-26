import {expect,it,vi} from 'vitest';
import {readFileSync} from 'node:fs';

vi.mock('../../src/ui/dom',()=>({h:()=>({append(){},addEventListener(){}})}));
vi.mock('../../src/ui/icons',()=>({glyph:()=>({})}));
import {HOW_TO} from '../../src/ui/help';

const help=HOW_TO.map(([title,copy])=>`${title}: ${copy}`).join('\n');
const guide=readFileSync('docs/play.md','utf8');
const android=readFileSync('docs/android.md','utf8');

it('Help and the player guide explain the Android private snapshot, import and visible failure',()=>{
 for(const words of ['Android app','private device storage','restored before play starts','failed save keeps the last good record'])
  expect(help).toContain(words);
 for(const words of ['Android app','private device storage','Existing browser data from an earlier app version is imported','checked and restored before the game starts','WebView site data is cleared','same app','last good record','visible warning'])
  expect(guide).toContain(words);
 expect(android).toContain('Durable saved data (T198)');
 expect(android).toContain('test-snapshot.mjs');
 expect(android).toContain('storage-upgrade-smoke.mjs');
});
