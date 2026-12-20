import {expect,test} from 'vitest';
import * as core from '../../src/core';
import corpus from '../../fixtures/arena/standard-060.json';
import type * as Policies from '../../tools/arena/policies';
import type {ComputerStrategicView} from '../../src/core/computer-view';

const policyModules=import.meta.glob('../../tools/arena/policies.ts',{eager:true});
function policies():typeof Policies {const api=Object.values(policyModules)[0];expect(api).toHaveProperty('decideArenaPolicy',expect.any(Function));return api as typeof Policies;}
// T188: Hard is the table of hard-c1, hard-c2x and hard-c3 and no longer returns Standard's action;
// the levels that are Standard's are Standard, the legacy Normal and Harder (T189 wires it).
const LEVELS=['Standard','Harder','Normal'] as const;

test('each recorded view returns its recorded Standard action, whichever Standard level asks',()=>{
  expect(corpus.cases.length).toBeGreaterThanOrEqual(30);
  for(const row of corpus.cases)for(const level of LEVELS)
    expect(core.decideLevelAction(level,row.view as ComputerStrategicView),`${level} on ${row.name}`).toEqual(row.action);
},30_000);

test('the corpus covers every decision kind, all three map types and both region counts',()=>{
  // Names are `{mapType}-{regions}-s{seed}-{kind}-{step}`; the kind is the second-to-last segment.
  const kindOf=(name:string)=>{const parts=name.split('-');return parts[parts.length-2]!;};
  const kinds=new Set(corpus.cases.map(row=>kindOf(row.name)));
  for(const kind of ['cards','discard','raid','reinforce','attack','capture','redeploy'])expect(kinds.has(kind),`kind ${kind}`).toBe(true);
  const mapTypes=new Set(corpus.cases.map(row=>row.name.split('-')[0]!));
  for(const mapType of ['arch','cont','pangea'])expect(mapTypes.has(mapType),`map type ${mapType}`).toBe(true);
  const regions=new Set(corpus.cases.map(row=>row.name.split('-')[1]));
  expect(regions.has('46')).toBe(true);
  expect(regions.has('96')).toBe(true);
});

test('the standard-v1 registry entry matches the corpus provenance at v0.6.0',()=>{
  const descriptor=policies().POLICY_DESCRIPTORS['standard-v1'];
  expect(descriptor!.sourceCommit).toBe(corpus.sourceCommit);
  expect(descriptor!.sourceCommit).toBe('73093c3201d9cb94a7f5ac28c666152ee76b390f');
  expect(descriptor!.sourceHashes).toEqual(corpus.sourceHashes);
});
