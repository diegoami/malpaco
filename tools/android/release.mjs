// T197: the decisions of the pre-release pipeline, kept pure so tests can visit their edges.

export const APPLICATION_ID='io.github.diegoami.malpaco';
export const SIGNING_SECRETS=['ANDROID_KEYSTORE_BASE64','ANDROID_KEYSTORE_PASSWORD'];

function parts(version){
 const match=/^(\d+)\.(\d+)\.(\d+)$/.exec(version);
 if(!match)throw Error(`Package version ${version} is not <major>.<minor>.<patch>`);
 const [major,minor,patch]=match.slice(1).map(Number);
 if(major>2000||minor>99||patch>99)throw Error(`Package version ${version} does not fit the version code`);
 return {major,minor,patch};
}

/** [designed] major*1000000 + minor*10000 + patch*100 + rc: rises with every version and rc.
 * rc 0 is a dry run, 1-98 are release candidates, 99 stays free for a final release. */
export function versionCode(version,rc){
 const {major,minor,patch}=parts(version);
 if(!Number.isInteger(rc)||rc<0||rc>99)throw Error(`rc ${rc} is outside 0-99`);
 const code=major*1000000+minor*10000+patch*100+rc;
 if(code<1)throw Error('Android version codes start at 1');
 return code;
}

/** The rc number of a release tag, which must name the package version. */
export function rcOfTag(tag,version){
 parts(version);
 const match=/^v(\d+\.\d+\.\d+)-rc\.([1-9]\d*)$/.exec(tag);
 if(!match)throw Error(`Tag ${tag} is not v<major>.<minor>.<patch>-rc.<n>`);
 if(match[1]!==version)throw Error(`Tag ${tag} does not match the package version ${version}`);
 const rc=Number(match[2]);
 if(rc>98)throw Error(`Tag ${tag}: rc must be 1-98`);
 return rc;
}

export function requireSigningSecrets(env){
 const missing=SIGNING_SECRETS.filter(name=>!env[name]?.trim());
 if(missing.length)throw Error(`Missing signing secret: ${missing.join(', ')}. Nothing was signed.`);
}

/** Check `aapt2 dump badging` output of a signed APK. */
export function checkBadging(text,{versionName,versionCode:code,abi}){
 const head=/^package: name='([^']*)' versionCode='([^']*)' versionName='([^']*)'/m.exec(text);
 if(!head)throw Error('No package line in the APK badging');
 const [,name,actualCode,actualName]=head;
 if(name!==APPLICATION_ID)throw Error(`Application ID is ${name}, not ${APPLICATION_ID}`);
 if(actualCode!==String(code))throw Error(`Version code is ${actualCode}, not ${code}`);
 if(actualName!==versionName)throw Error(`Version name is ${actualName}, not ${versionName}`);
 if(/^application-debuggable/m.test(text))throw Error('The APK is debuggable');
 const native=/^native-code: (.*)$/m.exec(text)?.[1]?.trim();
 if(native!==`'${abi}'`)throw Error(`Native code is ${native}, not only '${abi}'`);
 return {applicationId:name,versionCode:Number(actualCode),versionName:actualName,debuggable:false,abi};
}
