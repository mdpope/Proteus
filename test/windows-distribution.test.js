import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {privateTemporaryDirectory,hasPrivatePermissions} from '../src/shared/private-paths.cjs';
import {findPublishedWindows,releaseTestTemp} from '../scripts/windows-distribution.mjs';
const sourceCommit='a'.repeat(40),version='0.2.34',release={id:'synthetic',version,sourceCommit};
test('Windows builder reuses exactly matching releases and distinguishes absent source from catalog failures',async()=>{
 let calls=0;const feed={releases:async target=>{calls++;assert.deepEqual(target,{platform:'win32',arch:'x64',channel:'stable'});return [release];}},verify=value=>value;
 assert.equal((await findPublishedWindows({version,sourceCommit,feed,verify})).id,release.id);assert.equal(calls,1);
 assert.equal(await findPublishedWindows({version,sourceCommit:'b'.repeat(40),feed,verify}),null);
 await assert.rejects(findPublishedWindows({version,sourceCommit,feed:{releases:async()=>{throw Error('HTTP unavailable');}},verify}),/HTTP unavailable/);
 await assert.rejects(findPublishedWindows({version,sourceCommit,feed,verify:()=>{throw Error('Invalid signature');}}),/Invalid signature/);
 await assert.rejects(findPublishedWindows({version,sourceCommit,feed:{releases:async()=>[release,release]},verify}),/Multiple/);
});

test('the release builder gives custody tests a private temp outside checkout ancestors',t=>{
 const root=privateTemporaryDirectory(path.join(os.tmpdir(),'proteus-builder-fixture-'));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 const fixture=releaseTestTemp(root);assert.equal(path.dirname(fixture),fs.realpathSync(root));assert.ok(hasPrivatePermissions(fixture));
 const checkout=path.join(root,'checkout'),nested=path.join(checkout,'work');fs.mkdirSync(nested,{recursive:true});fs.writeFileSync(path.join(checkout,'.git'),'fixture');
 assert.throws(()=>releaseTestTemp(nested),/outside every Git checkout/);assert.deepEqual(fs.readdirSync(nested),[]);
 const fallback=releaseTestTemp(undefined,{defaultParent:nested,alternateParent:root});
 assert.equal(path.dirname(fallback),fs.realpathSync(root));assert.ok(hasPrivatePermissions(fallback));
 assert.throws(()=>releaseTestTemp(nested,{defaultParent:root,alternateParent:root}),/outside every Git checkout/);
 assert.throws(()=>releaseTestTemp(undefined,{defaultParent:nested,alternateParent:checkout}),/outside every Git checkout/);
});
