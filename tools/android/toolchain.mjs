// The local Android toolchain environment shared by the debug and release builds.
import {access,readdir} from 'node:fs/promises';
import {resolve,join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';

export const root=resolve(dirname(fileURLToPath(import.meta.url)),'../..');

export async function toolchainEnv(){
 const local=join(root,'artifacts/android-toolchain');
 const env={...process.env};
 env.ANDROID_HOME??=join(local,'sdk');
 // Hosted runners may carry a different deprecated SDK root; Gradle rejects that conflict.
 delete env.ANDROID_SDK_ROOT;
 env.NDK_HOME??=join(env.ANDROID_HOME,'ndk/29.0.14206865');
 if(!env.JAVA_HOME){
  const candidates=await readdir(join(local,'jdk'));
  env.JAVA_HOME=join(local,'jdk',candidates[0]);
 }
 for(const path of [join(env.JAVA_HOME,'bin/java'),join(env.NDK_HOME,'source.properties'),join(env.ANDROID_HOME,'platforms/android-36/android.jar')]){
  try{await access(path);}catch{throw Error(`Android toolchain missing: ${path}. See docs/android.md.`);}
 }
 env.PATH=join(env.JAVA_HOME,'bin')+':'+env.PATH;
 env.GRADLE_USER_HOME??=join(local,'gradle');
 return env;
}
