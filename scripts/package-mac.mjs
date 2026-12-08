import {beginDesktopPackage} from './desktop-package-output.mjs';
import bundleInfo from '../desktop/link-routing/bundle-info.cjs';
// Local development bundle. Optional existing Apple signing identity keeps OS grants stable.
// Distribution notarization is separate.
import { packager } from '@electron/packager';
import { rebuild } from '@electron/rebuild';
import { preparePty } from './prepare-pty.mjs';
import { prepareExtensions } from './prepare-extensions.mjs';
import {prepareScrollContact, contactInputs} from './prepare-scroll-contact.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { createDesktopSnapshot, createProvenance, verifyDesktopMetadata, fileDigest as digest, desktopPackageIgnore } from './desktop-build.mjs';
import { prepareScreenshotShare, screenshotShareInputs, isShareSubcode } from './package-screenshot-share.mjs';
import { assignExecutableUUIDs, readExecutableUUIDs } from './mac-executable-uuid.mjs';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const electronVersion=JSON.parse(fs.readFileSync(path.join(root,'package.json'),'utf8')).devDependencies.electron;
const gitHead=execFileSync('git',['rev-parse','--short=12','HEAD'],{cwd:root,encoding:'utf8'}).trim();
const unsigned=process.env.PROTEUS_MAC_UNSIGNED==='1';
const desktopPreview=process.env.PROTEUS_DESKTOP_PREVIEW==='1';
// A separate candidate identity; installed releases retain their update/Keychain identity until migration is approved.
const appleReview=process.env.PROTEUS_APPLE_REVIEW==='1';
if(appleReview&&desktopPreview)throw new Error('Choose Apple review or design preview, not both.');
const appBundleId=desktopPreview?'org.proteusapp.proteus.design-preview':appleReview?'org.proteusapp.review.proteus.desktop':'org.proteusapp.proteus.desktop';
const appName=desktopPreview?'Proteus Design Preview':'Proteus';
const distribution = process.env.PROTEUS_MAC_DISTRIBUTION === '1';
const signingIdentity = process.env.PROTEUS_MAC_SIGN_IDENTITY || '-';
if(distribution&&(unsigned||signingIdentity==='-'))throw Error('Distribution requires an existing Developer ID Application identity.');
const includeScreenshotShare = !unsigned && signingIdentity !== '-';
if (process.platform !== 'darwin') throw new Error('Build the Mac application on macOS.');
if (!unsigned) {
  const {state} = JSON.parse(execFileSync('python3', [path.join(root, 'scripts/apple-session.py')], {encoding: 'utf8'}));
  if (state === 'locked') throw Error('Unlock this Mac before checking its existing signing identity.');
  if (state !== 'unlocked') throw Error('The console session could not be verified. Inspect the session check before diagnosing signing; an unavailable check does not mean the Mac is locked.');
}
// These helpers access provider-owned Keychain items. Keep GitHub's designated
// requirements intact: ad-hoc re-signing breaks their existing Keychain trust.
const vendorFiles = ['copilot-runtime', 'runtime.node'].map(name =>
  `node_modules/@github/copilot-sdk-darwin-${process.arch}/prebuilds/darwin-${process.arch}/${name}`);
