import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdir,mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {checkBadging,rcOfTag,requireSigningSecrets,versionCode} from '../../tools/android/release.mjs';
import {assemble} from '../../tools/android/assemble.mjs';

const tool=name=>fileURLToPath(new URL(`../../tools/android/${name}`,import.meta.url));

test('version code rises with every rc, patch, minor and major',()=>{
 const codes=[['0.6.0',0],['0.6.0',1],['0.6.0',98],['0.6.0',99],['0.6.1',0],['0.7.0',1],['0.99.99',99],['1.0.0',1]]
  .map(([version,rc])=>versionCode(version,rc));
 assert.equal(codes[0],60000);
 for(let i=1;i<codes.length;i++)assert.ok(codes[i]>codes[i-1],`${codes[i]} after ${codes[i-1]}`);
 for(const [version,rc] of [['0.100.0',1],['0.7.100',1],['0.7',1],['0.7.0-alpha',1],['0.7.0',100],['0.7.0',-1],['0.0.0',0]])
  assert.throws(()=>versionCode(version,rc),`${version} ${rc}`);
});

test('a release tag must name the package version and an rc',()=>{
 assert.equal(rcOfTag('v0.7.0-rc.1','0.7.0'),1);
 assert.equal(rcOfTag('v0.7.0-rc.98','0.7.0'),98);
 assert.throws(()=>rcOfTag('v0.7.0-rc.1','0.6.0'),/does not match the package version 0\.6\.0/);
 for(const tag of ['v0.7.0','v0.7.0-rc.0','v0.7.0-rc.99','v0.7.0-rc.01','v0.7.0-rc.1x','0.7.0-rc.1','v0.7.0-beta.1'])
  assert.throws(()=>rcOfTag(tag,'0.7.0'),tag);
});

test('the version script fails a mismatched tag and treats a branch as a dry run',async()=>{
 const {version}=JSON.parse(await readFile(new URL('../../package.json',import.meta.url),'utf8'));
 const run=env=>spawnSync(process.execPath,[tool('release-version.mjs')],{env:{PATH:process.env.PATH,...env},encoding:'utf8'});
 assert.match(run({GITHUB_REF_TYPE:'branch',GITHUB_REF_NAME:'claude/x'}).stdout,/rc=0/);
 assert.match(run({GITHUB_REF_TYPE:'tag',GITHUB_REF_NAME:`v${version}-rc.2`}).stdout,/rc=2/);
 const wrong=run({GITHUB_REF_TYPE:'tag',GITHUB_REF_NAME:'v99.0.0-rc.1'});
 assert.notEqual(wrong.status,0);assert.match(wrong.stderr,/does not match the package version/);
});

test('signing without a secret fails and names it, before anything is signed',()=>{
 assert.throws(()=>requireSigningSecrets({ANDROID_KEYSTORE_BASE64:'x'}),/ANDROID_KEYSTORE_PASSWORD/);
 assert.throws(()=>requireSigningSecrets({ANDROID_KEYSTORE_PASSWORD:'x',ANDROID_KEYSTORE_BASE64:''}),/ANDROID_KEYSTORE_BASE64/);
 requireSigningSecrets({ANDROID_KEYSTORE_BASE64:'x',ANDROID_KEYSTORE_PASSWORD:'y'});
 const run=spawnSync(process.execPath,[tool('sign-release.mjs'),'in','out'],{env:{PATH:process.env.PATH},encoding:'utf8'});
 assert.notEqual(run.status,0);
 assert.match(run.stderr,/Missing signing secret: ANDROID_KEYSTORE_BASE64, ANDROID_KEYSTORE_PASSWORD/);
});

test('badging rejects a wrong ID, version, ABI or a debuggable APK',()=>{
 const want={versionName:'0.7.0',versionCode:70001,abi:'arm64-v8a'};
 const good="package: name='io.github.diegoami.malpaco' versionCode='70001' versionName='0.7.0' platformBuildVersionName='16'\nnative-code: 'arm64-v8a'\n";
 assert.equal(checkBadging(good,want).debuggable,false);
 for(const [bad,message] of [[good+'application-debuggable\n',/debuggable/],[good.replace("malpaco'","malpaco.debug'"),/Application ID/],
  [good.replace('70001','1'),/Version code/],[good.replace("'0.7.0'","'1.0'"),/Version name/],[good.replace("'arm64-v8a'","'arm64-v8a' 'x86_64'"),/Native code/]])
  assert.throws(()=>checkBadging(bad,want),message);
});

test('the assembled pre-release has the published names and sums, and no x86_64 APK',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'assemble-'));t.after(()=>rm(dir,{recursive:true,force:true}));
 await mkdir(join(dir,'signed'));await mkdir(join(dir,'windows'));
 for(const name of ['signed/arm64-v8a.apk','signed/x86_64.apk','web.tar.gz','windows/README-WINDOWS.txt',
  'windows/malpaco-0.7.0-windows-x64-setup.exe','windows/malpaco-0.7.0-windows-x64-portable.exe'])await writeFile(join(dir,name),name);
 const files=await assemble({version:'0.7.0',signed:join(dir,'signed'),web:join(dir,'web.tar.gz'),windows:join(dir,'windows'),output:join(dir,'out')});
 assert.deepEqual(files,['INSTALL-0.7.0.txt','README-WINDOWS-0.7.0.txt','malpaco-0.7.0-android-arm64.apk','malpaco-0.7.0-android-arm64.apk.sha256',
  'malpaco-0.7.0-playable.tar.gz','malpaco-0.7.0-playable.tar.gz.sha256','malpaco-0.7.0-windows-x64-portable.exe',
  'malpaco-0.7.0-windows-x64-setup.exe','malpaco-0.7.0-windows-x64.sha256']);
 let checked=0;
 for(const sums of files.filter(n=>n.endsWith('.sha256')))for(const line of (await readFile(join(dir,'out',sums),'utf8')).trim().split('\n')){
  const [hash,name]=line.split('  ');
  assert.equal(hash,createHash('sha256').update(await readFile(join(dir,'out',name))).digest('hex'),name);checked++;
 }
 assert.equal(checked,4);
 const notes=await readFile(join(dir,'out/INSTALL-0.7.0.txt'),'utf8');
 assert.match(notes,/Android saves are kept in app-private device storage/);
 assert.match(notes,/clearing WebView site data and installing a later build signed with the same key keep/);
 assert.match(notes,/Clearing app\s+data or uninstalling removes them/);
});
