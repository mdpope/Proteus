import { _electron as electron } from 'playwright';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
if (!process.argv[2]) throw Error('Pass the exact verified bundle path printed by package:mac.');
const bundle = path.resolve(process.argv[2]);
execFileSync('codesign', ['--verify', '--deep', '--strict', bundle]);
const plist = JSON.parse(execFileSync('plutil', ['-convert', 'json', '-o', '-', path.join(bundle, 'Contents/Info.plist')], { encoding:'utf8' }));
assert.equal(plist.CFBundleDisplayName, 'Proteus');assert.equal(plist.CFBundleIdentifier, 'org.proteusapp.proteus.desktop');
assert.equal(plist.CFBundleExecutable, 'Proteus');
assert.deepEqual(fs.readFileSync(path.join(bundle,'Contents/Resources',plist.CFBundleIconFile)),fs.readFileSync(path.join(path.dirname(path.dirname(bundle)), 'Proteus.icns')));
const executablePath = path.join(bundle, 'Contents/MacOS/Proteus');
const architectures = execFileSync('lipo', ['-archs', executablePath], { encoding: 'utf8' }).trim().split(/\s+/);
const architecture = architectures.length === 1 ? architectures[0] : process.arch;
const vendorArch = architecture === 'x86_64' ? 'x64' : architecture;
const translated = vendorArch === 'x64' && execFileSync('sysctl', ['-in', 'hw.optional.arm64'], { encoding: 'utf8' }).trim() === '1';
const launchTimeout = translated ? 240_000 : 60_000;
for (const name of ['copilot-runtime','runtime.node']) {
 const relative=`node_modules/@github/copilot-sdk-darwin-${vendorArch}/prebuilds/darwin-${vendorArch}/${name}`;
 const embedded=path.join(bundle,'Contents/Resources/app',relative);
 assert.deepEqual(fs.readFileSync(embedded),fs.readFileSync(relative),'Vendor binary/signature preserved');
 execFileSync('codesign',['--verify','--strict','-R','=anchor apple generic and certificate leaf[subject.OU] = "VEKTX9H2N7"',embedded]);
}
// Temporary profiles alone still request the user's Proteus Safe Storage key.
// Electron's own macOS tests use this upstream switch (backported in 44.4.0).
// Only synthetic data belongs in this disposable profile; this is not Keychain validation.
const home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'proteus-package-test-')));
let app;
try {
 const started = Date.now();
 app=await electron.launch({executablePath,args:['--use-mock-keychain','--user-data-dir='+path.join(home,'browser')],env:{...process.env,PATH:'/usr/bin:/bin:/usr/sbin:/sbin',PROTEUS_HOME:home,PORT:'0'},timeout:launchTimeout});
 const isolation=await app.evaluate(async ({app,session})=>{
  if(!app.commandLine.hasSwitch('use-mock-keychain'))throw new Error('Packaged test requires a mock Keychain');
  await session.defaultSession.cookies.set({url:'https://proteus-package-test.invalid',name:'synthetic',value:'mock-keychain-test',expirationDate:Date.now()/1000+60});
  await session.defaultSession.cookies.flushStore();
  const cookies=await session.defaultSession.cookies.get({name:'synthetic'});
  return {home:process.env.PROTEUS_HOME,userData:app.getPath('userData'),electron:process.versions.electron,cookie: cookies[0]?.value};
 });
 assert.equal(isolation.home,home);assert.equal(isolation.userData,path.join(home,'browser'));assert.equal(isolation.cookie,'mock-keychain-test');
 const page=await app.firstWindow({timeout:launchTimeout});await page.locator('#topbar-home').waitFor({timeout:launchTimeout});
 const startupMs = Date.now() - started;
 const state=await app.evaluate(async ({app})=>{const {getService}=process.mainModule.require(app.getAppPath()+'/desktop/main.cjs');const status=await getService().catalog.get();return {name:app.getName(),models:status.models?.length,available:status.available,error:status.error};});
 assert.equal(state.name,'Proteus');assert.ok(state.available,state.error);assert.ok(state.models>0);
 console.log(JSON.stringify({passed:true,arch:vendorArch,translated,startupMs,checks:['bundle identity','shared iOS artwork','valid local signature','GitHub Copilot signatures preserved','window launches','mock Keychain synthetic cookie persistence','bundled Copilot runtime lists live models'],models:state.models,electron:isolation.electron,keychain:'mock; real Keychain access not verified'}));
} finally {
 if(app){
  const child=app.process();
  const graceful=app.close().then(()=>true,()=>false);
  const closed=await Promise.race([graceful,new Promise(resolve=>setTimeout(()=>resolve(false),10000))]);
  if(!closed&&!child.killed)child.kill('SIGKILL');
 }
 fs.rmSync(home,{recursive:true,force:true});
}