const vendorRequirement = '=anchor apple generic and certificate leaf[subject.OU] = "VEKTX9H2N7"';
if(!unsigned)for (const relative of vendorFiles) execFileSync('codesign', ['--verify', '--strict', '-R', vendorRequirement, path.join(root, relative)], { stdio: 'pipe' });
const output = beginDesktopPackage({flavor: desktopPreview ? 'preview' : appleReview ? 'apple-review' : 'standard'});
try {
const source = path.join(root, 'ios/Proteus/Assets.xcassets/AppIcon.appiconset/AppIcon.png');
const iconset = path.join(output.directory, 'Proteus.iconset'); fs.mkdirSync(iconset, { recursive: true });
fs.copyFileSync(source, path.join(root, 'desktop/icon.png'));
for (const size of [16, 32, 128, 256, 512]) for (const scale of [1, 2]) {
  execFileSync('sips', ['-z', String(size * scale), String(size * scale), source, '--out', path.join(iconset, `icon_${size}x${size}${scale === 2 ? '@2x' : ''}.png`)], { stdio: 'ignore' });
}
const icon = path.join(output.directory, 'Proteus.icns');
execFileSync('iconutil', ['-c', 'icns', iconset, '-o', icon]);
await import('./build-terminal.mjs');
const buildInputPaths=['package.json','package-lock.json','scripts/package-mac.mjs','scripts/mac-distribution.mjs','scripts/apple-session.py','scripts/desktop-build.mjs','scripts/desktop-package-output.mjs','scripts/build-cache-lock.mjs','scripts/build-terminal.mjs','scripts/prepare-pty.mjs','scripts/prepare-extensions.mjs','scripts/mac-executable-uuid.mjs','ios/Proteus/Assets.xcassets/AppIcon.appiconset/AppIcon.png',...screenshotShareInputs,...contactInputs];
const {runtimeFiles,buildInputs,verifySource,verifyCopied}=createDesktopSnapshot(root,buildInputPaths);
const dirty=Boolean(execFileSync('git',['status','--porcelain','--',...Object.keys(runtimeFiles),...buildInputPaths],{cwd:root,encoding:'utf8'}).trim());
const sourceIdentity=createProvenance({runtimeFiles,buildInputs,gitHead,dirty,appBundleId});
const {sourceFingerprint}=sourceIdentity;
const buildRevision=`${gitHead}+${dirty?'dirty.':'src.'}${sourceFingerprint.slice(0,12)}`;
const provenance={...sourceIdentity,buildRevision};
verifySource();
let screenshotShare;
const bundles = await packager({ dir: root, out: output.directory, overwrite: true,
  name: appName, executableName: appName, appBundleId,
  platform: 'darwin', arch: process.arch, electronVersion, icon, asar: false,
  extendInfo: bundleInfo.browserBundleInfo({preview:!!desktopPreview}),
  // Rebuild only our PTY in the copied app. Preserve source Node ABI and vendor signatures.
  afterCopy: [async ({buildPath, electronVersion, arch}) => {
    verifySource();verifyCopied(buildPath);
    const metadataFile=path.join(buildPath,'package.json');
    if(digest(metadataFile)!==buildInputs['package.json'])throw new Error('Copied package metadata differs from source snapshot.');
    const metadata=JSON.parse(fs.readFileSync(metadataFile,'utf8'));
    metadata.buildRevision=buildRevision;
    if(desktopPreview)metadata.desktopPreview=true;
    fs.writeFileSync(metadataFile,JSON.stringify(metadata,null,2)+'\n');
    fs.writeFileSync(path.join(buildPath,'build-source.json'),JSON.stringify(provenance,null,2)+'\n');
    await rebuild({buildPath, electronVersion, arch, onlyModules:['node-pty'], force:true});
    preparePty(buildPath);
    prepareExtensions(buildPath);
    prepareScrollContact(path.resolve(buildPath,'../../Frameworks/ProteusScrollContact.node'), arch);
    // Proteus-specific Mach-O UUIDs keep macOS local network privacy from confusing it with
    // other Electron apps. Rewritten before any signature; the signer re-signs these files.
    assignExecutableUUIDs(path.resolve(buildPath,'../..'),{identity:appBundleId});
    if(includeScreenshotShare)screenshotShare=prepareScreenshotShare({bundle:path.resolve(buildPath,'../../..'),root,arch,identity:signingIdentity,appBundleId,version:metadata.version,directory:output.directory});
  }],
  // Keep runtime files and dependencies; never ship tests, worktrees or local configuration.
  ignore: desktopPackageIgnore,
  osxSign: unsigned?undefined:{ ignore: file => isShareSubcode(file)||vendorFiles.some(relative => file.endsWith('/' + relative)), identity: signingIdentity, identityValidation: false, preAutoEntitlements: false, gatekeeperAssess: false, optionsForFile: file => ({
    hardenedRuntime: false, signatureFlags: '0', timestamp: 'none',
    ...(screenshotShare&&file.endsWith('/'+appName+'.app')?{entitlements:screenshotShare.appEntitlements}:{}),
  }) },
});
for (const directory of bundles) {
  const bundle = path.join(directory, appName+'.app');
  // Packager can warn and continue after a signing failure. Never publish a
  // successful receipt or rotate a verified cache generation for that output.
  if(distribution){const {hardenMacPackage}=await import('./mac-distribution.mjs');await hardenMacPackage(bundle,signingIdentity);}
  if(!unsigned)execFileSync('codesign', ['--verify', '--deep', '--strict', bundle], {stdio:'pipe'});
  const stockUUID=readExecutableUUIDs(path.join(root,'node_modules/electron/dist/Electron.app/Contents/MacOS/Electron'))[0];
  if(readExecutableUUIDs(path.join(bundle,'Contents/MacOS',appName)).includes(stockUUID))throw new Error('The packaged executable still shares the stock Electron Mach-O UUID.');
  verifySource();verifyCopied(path.join(bundle,'Contents/Resources/app'));
  const sourceMetadata=JSON.parse(fs.readFileSync(path.join(root,'package.json'),'utf8'));
  verifyDesktopMetadata(path.join(bundle,'Contents/Resources/app'),{...sourceMetadata,...(desktopPreview?{desktopPreview:true}:{})},provenance);
  const storePackage=path.join(bundle,'Contents/Resources/app/node_modules/electron-chrome-web-store');
  const {createRequire}=await import('node:module');
  const storeRequire=createRequire(path.join(storePackage,'package.json'));
  if(storeRequire('adm-zip/package.json').version!=='0.6.1')throw new Error('Packaged extension ZIP reader differs from pinned override.');
  for (const relative of vendorFiles) {
    const vendorPath = path.join(bundle, 'Contents/Resources/app', relative);
    if (!fs.readFileSync(vendorPath).equals(fs.readFileSync(path.join(root, relative)))) throw new Error('Packaging modified a vendor-signed Copilot binary: ' + relative);
    if(!unsigned)execFileSync('codesign', ['--verify', '--strict', '-R', vendorRequirement, vendorPath], { stdio: 'pipe' });
  }
  console.log(JSON.stringify({signingStatus:unsigned?'unsigned staging; vendor bytes preserved, signatures unchecked':'signed',bundle,buildRevision,sourceFingerprint,dirty,runtimeFiles:Object.keys(runtimeFiles).length,screenshotShare:!!screenshotShare}));
}
output.complete({sourceFingerprint, buildRevision});
} finally { output.release(); }
