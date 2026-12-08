import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import os from 'node:os';import path from 'node:path';
import {commandIdentity,macScopedProfile} from '../src/services/scheduling/host-scoped-executor.js';
import {scopedExecutionSandbox} from '../src/services/scheduling/scoped-execution.js';
import {addScheduleAccess,reviewFutureScheduleAccess,applyFutureScheduleAccess} from '../src/services/scheduling/access-overlay.js';
import {commandGrantDiagnostics,declarativeEntrypoint} from '../src/services/scheduling/scoped-command-tools.js';
// Exercise identity with a real executable inside the fixture's grant on every host.
function fixtureNode(root) {
 const executable=path.join(root,path.basename(process.execPath));
 fs.copyFileSync(process.execPath,executable,fs.constants.COPYFILE_FICLONE);
 return executable;
}
test('reordered folder grants retain the same identity without widening nested read-only access',t=>{
 const root=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'scope-order-'))),child=path.join(root,'private'),nested=path.join(child,'inbox');fs.mkdirSync(nested,{recursive:true});t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 const folders=[{path:root,access:'read-write'},{path:child,access:'read'},{path:nested,access:'read-write'}],base={provider:'codex',workspace:{cwd:root},executionPermissions:{mode:'custom',sandboxedCommands:true,folders}};
 const changed={...base,executionPermissions:{...base.executionPermissions,folders:[...folders].reverse()}};
 const argv=[fixtureNode(root),'-e','0'];
 const before=commandIdentity(base,argv),after=commandIdentity(changed,argv);
 assert.equal(before.scopeHash,after.scopeHash);assert.equal(before.digest,after.digest);assert.equal(macScopedProfile(base),macScopedProfile(changed));
 const duplicate={...base,executionPermissions:{...base.executionPermissions,folders:[...folders,{path:child,access:'read-write'}]}};
 const config=scopedExecutionSandbox(duplicate).config;const filesystem=config.permissions[config.default_permissions].filesystem;assert.equal(filesystem[child],'read');assert.equal(filesystem[nested],'write');
 assert.equal(commandIdentity(duplicate,argv).scopeHash,before.scopeHash);
 const widened={...base,executionPermissions:{...base.executionPermissions,folders:folders.map(folder=>folder.path===child?{...folder,access:'read-write'}:folder)}};assert.notEqual(commandIdentity(widened,argv).scopeHash,before.scopeHash);
});
test('legacy variation grants await command comparison rather than claiming eligibility',()=>{
 const schedule={id:'fixture',workspace:{cwd:'/tmp'},executionPermissions:{sandboxedCommands:true}},saved=addScheduleAccess(schedule,{commandScope:{scopeHash:'a'.repeat(64),sourceHash:'b'.repeat(64)}});
 const review=reviewFutureScheduleAccess(saved,{revision:'one'});assert.equal(review.rows[0].state,'awaiting-comparison');
 const kept=applyFutureScheduleAccess(saved,review,{action:'keep',reviewDigest:review.digest,keep:[review.rows[0].id]});assert.equal(kept.accessOverlay.grants.length,1);
});
test('reviewed variation source pins identify an edited file without storing command arguments',t=>{
 const root=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'scope-source-'))),file=path.join(root,'job.js');t.after(()=>fs.rmSync(root,{recursive:true,force:true}));fs.writeFileSync(file,'console.log(1)');
 const schedule={id:'fixture',provider:'codex',workspace:{cwd:root},executionPermissions:{mode:'custom',sandboxedCommands:true,folders:[{path:root,access:'read-write'}]}};
 const identity=commandIdentity(schedule,[fixtureNode(root),'job.js','private-data-value']),saved=addScheduleAccess(schedule,{commandScope:{scopeHash:identity.scopeHash,sourceHash:identity.sourceHash,inputs:identity.inputs}});
 assert.doesNotMatch(JSON.stringify(saved.accessOverlay),/private-data-value/);assert.equal(reviewFutureScheduleAccess(saved,{revision:'one'}).rows[0].state,'awaiting-comparison');
 fs.writeFileSync(file,'console.log(2)');const row=reviewFutureScheduleAccess(saved,{revision:'one'}).rows[0];assert.equal(row.state,'fresh-consent');assert.deepEqual(row.changedSources,[file]);
});
test('command diagnostics show changed fingerprints and pinned source paths without arguments',()=>{
 const identity={scopeHash:'a',sourceHash:'new',inputs:[{path:'/synthetic/job.js',sha256:'new'}]},rows=commandGrantDiagnostics([{id:'old',commandScope:{scopeHash:'a',sourceHash:'old'}},{id:'new',commandScope:{scopeHash:'b',sourceHash:'old',inputs:[{path:'/synthetic/job.js',sha256:'old'},{path:'/synthetic/deleted.js',sha256:'old'}]}}],identity);
 assert.equal(rows[0].sourceDetailsAvailable,false);assert.equal(rows[0].scopeChanged,false);assert.equal(rows[0].sourceChanged,true);
 assert.deepEqual(rows[1].changedSources,[{path:'/synthetic/job.js',change:'changed'},{path:'/synthetic/deleted.js',change:'removed'}]);assert.doesNotMatch(JSON.stringify(rows),/commandHash|argv|inputJson/);
 assert.equal(commandGrantDiagnostics([{id:'old',commandScope:{scopeHash:'a',sourceHash:'new'}}],{...identity,input:'json-stdin'})[0].inputContractChanged,true);
});
test('entrypoint contract is limited to system cat and approved regular data files',t=>{
 if(process.platform==='win32')return;const root=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'scope-cat-'))),file=path.join(root,'data.txt');fs.writeFileSync(file,'data');t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 const schedule={provider:'codex',workspace:{cwd:root},executionPermissions:{mode:'custom',sandboxedCommands:true,folders:[{path:root,access:'read'}]}};
 const identity=commandIdentity(schedule,['/bin/cat','data.txt']),grant=declarativeEntrypoint(identity,['/bin/cat','data.txt'],schedule,false);assert.equal(grant.contract,'cat-files-v1');
 for(const argv of [['/bin/cat','-n','data.txt'],['/bin/cat','/etc/passwd'],['/bin/cat','missing']])assert.equal(declarativeEntrypoint(identity,argv,schedule,false),null);
 assert.equal(declarativeEntrypoint(identity,['/bin/cat','data.txt'],schedule,true),null);assert.equal(declarativeEntrypoint(identity,['/bin/cat','data.txt'],schedule,false,['data.txt']),null);
 const shell=commandIdentity(schedule,['/bin/sh','-c','true']);assert.equal(declarativeEntrypoint(shell,['/bin/sh','-c','true'],schedule,false),null);
});
