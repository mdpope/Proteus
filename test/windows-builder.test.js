import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {EventEmitter} from 'node:events';
import {spawnSync} from 'node:child_process';
import {createRequire} from 'node:module';
import packages from '../desktop/updates/update-package.cjs';
import builder from '../desktop/updates/windows-builder.cjs';
import {privateTemporaryDirectory} from '../src/shared/private-paths.cjs';
test('configured Windows toolchain has one child PATH with inherited search locations preserved',()=>{
 const original={Path:'C:\\Windows\\System32;C:\\Git\\cmd',PATH:'C:\\Legacy',SystemRoot:'C:\\Windows',OTHER:'retained'};
 const result=builder.buildEnvironment({node:'C:\\Private Tools\\node.exe',git:'C:\\Git\\cmd\\git.exe'},original,'win32');
 assert.deepEqual(result,{SystemRoot:'C:\\Windows',OTHER:'retained',PATH:'C:\\Private Tools;C:\\Git\\cmd;C:\\Legacy;C:\\Windows\\System32',PATHEXT:'.COM;.EXE;.BAT;.CMD'});
 assert.equal(original.Path,'C:\\Windows\\System32;C:\\Git\\cmd');assert.equal(original.PATH,'C:\\Legacy');
});
test('a lifecycle child finds the configured node with no developer executable on inherited PATH',()=>{
 const inherited=Object.fromEntries(Object.entries(process.env).filter(([key])=>key.toLowerCase()!=='path'));
 inherited.PATH=path.join(os.tmpdir(),'nonexistent-proteus-tool-directory');
 const script="process.stdout.write(require('node:child_process').execFileSync('node',['-p','process.execPath'],{encoding:'utf8'}).trim())";
 assert.notEqual(spawnSync(process.execPath,['-e',script],{env:inherited,encoding:'utf8'}).status,0);
 const env=builder.buildEnvironment({node:process.execPath,git:path.join(os.tmpdir(),'unused-git','git')},inherited);
 const child=spawnSync(process.execPath,['-e',script],{env,encoding:'utf8'});
 assert.equal(child.status,0,child.stderr);assert.equal(fs.realpathSync(child.stdout),fs.realpathSync(process.execPath));
});
test('a private npm launcher is bound to configured paths and cannot overwrite earlier build evidence',t=>{
 const root=privateTemporaryDirectory(path.join(os.tmpdir(),'proteus-npm-launcher-'));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 const policy={node:'C:\\Private Tools\\node.exe',npmCli:'C:\\npm cache\\100% !\\npm-cli.js',git:'C:\\Git\\cmd\\git.exe'},original={Path:'C:\\Windows\\System32'};
 const env=builder.prepareBuildEnvironment(policy,root,original,'win32');
 assert.equal(env.TEMP,path.join(root,'private-temp'));assert.equal(env.TMP,env.TEMP);assert.equal(env.TMPDIR,env.TEMP);assert.ok(fs.statSync(env.TEMP).isDirectory());
 const file=path.join(root,'toolchain','npm.cmd'),bytes=fs.readFileSync(file,'utf8');
 assert.equal(env.PATH.split(';')[0],path.dirname(file));assert.deepEqual(original,{Path:'C:\\Windows\\System32'});
 assert.match(bytes,/DisableDelayedExpansion/);assert.ok(bytes.includes('"C:\\Private Tools\\node.exe" "C:\\npm cache\\100%% !\\npm-cli.js" %*'));
 assert.throws(()=>builder.prepareBuildEnvironment(policy,root,original,'win32'),/EEXIST/);assert.equal(fs.readFileSync(file,'utf8'),bytes);
});
test('the native packaging collector invokes configured npm and preserves failure status without a global shim',{skip:process.platform!=='win32'},t=>{
 const root=privateTemporaryDirectory(path.join(os.tmpdir(),'proteus npm %!-'));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 const cli=path.join(root,'selected npm-cli.cjs');
 fs.writeFileSync(cli,"if(process.argv.includes('--probe-failure')){console.error('configured CLI failure');process.exitCode=17;}else console.log(JSON.stringify({executable:process.execPath,args:process.argv.slice(2)}));");
 const inherited=Object.fromEntries(Object.entries(process.env).filter(([key])=>key.toLowerCase()!=='path'));
 inherited.PATH=path.join(process.env.SystemRoot,'System32');
 const policy={node:process.execPath,npmCli:cli,git:path.join(root,'unused-git','git.exe')};
 const env=builder.prepareBuildEnvironment(policy,root,inherited);
 const command=path.join(root,'toolchain','npm.cmd'),powershell=path.join(process.env.SystemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe');
 const {buildPowerShellEncodedArgs}=createRequire(import.meta.url)('app-builder-lib/out/node-module-collector/nodeModulesCollector.js');
 const args=['list','--json','value with spaces'];
 const good=spawnSync(powershell,buildPowerShellEncodedArgs(command,args),{env,cwd:root,encoding:'utf8',windowsHide:true});
 assert.equal(good.status,0,good.stderr);const actual=JSON.parse(good.stdout);assert.equal(fs.realpathSync(actual.executable),fs.realpathSync(process.execPath));assert.deepEqual(actual.args,args);
 const bad=spawnSync(powershell,buildPowerShellEncodedArgs(command,['--probe-failure']),{env,cwd:root,encoding:'utf8',windowsHide:true});
 assert.equal(bad.status,17);assert.equal(bad.stdout,'');assert.match(bad.stderr,/configured CLI failure/);
});
test('only configured Windows builders dispatch fixed commands, and operation receipts prevent duplicate builds',t=>{
 const root=privateTemporaryDirectory(path.join(os.tmpdir(),'proteus-builder-'));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 const request={operationId:randomUUID(),sourceCommit:'a'.repeat(40),version:'0.2.34'},args={platform:'win32'};
 assert.throws(()=>builder.startBuild(root,request,args),/release consumer/);
 const policy={schemaVersion:1,root,repository:builder.repository,...Object.fromEntries(['source','node','npmCli','git','publisherKey'].map(name=>[name,path.join(root,name)]))};packages.atomic(path.join(root,'windows-builder.json'),policy);
 let calls=0;const child=new EventEmitter();child.unref=()=>{};
 args.launch=(file,argv,options)=>{calls++;assert.equal(file,policy.node);assert.equal(path.basename(argv[0]),'windows-build-worker.cjs');assert.equal(argv[1],path.join(root,'builds',request.operationId,'job.json'));assert.equal(options.shell,false);assert.equal(options.env.PATH.split(';')[0],path.win32.dirname(policy.node));assert.equal(Object.keys(options.env).filter(key=>key.toLowerCase()==='path').length,1);assert.equal(argv.includes(request.sourceCommit),false);return child;};
 const first=builder.startBuild(root,request,args);assert.equal(first.job.phase,'starting');assert.equal(calls,1);
 const same=builder.startBuild(root,request,args);assert.equal(same.reconciled,true);assert.equal(calls,1);
 assert.throws(()=>builder.startBuild(root,{...request,sourceCommit:'b'.repeat(40)},args),/different source/);
 assert.throws(()=>builder.startBuild(root,{...request,operationId:randomUUID()},args),/current Windows build/);
 child.emit('error',Error('synthetic spawn failure'));assert.equal(builder.buildStatus(root).job.phase,'attention');assert.equal(builder.startBuild(root,request,args).job.phase,'attention');assert.equal(calls,1);
 const failed=builder.buildStatus(root).job;
 assert.throws(()=>builder.cancelBuild(root,{operationId:request.operationId,buildRequestHash:'changed'}),/request hash/);
 assert.equal(builder.cancelBuild(root,{operationId:request.operationId,buildRequestHash:failed.requestHash}).job.phase,'cancelled');
 assert.equal(builder.startBuild(root,request,args).job.phase,'cancelled','Cancelling does not replay the same operation');
 assert.throws(()=>builder.startBuild(root,request,{...args,platform:'linux'}),/designated Windows/);
});
test('a launched worker that exits before its first update is reconciled without replay',t=>{
 const root=privateTemporaryDirectory(path.join(os.tmpdir(),'proteus-builder-early-exit-'));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 const operationId=randomUUID(),directory=path.join(root,'builds',operationId),file=path.join(directory,'job.json'),requestHash='c'.repeat(64);
 fs.mkdirSync(directory,{recursive:true});
 packages.atomic(path.join(root,'build-current.json'),{operationId});
 const original={schemaVersion:1,root,operationId,requestHash,phase:'starting'};packages.atomic(file,original);
 assert.equal(builder.buildStatus(root).job.phase,'starting','An unobserved launch is not evidence of exit');
 packages.atomic(path.join(directory,'launch.json'),{pid:process.pid});
 const live=builder.buildStatus(root);assert.equal(live.job.phase,'starting');assert.equal(live.job.running,true);
 assert.throws(()=>builder.cancelBuild(root,{operationId,buildRequestHash:requestHash}),/observed process exit/);
 const exited=spawnSync(process.execPath,['-e','process.exit(19)']);assert.equal(exited.status,19);assert.ok(exited.pid>0);
 packages.atomic(path.join(directory,'launch.json'),{pid:exited.pid});
 const stopped=builder.buildStatus(root);assert.equal(stopped.job.phase,'attention');assert.equal(stopped.job.running,false);assert.match(stopped.job.error,/stopped without a final receipt/);
 assert.deepEqual(JSON.parse(fs.readFileSync(file,'utf8')),original,'Inspection preserves original failed launch evidence');
 const cancelled=builder.cancelBuild(root,{operationId,buildRequestHash:requestHash});assert.equal(cancelled.job.phase,'cancelled');assert.equal(cancelled.job.priorFailure,stopped.job.error);
 assert.equal(JSON.parse(fs.readFileSync(path.join(directory,'launch.json'),'utf8')).pid,exited.pid);
});

test('legacy Windows policies remain readable but no signing reference reaches a new worker',t=>{
 const root=privateTemporaryDirectory(path.join(os.tmpdir(),'proteus-builder-keyless-'));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 const value={schemaVersion:1,root,repository:builder.repository,publisherKey:path.join(root,'never-read.pem'),...Object.fromEntries(['source','node','npmCli','git'].map(k=>[k,path.join(root,k)]))};
 packages.atomic(path.join(root,'windows-builder.json'),value);
 const policy=builder.readPolicy(root);assert.equal(policy.signingAuthority,'external');assert.equal(Object.hasOwn(policy,'publisherKey'),false);
 assert.equal(JSON.parse(fs.readFileSync(path.join(root,'windows-builder.json'))).publisherKey,value.publisherKey,'inspection does not mutate existing policy or key');
 packages.atomic(path.join(root,'windows-builder.json'),{...policy,schemaVersion:2});assert.equal(builder.readPolicy(root).signingAuthority,'external');
});

test('repository diagnostics distinguish connectivity and credential routes without echoing native output',()=>{
 for(const [error,code] of [[{stderr:'fatal: Could not resolve host: fixture.private'},'dns'],[{stderr:'cannot run credential helper at private path'},'helper'],[{stderr:'Authentication failed for https://private.invalid'},'authentication'],[{killed:true},'timeout'],[{},'unreachable']]){
  const result=builder.githubConnectionIssue(error);assert.equal(result.code,code);assert.doesNotMatch(result.reason,/fixture\.private|private\.invalid|private path/);
 }
});
