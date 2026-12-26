#!/usr/bin/env node
// T198: on an Android emulator, prove a signed debug update over an earlier install keeps the
// match, scoreboard and settings after WebView storage was cleared. Builds two same-key debug
// APKs with rising version codes, then runs the Playwright/WebView flow in storage-upgrade.ts.
import {spawnSync,execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {copyFile,mkdir,readFile,readdir,rm,stat,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {parseArgs} from 'node:util';
import {build} from 'vite';
import {root,toolchainEnv} from './toolchain.mjs';
import {versionCode} from './release.mjs';

const {values}=parseArgs({options:{serial:{type:'string'}},allowPositionals:false});
if(!values.serial?.match(/^emulator-\d+$/))throw Error('Use --serial emulator-N on a dedicated booted test emulator.');
if(execFileSync('git',['status','--porcelain'],{cwd:root,encoding:'utf8'}).trim())throw Error('Commit the source before recording a storage proof.');
const sourceCommit=execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim();
const out=join(root,'artifacts',`T198-storage-${sourceCommit.slice(0,12)}-${Date.now()}`);
await mkdir(out,{recursive:true});
const env=await toolchainEnv();
env.CARGO_TARGET_DIR=join(root,'artifacts/T198-cargo-target');
const sdk=env.ANDROID_HOME,adb=join(sdk,'platform-tools/adb'),serial=values.serial;
const {version}=JSON.parse(await readFile(join(root,'package.json'),'utf8'));
const codes=[versionCode(version,0),versionCode(version,0)+1];

const log=(label,result)=>{
 const output=(result.stdout??'')+(result.stderr??'');
 if(result.error)throw result.error;
 if(result.status!==0)throw Error(`${label} failed (${result.status}): ${output.slice(-2000)}`);
 return output;
};
const run=(label,command,args,options={})=>log(label,spawnSync(command,args,{cwd:root,env,encoding:'utf8',maxBuffer:64*1024*1024,...options}));

async function findDebugApk(){
 const base=join(root,'src-tauri/gen/android/app/build/outputs/apk');
 const found=[];
 async function walk(dir){
  for(const entry of await readdir(dir,{withFileTypes:true})){
   const path=join(dir,entry.name);
   if(entry.isDirectory())await walk(path);
   else if(entry.name.endsWith('.apk')&&!path.includes('androidTest'))found.push(path);
  }
 }
 await walk(base);
 const preferred=found.find(p=>p.includes('/universal/debug/'))??found.find(p=>p.includes('/x86_64/debug/'))??found.find(p=>p.includes('/debug/'));
 if(!preferred)throw Error(`No debug APK found under ${base}: ${found.join(', ')}`);
 return preferred;
}

const hashes=async p=>({path:p,bytes:(await stat(p)).size,sha256:createHash('sha256').update(await readFile(p)).digest('hex')});
const apks=[];
const versions=(await readdir(join(sdk,'build-tools'))).sort((a,b)=>a.localeCompare(b,'en',{numeric:true}));
const tools=join(sdk,'build-tools',versions.at(-1));
const tool=name=>join(tools,name);
const badging=apk=>run('aapt2 badging',tool('aapt2'),['dump','badging',apk]);
const cert=apk=>run('apksigner verify',tool('apksigner'),['verify','--print-certs',apk]).match(/certificate SHA-256 digest: ([0-9a-f]+)/)?.[1]??(()=>{throw Error('No signing certificate in '+apk);})();
const acks=[];
for(const [index,code] of codes.entries()){
 await rm(join(root,'src-tauri/gen/android/app/build/outputs/apk'),{recursive:true,force:true});
 let built=false;
 for(let attempt=1;attempt<=3&&!built;attempt++){
  const result=spawnSync(join(root,'node_modules/.bin/tauri'),['android','build','--debug','--apk','--target','x86_64','--config',JSON.stringify({bundle:{android:{versionCode:code}}}),'--ci','--','--locked'],{cwd:root,env,stdio:'inherit'});
  if(result.error)throw result.error;
  if(result.status===0){built=true;break;}
  if(attempt<3){console.error(`Debug APK build v${index} failed (${result.status}); retrying after ${attempt*15}s`);await new Promise(resolve=>setTimeout(resolve,attempt*15000));}
 }
 if(!built)throw Error(`Debug APK build v${index} failed after 3 attempts`);
 const apk=await findDebugApk();
 const copied=join(out,index===0?'old.apk':'new.apk');
 await copyFile(apk,copied);
 const text=badging(copied);
 const head=/^package: name='([^']*)' versionCode='([^']*)' versionName='([^']*)'/m.exec(text);
 if(!head)throw Error('No package line in APK badging');
 if(head[1]!=='io.github.diegoami.malpaco.debug')throw Error(`Debug APK application ID is ${head[1]}`);
 if(Number(head[2])!==code)throw Error(`Expected versionCode ${code}, got ${head[2]}`);
 if(!/^application-debuggable/m.test(text))throw Error('Storage proof needs the debug-signed debuggable APK');
 if(text.includes('application-debuggable')===false)throw Error('No debuggable marker');
 apks.push({...await hashes(copied),versionCode:code,versionName:head[3],certificateSha256:cert(copied)});
}
if(apks[0].certificateSha256!==apks[1].certificateSha256)throw Error('The two APKs are signed with different keys');
if(apks[0].versionCode>=apks[1].versionCode)throw Error('The newer APK must have a larger version code');

const built=await build({root,configFile:false,logLevel:'warn',build:{write:false,minify:false,lib:{entry:join(root,'tests/android/storage-upgrade.ts'),formats:['es']},rollupOptions:{external:[/^node:/,'@playwright/test','playwright']}}});
const outputs=(Array.isArray(built)?built:[built]).flatMap(r=>r.output),chunk=outputs.find(o=>o.type==='chunk'&&o.isEntry);
if(!chunk||outputs.length!==1)throw Error('Expected one storage-upgrade bundle');
const entry=join(out,'storage-upgrade.mjs');await writeFile(entry,chunk.code);
const config={oldApk:apks[0].path,newApk:apks[1].path,serial,out,adb};
await writeFile(join(out,'APKS.json'),JSON.stringify({sourceCommit,version,apks,scope:'debug-signed emulator update; not physical-device or production-key acceptance'},null,2)+'\n');
const result=spawnSync(process.execPath,[entry,JSON.stringify(config)],{cwd:root,stdio:'inherit'});
console.log('Storage proof evidence:',out);
if(result.error)throw result.error;
process.exitCode=result.status??1;
