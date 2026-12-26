#!/usr/bin/env node
// Signs the unsigned APKs with the owner's key and verifies the result.
// Node built-ins and the SDK's zipalign/apksigner/aapt2 only: the signing job installs nothing.
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {appendFile,mkdir,mkdtemp,readdir,readFile,rm,stat,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {checkBadging,requireSigningSecrets,SIGNING_SECRETS} from './release.mjs';

// First, so that a missing secret is reported before anything else happens.
requireSigningSecrets(process.env);
const [input,output]=process.argv.slice(2);
const {MALPACO_VERSION:version,MALPACO_VERSION_CODE:code,ANDROID_HOME}=process.env;
if(!input||!output||!version||!code||!ANDROID_HOME)throw Error('Usage: sign-release.mjs <unsigned dir> <output dir>, with MALPACO_VERSION, MALPACO_VERSION_CODE and ANDROID_HOME');
const versions=(await readdir(join(ANDROID_HOME,'build-tools'))).sort((a,b)=>a.localeCompare(b,'en',{numeric:true}));
const tools=join(ANDROID_HOME,'build-tools',versions.at(-1));
const passwordSecret=SIGNING_SECRETS.find(name=>name.endsWith('PASSWORD'));
const passwordRef=`env:${passwordSecret}`;
// The tools get the password through the environment, never the keystore variable or an argument.
const toolEnv={...process.env};delete toolEnv.ANDROID_KEYSTORE_BASE64;
const run=(name,args)=>execFileSync(join(tools,name),args,{env:toolEnv,encoding:'utf8',stdio:['ignore','pipe','inherit']});

await mkdir(output,{recursive:true});
const private_=await mkdtemp(join(process.env.RUNNER_TEMP??tmpdir(),'sign-'));
const report={version,versionCode:Number(code),buildTools:versions.at(-1),apks:[]};
try{
 const keystore=join(private_,'keystore.p12');
 await writeFile(keystore,Buffer.from(process.env.ANDROID_KEYSTORE_BASE64,'base64'),{mode:0o600});
 for(const abi of ['arm64-v8a','x86_64']){
  const aligned=join(private_,`${abi}.apk`),signed=join(output,`${abi}.apk`);
  run('zipalign',['-f','-P','16','4',join(input,`${abi}.apk`),aligned]);
  run('apksigner',['sign','--ks',keystore,'--ks-type','PKCS12','--ks-key-alias','malpaco',
   '--ks-pass',passwordRef,'--key-pass',passwordRef,
   '--v4-signing-enabled','false','--out',signed,aligned]);
  run('zipalign',['-c','-P','16','4',signed]);
  const verified=run('apksigner',['verify','--verbose','--print-certs',signed]);
  process.stdout.write(verified);
  const badging=checkBadging(run('aapt2',['dump','badging',signed]),{versionName:version,versionCode:Number(code),abi});
  const bytes=(await stat(signed)).size;
  report.apks.push({...badging,bytes,sha256:createHash('sha256').update(await readFile(signed)).digest('hex'),
   certificateSha256:/certificate SHA-256 digest: ([0-9a-f]+)/.exec(verified)?.[1]});
 }
}finally{
 await rm(private_,{recursive:true,force:true});
}
await writeFile(join(output,'BUILD-ANDROID.json'),JSON.stringify(report,null,2)+'\n');
const summary=report.apks.map(a=>`apksigner verify passed: ${a.abi} ${a.applicationId} ${a.versionName} (${a.versionCode}), debuggable=false, ${a.bytes} bytes (${(a.bytes/1048576).toFixed(1)} MiB), certificate SHA-256 ${a.certificateSha256}`).join('\n');
console.log(summary);
if(process.env.GITHUB_STEP_SUMMARY)await appendFile(process.env.GITHUB_STEP_SUMMARY,summary+'\n');
