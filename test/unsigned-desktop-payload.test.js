import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {c as createTar} from 'tar';
import packages from '../desktop/updates/update-package.cjs';
import {createProvenance} from '../desktop/updates/build-provenance.cjs';
import {desktopPayload,exportDesktopPayload,verifyPayloadArchive} from '../scripts/create-desktop-payload.mjs';
import {validateReleasePayload,verifyRelease} from '../src/services/updates/desktop-releases.js';
test('native payload has exact target and source but cannot be consumed as a signed release',()=>{
 const candidate={version:'0.2.43',buildRevision:'synthetic',sourceFingerprint:'a'.repeat(64),hash:'b'.repeat(64),bytes:100},artifact={filename:'Proteus-test.tar.gz',bytes:40,sha256:'c'.repeat(64)},sourceCommit='d'.repeat(40);
 for(const [platform,arch]of [['darwin','arm64'],['linux','x64'],['win32','x64']]){
  const value=desktopPayload({candidate,artifact,sourceCommit,platform,arch,installer:{filename:'Proteus-test.exe',bytes:20,sha256:'e'.repeat(64)}});
  assert.equal(value.platform,platform);assert.equal(value.arch,arch);assert.equal(value.sourceCommit,sourceCommit);assert.equal(value.artifact.sha256,artifact.sha256);
  assert.equal(validateReleasePayload(value,{platform,arch}).version,'0.2.43');assert.throws(()=>verifyRelease(value,{platform,arch}),/manifest/);
  assert.throws(()=>validateReleasePayload({...value,sourceCommit:'short'},{platform,arch}),/source commit/);
 }
});

test('the Linux publisher verifies the updater layout against the installed package', async t => {
 const root = await fs.mkdtemp(path.join(os.tmpdir(), 'proteus-linux-payload-'));
 t.after(() => fs.rm(root, {recursive: true, force: true}));
 const bundleName = 'Proteus-linux-x64';
 const bundle = path.join(root, bundleName);
 const app = path.join(bundle, 'resources', 'app');
 await fs.mkdir(app, {recursive: true});
 const metadata = {name: 'proteus', version: '1.2.3', buildRevision: 'synthetic', updatesProtocol: 1, dataCompatibility: 1};
 const sourceCommit = 'd'.repeat(40);
 await fs.writeFile(path.join(app, 'package.json'), JSON.stringify(metadata));
 await fs.writeFile(path.join(bundle, 'proteus'), 'Synthetic executable');
 const provenance = createProvenance({
  buildRevision: metadata.buildRevision, sourceCommit, platform: 'linux', arch: 'x64',
  runtimeFiles: {'package.json': packages.fileDigest(path.join(app, 'package.json'))}, buildInputs: {}
 });
 await fs.writeFile(path.join(app, 'build-source.json'), JSON.stringify(provenance));
 const candidate = packages.inspectPackage(bundle, {platform: 'linux'});
 const archive = path.join(root, 'linux.tar.gz');
 const output = path.join(root, 'payload.json');
 const verify = async (cwd, entry) => {
  await createTar({file: archive, cwd, gzip: true}, [entry]);
  if (process.platform === 'linux') return exportDesktopPayload({bundle, archive, output});
  const artifact = {filename: path.basename(archive), bytes: (await fs.stat(archive)).size, sha256: packages.fileDigest(archive)};
  const release = desktopPayload({candidate, artifact, sourceCommit, platform: 'linux', arch: 'x64'});
  return verifyPayloadArchive(archive, release, root);
 };
 await assert.rejects(verify(root, bundleName), {code: 'ENOENT'});
 await assert.rejects(fs.stat(output), {code: 'ENOENT'});
 await verify(bundle, '.');
 if (process.platform === 'linux') {
  assert.equal(JSON.parse(await fs.readFile(output, 'utf8')).packageHash, candidate.hash);
 }
 assert.ok((await fs.readdir(root)).every(name => !name.startsWith('.verify-update-')));
});
