#!/usr/bin/env node
import {spawnSync, execFileSync} from 'node:child_process';
import {mkdir, readFile, readdir, writeFile, cp} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {join} from 'node:path';
import {root, toolchainEnv} from './toolchain.mjs';
const args=process.argv.slice(2);
let targets=['aarch64','x86_64'];
if(args.length){
 if(args.length!==2||args[0]!=='--target'||!['aarch64','x86_64'].includes(args[1]))throw Error('Usage: npm run android:build:debug -- [--target aarch64|x86_64]');
 targets=[args[1]];
}
const env=await toolchainEnv();
env.CARGO_TARGET_DIR=join(root,'artifacts/T106-cargo-target');
let result;
for(let attempt=1;attempt<=3;attempt++){
 result=spawnSync(join(root,'node_modules/.bin/tauri'),['android','build','--debug','--apk','--target',...targets,'--ci'],{cwd:root,env,stdio:'inherit'});
 if(result.error)throw result.error;
 if(result.status===0)break;
 if(attempt<3){console.error(`Android debug build failed (${result.status}); retrying after ${attempt*15}s`);await new Promise(resolve=>setTimeout(resolve,attempt*15000));}
}
if(result.status!==0)process.exit(result.status??1);
const sha=execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim();
const out=join(root,'artifacts/T106-build',sha.slice(0,12)+'-'+Date.now());await mkdir(out,{recursive:true});
const outputs=[];
async function walk(dir){
 for(const entry of await readdir(dir,{withFileTypes:true})){
  const path=join(dir,entry.name);
  if(entry.isDirectory())await walk(path);
  else if(entry.name.endsWith('.apk')){
   const bytes=await readFile(path),name=path.slice(join(root,'src-tauri/gen/android/app/build/outputs/apk').length+1).replaceAll('/','-');
   await cp(path,join(out,name));outputs.push({file:name,bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')});
  }
 }
}
await walk(join(root,'src-tauri/gen/android/app/build/outputs/apk'));
if(!outputs.length)throw Error('Build succeeded without an APK');
const manifest={sourceCommit:sha,targets,debug:true,applicationId:'io.github.diegoami.malpaco.debug',
 assetsBuild:JSON.parse(await readFile(join(root,'release/malpaco-playable/BUILD.json'),'utf8')),
 assetsSha256Sums:await readFile(join(root,'release/malpaco-playable/SHA256SUMS'),'utf8'),outputs};
await writeFile(join(out,'BUILD.json'),JSON.stringify(manifest,null,2)+'\n');
console.log('Android debug artifacts:',out);
