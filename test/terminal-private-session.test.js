import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {TerminalStore} from '../src/services/tools/terminals.js';
import {WorkspaceFiles} from '../src/services/workspaces/workspace-files.js';
import {remoteTerminals} from '../src/services/tools/remote-terminals.js';
import {privateTemporaryDirectory} from '../src/shared/private-paths.cjs';
import {ClaudeSetupToken} from '../src/providers/claude-setup-token.js';

function fixture(t){
 const home=privateTemporaryDirectory(path.join(os.tmpdir(),'proteus-private-terminal-'));
 const calls=[],children=[];
 const spawnPty=(file,args,settings)=>{
  calls.push({file,args,settings});let data,exit;
  const child={pid:910000+children.length,writes:[],onData:h=>{data=h;return {dispose(){data=null;}};},onExit:h=>{exit=h;return {dispose(){exit=null;}};},
   write(v){this.writes.push(v);},resize(){},kill(signal){exit?.({exitCode:0,signal});},data:v=>data?.(v),exit:v=>exit?.(v)};
  children.push(child);return child;
 };
 const store=new TerminalStore(home,{workspaceFiles:new WorkspaceFiles(()=>({workspaces:[{id:'w',name:'W',cwd:home,additionalDirectories:[]}],libraryFolders:[]})),spawnPty,killGroup:()=>{}});
 t.after(async()=>{await store.dispose();fs.rmSync(home,{recursive:true,force:true});});
 return {home,store,calls,children};
}

test('a private setup shell is user-only and never persisted',async t=>{
 const {home,store,calls,children}=fixture(t);
 const secret='sk-ant-oat01-'+'X'.repeat(40);
 process.env.CLAUDE_CODE_OAUTH_TOKEN='inherited-must-not-leak';
 t.after(()=>{delete process.env.CLAUDE_CODE_OAUTH_TOKEN;});
 const session=await store.createPrivate({name:'Claude setup token (private)',file:process.execPath,args:['-e','process.exit(0)'],env:{PROTEUS_CLAUDE:process.execPath},unset:['CLAUDE_CODE_OAUTH_TOKEN']});
 assert.equal(session.private,true);
 assert.equal(calls[0].settings.env.CLAUDE_CODE_OAUTH_TOKEN,undefined);
 assert.equal(calls[0].settings.env.HISTFILE,'/dev/null');
 children[0].data('Your token: '+secret+'\r\n');
 // The local owner window can render it.
 assert.match(store.snapshot(session.id).data,/sk-ant-oat01/);
 // Agents, paired devices and transcripts cannot reach it.
 assert.equal(store.shareableList().some(item=>item.id===session.id),false);
 assert.throws(()=>store.agentAccess.set(session.id,true,0),/private/);
 assert.equal(store.agentAccess.handle({action:'list'},'operator').terminals.some(item=>item.id===session.id),false);
 assert.equal(remoteTerminals(store,'options',{},()=>{}).sessions.some(item=>item.id===session.id),false);
 assert.throws(()=>remoteTerminals(store,'read',{id:session.id},()=>{}),/private/);
 assert.throws(()=>store.saveTranscript(session.id,{projectId:'p',title:'x'}),/never saved/);
 const exited=store.waitForPrivate(session.id);
 children[0].exit({exitCode:0});
 assert.deepEqual(await exited,{exitCode:0,signal:undefined});
 await store.historyWriter.close(()=>store.historyRecord);
 const files=fs.readdirSync(home,{recursive:true}).map(String);
 for(const file of files){
  const full=path.join(home,file);
  if(fs.statSync(full).isFile())assert.equal(fs.readFileSync(full).includes(secret),false,file+' must not contain the token');
 }
 assert.equal(store.history.has(session.id),false);
});

test('renderer terminal creation cannot request a private task',async t=>{
 const {store,calls}=fixture(t);
 await store.handle({action:'create',private:true,file:'/bin/sh',args:['-c','echo'],name:'x'}).catch(()=>{});
 assert.equal(calls.some(call=>call.file==='/bin/sh'&&call.args.includes('echo')),false);
});

test('setup task supplies both commands without any token argument',async()=>{
 const setup=new ClaudeSetupToken(os.tmpdir(),{enabled:true});
 setup.checkRuntime=async()=>{};
 const task=await setup.setupTask('/opt/claude');
 assert.equal(task.file,'/bin/zsh');
 const script=task.args.at(-1);
 assert.match(script,/"\$PROTEUS_CLAUDE" setup-token/);
 assert.match(script,/add-generic-password -U -s "Proteus Claude Setup Token" -a "claude-code-oauth" -w\n/);
 assert.match(script,/CLAUDE_CONFIG_DIR="\$setup_dir"/);
 assert.deepEqual(task.env,{PROTEUS_CLAUDE:'/opt/claude'});
 assert.ok(task.unset.includes('CLAUDE_CODE_OAUTH_TOKEN'));
});
