import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {EventEmitter} from 'node:events';
import {randomUUID} from 'node:crypto';
import {atomicJSON,readJSON} from '../../shared/files.js';
import {revision} from '../scheduling/schedules.js';
import {TerminalTranscripts} from './terminal-transcripts.js';
import {TerminalAgentAccess} from './terminal-agent.js';
import {TerminalOutputBuffer} from './terminal-output-buffer.js';
import {RunWriter} from '../chats/run-writer.js';
import {ProteusTmux} from './terminal-tmux.js';
import {defaultTerminalShell,terminalShellArgs} from './terminal-shell.js';
// Private sessions are user-only: no saved scrollback, transcripts, agent access or
// paired-device access. Only internal owner code can request one (a Symbol cannot
// cross IPC or HTTP JSON).
export const PRIVATE_TERMINAL=Symbol('proteus.private-terminal');
const MAX_BUFFER=512*1024,VIEW_TAIL=32*1024,MAX_INPUT=64*1024,MAX_SESSIONS=12;
const colors=['black','red','green','yellow','blue','magenta','cyan','white','brightBlack','brightRed','brightGreen','brightYellow','brightBlue','brightMagenta','brightCyan','brightWhite'];
const themeKeys=new Set(['background','foreground','cursor','cursorAccent','selectionBackground','selectionForeground',...colors]);
const defaultProfile=()=>({id:'default',name:'Default shell',shell:defaultTerminalShell(),command:'',workingDirectory:'',fontFamily:'ui-monospace, SFMono-Regular, Menlo, monospace',fontSize:14,scrollback:5000,theme:{background:'#111716',foreground:'#edf2ec',cursor:'#c2e8a0'}});
function text(value,max,label){if(typeof value!=='string'||value.length>max||value.includes('\0'))throw new Error('Invalid '+label+'.');return value;}
function dimensions(cols=80,rows=24){if(!Number.isInteger(cols)||cols<2||cols>500||!Number.isInteger(rows)||rows<1||rows>300)throw new Error('Terminal size must be 2–500 columns and 1–300 rows.');return {cols,rows};}
function validateProfile(input){
 const p={...defaultProfile(),...input};if(!/^[a-zA-Z0-9_-]{1,80}$/.test(p.id))throw new Error('Use a valid profile ID.');text(p.name,100,'profile name');if(!p.name.trim())throw new Error('Name the terminal profile.');text(p.shell,4096,'shell');if(!path.isAbsolute(p.shell))throw new Error('Choose an absolute shell executable.');text(p.command,16000,'startup command');text(p.workingDirectory,4096,'working directory');if(p.workingDirectory&&!path.isAbsolute(p.workingDirectory))throw new Error('Use an absolute starting folder.');text(p.fontFamily,300,'font family');if(!Number.isFinite(p.fontSize)||p.fontSize<8||p.fontSize>40)throw new Error('Font size must be 8–40.');if(!Number.isInteger(p.scrollback)||p.scrollback<0||p.scrollback>10000)throw new Error('Scrollback must be 0–10000 lines.');
 const theme={};if(!p.theme||typeof p.theme!=='object'||Array.isArray(p.theme))throw new Error('Choose valid theme colors.');for(const [key,value]of Object.entries(p.theme)){if(!themeKeys.has(key)||typeof value!=='string'||!/^#[\da-f]{6}$/i.test(value))throw new Error('Theme values must be six-digit hex colors.');theme[key]=value;}
 return {id:p.id,name:p.name.trim(),shell:p.shell,command:p.command,workingDirectory:p.workingDirectory,fontFamily:p.fontFamily,fontSize:p.fontSize,scrollback:p.scrollback,theme};
}
function boundedText(file){const info=fs.statSync(file);if(!info.isFile()||info.size>256*1024)throw new Error('Ghostty configuration is too large.');return fs.readFileSync(file,'utf8');}
function expandHome(value){return value.startsWith('~/')?path.join(os.homedir(),value.slice(2)):value;}
export function importGhosttyProfile({configFiles=[path.join(os.homedir(),'.config/ghostty/config'),path.join(os.homedir(),'Library/Application Support/com.mitchellh.ghostty/config')],themeRoots=[path.join(os.homedir(),'.config/ghostty/themes'),'/Applications/Ghostty.app/Contents/Resources/ghostty/themes']}={}){
 const profile={...defaultProfile(),id:'ghostty',name:'Ghostty settings'},unsupported=new Set(),sources=[];const explicit=[],themeEntries=[];
 const parse=source=>source.split(/\r?\n/).map(line=>line.trim()).filter(line=>line&&!line.startsWith('#')).flatMap(line=>{const pos=line.indexOf('=');if(pos<1)return [];let value=line.slice(pos+1).trim();if(value.startsWith('"')&&value.endsWith('"')){try{value=JSON.parse(value);}catch{}}return [[line.slice(0,pos).trim(),value]];});
 for(const file of configFiles){if(!fs.existsSync(file))continue;sources.push(file);explicit.push(...parse(boundedText(file)));}
 if(!sources.length)throw new Error('No installed Ghostty configuration was found.');
 const themeName=explicit.filter(([key])=>key==='theme').at(-1)?.[1];
 if(themeName){let found=false;for(const root of themeRoots){if(!fs.existsSync(root))continue;const candidate=path.resolve(root,themeName);const relative=path.relative(root,candidate);if(relative.startsWith('..')||path.isAbsolute(relative))continue;if(!fs.existsSync(candidate))continue;const real=fs.realpathSync(candidate),base=fs.realpathSync(root);if(!real.startsWith(base+path.sep))continue;themeEntries.push(...parse(boundedText(real)));found=true;break;}if(!found)unsupported.add('theme: unavailable or adaptive theme');}
 const mappings={'background':'background','foreground':'foreground','cursor-color':'cursor','selection-background':'selectionBackground','selection-foreground':'selectionForeground'};
 for(const [key,value]of [...themeEntries,...explicit]){
  if(key==='theme')continue;
  if(mappings[key]){const color=value.startsWith('#')?value:'#'+value;if(/^#[\da-f]{6}$/i.test(color))profile.theme[mappings[key]]=color;else unsupported.add(key);}
  else if(key==='palette'){const match=value.match(/^(\d+)\s*=\s*#?([\da-f]{6})$/i);if(match&&Number(match[1])<16)profile.theme[colors[Number(match[1])]]='#'+match[2];else unsupported.add(key);}
  else if(key==='font-family')profile.fontFamily=value||defaultProfile().fontFamily;
  else if(key==='font-size'&&Number(value)>=8&&Number(value)<=40)profile.fontSize=Number(value);
  else if(key==='command')profile.command=value;
  else if(key==='working-directory'){const expanded=expandHome(value);if(path.isAbsolute(expanded))profile.workingDirectory=expanded;else unsupported.add(key);}
  else unsupported.add(key);
 }
 return {profile:validateProfile(profile),unsupported:[...unsupported].sort(),source:sources,renderer:'Ghostty VT (WebAssembly)'};
}
export class TerminalStore extends EventEmitter {
 constructor(home,{workspaceFiles,spawnPty,ghosttyOptions,killGroup,tmux}={}){
  super();
  if(!workspaceFiles)throw Error('Configured workspace files are required.');
  this.file=path.join(home,'terminal-profiles.json');
  this.historyFile=path.join(home,'terminal-history.json');
  Object.assign(this,{workspaceFiles,spawnPty,ghosttyOptions});
  this.sessions=new Map();this.history=new Map();
  this.pendingSpawns=new Set();this.pendingCreates=new Set();this.unconfirmedStarts=new Set();
  this.agentAccess=new TerminalAgentAccess(this,{home});
  this.tmux=tmux||new ProteusTmux(home);
  this.killGroup=killGroup||((pid,signal)=>{try{process.kill(-pid,signal);}catch{}});
  this.closing=false;
  this.loadHistory();
  this.transcripts=new TerminalTranscripts(home);
  this.pruneTranscripts();
  const history=this.history;
  this.historyRecord={schemaVersion:1,get items(){return [...history.values()];}};
  Object.defineProperty(this.historyRecord,'id',{value:'terminal-history'});
  this.historyWriter=new RunWriter({
   fileFor:()=>this.historyFile,delayMs:2000,
   onError:error=>this.emit('event',{type:'history-error',code:error.code||'IO_ERROR'}),
  });
 }
 loadHistory(){const saved=readJSON(this.historyFile,{schemaVersion:1,items:[]});if(saved.schemaVersion!==1||!Array.isArray(saved.items))return;for(const item of saved.items.slice(-32)){if(typeof item?.id!=='string'||typeof item?.profileId!=='string'||typeof item?.data!=='string')continue;this.history.set(item.id,{...item,agentShared:false,agentAccessRevision:0,data:Buffer.from(item.data).subarray(-MAX_BUFFER).toString('utf8'),status:item.status==='running'?(item.persistence==='tmux'?'detached':'exited'):item.status});}}
 saveHistory(){this.historyWriter.writeNow(this.historyRecord);}
 remember(record){
  if(record.private)return;
  const {agentShared,agentAccessRevision,...saved}=this.info(record);
  const captured=record.transcriptStarted&&!record.transcriptFailed;
  const item={...saved,get data(){return captured?record.output.frame(undefined,VIEW_TAIL).data:record.output.data;},
   seq:record.seq,truncated:record.truncated||(captured&&record.output.end>VIEW_TAIL),transcriptIncomplete:!!record.transcriptFailed};
  this.history.delete(record.id);this.history.set(record.id,item);
  if(this.history.size>32){this.history.delete(this.history.keys().next().value);this.pruneTranscripts();}
  this.historyWriter.defer(this.historyRecord);
 }
 outputFrame(id,cursor){
  const session=this.find(id);
  return {...session.output.frame(cursor,VIEW_TAIL),session:this.info(session),seq:session.seq};
 }
 outputHistory(id,before){
  const session=this.sessions.get(id)||this.history.get(id);
  if(!session)throw Error('This terminal is no longer available.');
  if(this.transcripts.outputSize(id)===null)return {...this.transcripts.legacyPageBefore(session.output?.data??session.data,before),partial:!!(session.truncated||session.transcriptFailed||session.transcriptIncomplete)};
  return {...this.transcripts.pageBefore(id,before),partial:!!(session.transcriptFailed||session.transcriptIncomplete)};
 }
 profiles(){const value=readJSON(this.file,{schemaVersion:1,profiles:[defaultProfile()]});if(value.schemaVersion!==1||!Array.isArray(value.profiles)||value.profiles.length<1||value.profiles.length>24)throw new Error('Invalid terminal profiles.');return {...value,profiles:value.profiles.map(validateProfile),revision:revision(value)};}
 saveProfiles(profiles,expectedRevision){if(this.profiles().revision!==expectedRevision)throw new Error('Terminal profiles changed. Reload before saving.');if(!Array.isArray(profiles)||!profiles.length||profiles.length>24)throw new Error('Keep 1–24 terminal profiles.');const value={schemaVersion:1,profiles:profiles.map(validateProfile)};if(new Set(value.profiles.map(p=>p.id)).size!==value.profiles.length)throw new Error('Terminal profile IDs must be unique.');atomicJSON(this.file,value);return this.profiles();}
 info(record){return {id:record.id,...(record.private?{private:true}:{}),agentShared:this.agentAccess.shared(record.id),agentAccessRevision:record.agentAccessRevision||0,profileId:record.profile.id,name:record.profile.name,rootId:record.rootId,directory:record.directory,cwd:record.cwd,status:record.status,exitCode:record.exitCode,signal:record.signal,createdAt:record.createdAt,cols:record.cols,rows:record.rows,persistence:record.persistence||'process',tmuxSessionId:record.tmuxSessionId||null,tmuxSessionTag:record.tmuxSessionTag||null,appearance:{fontFamily:record.profile.fontFamily,fontSize:record.profile.fontSize,scrollback:record.profile.scrollback,theme:record.profile.theme},renderer:'Ghostty VT (WebAssembly)'};}
 list(){return [...this.history.values()].filter(item=>!this.sessions.has(item.id)).map(item=>Object.fromEntries(Object.keys(item).filter(key=>!['data','seq','truncated'].includes(key)).map(key=>[key,item[key]]))).concat([...this.sessions.values()].map(record=>this.info(record)));}
 find(id){const session=this.sessions.get(id);if(!session)throw new Error('This terminal process is no longer available. Open a new shell to resume.');return session;}
 /** Agent, paired-device and transcript paths use this view; private setup shells are excluded. */
 findShareable(id){const session=this.find(id);if(session.private)throw new Error('This private terminal is available only to the user on this computer.');return session;}
 shareableList(){return this.list().filter(item=>!item.private);}
 // Reserve before the first import/await so updates, disposal and capacity limits
 // observe the whole creation operation, not only an established PTY child.
 async create(options={}){
  if(this.closing)throw new Error('Terminals are shutting down.');
  const active=[...this.sessions.values()].filter(s=>s.status==='running').length;
  const starting=[...this.pendingCreates].filter(item=>!item.started).length;
  if(active+starting>=MAX_SESSIONS)throw new Error('Close an active terminal before opening another.');
  let finish;
  const reservation={started:false,finished:new Promise(resolve=>{finish=resolve;})};
  this.pendingCreates.add(reservation);
  try{return await this.#createSession(options,reservation);}
  catch(error){
   // A failed startup can still own processes. Only actual guardian exit clears
   // this blocker; a timeout or failed termination request cannot clear it.
   if(error.cleanupUnconfirmed){
    this.unconfirmedStarts.add(error);
    error.cleanupCompleted?.then(()=>this.unconfirmedStarts.delete(error),()=>{});
   }
   throw error;
  }finally{this.pendingCreates.delete(reservation);finish();}
 }
 async #createSession({profileId='default',rootId,directory='',cols=80,rows=24,resumeShell=false,persistence='process',tmuxSessionId=null,tmuxSessionTag=null,authorize,[PRIVATE_TERMINAL]:privateTask}={},reservation){
  if(privateTask)return this.#createPrivate(privateTask,cols,rows,reservation);
  dimensions(cols,rows);if(typeof resumeShell!=='boolean')throw new Error('Invalid terminal restart mode.');
  if(!['process','tmux'].includes(persistence))throw new Error('Choose process or tmux persistence.');if(persistence==='process'&&tmuxSessionId)throw new Error('A tmux session needs tmux persistence.');
  const profile=this.profiles().profiles.find(p=>p.id===profileId);if(!profile)throw new Error('Choose an existing terminal profile.');
  let selected;
  if(rootId)selected=this.workspaceFiles.resolve(rootId,directory,true);
  else {const roots=this.workspaceFiles.roots().roots;const preferred=profile.workingDirectory?fs.realpathSync(profile.workingDirectory):null;for(const root of roots){if(!root.available)continue;const base=fs.realpathSync(root.path),relative=preferred?path.relative(base,preferred):'';if(!preferred||relative===''||(!relative.startsWith('..'+path.sep)&&relative!=='..'&&!path.isAbsolute(relative))){selected=this.workspaceFiles.resolve(root.id,relative,true);break;}}}
  if(!selected)throw new Error('Choose a starting folder inside a configured workspace or repository.');fs.accessSync(profile.shell,fs.constants.X_OK);
  // Startup commands are explicit profile actions, never replayed during restoration.
  const args=terminalShellArgs(profile.shell,profile.command,resumeShell);
  const spawn=this.spawnPty||(process.platform==='win32'&&persistence==='process'?(await import('./windows-terminal/proxy.js')).spawnWindowsPty:(await import('node-pty')).spawn);
  if(this.closing)throw new Error('Terminals are shutting down.');
  authorize?.();
  if(persistence==='tmux'){
    const current=this.tmux.sessions();if(!current.available)throw new Error('tmux is not available on this computer.');
    if(tmuxSessionId){this.tmux.validate(tmuxSessionId);const selectedSession=current.managedSessions.find(item=>item.id===tmuxSessionId&&item.tag===tmuxSessionTag);if(!selectedSession)throw new Error('This Proteus tmux session identity changed or is unavailable.');if(selectedSession.attached||[...this.sessions.values()].some(item=>item.status==='running'&&item.tmuxSessionId===tmuxSessionId))throw new Error('This tmux session already has an attached viewer.');}
    else{tmuxSessionId='proteus-'+randomUUID();tmuxSessionTag=this.tmux.create({id:tmuxSessionId,cwd:selected.resolved,shell:profile.shell,args}).tag;}
  }
  const env={...process.env,TERM:'xterm-256color',COLORTERM:'truecolor',TERM_PROGRAM:'Proteus'};delete env.TMUX;delete env.TMUX_PANE;
  const spawned=spawn(persistence==='tmux'?this.tmux.binary:profile.shell,persistence==='tmux'?this.tmux.attachArgs(tmuxSessionId,tmuxSessionTag):args,{name:'xterm-256color',cols,rows,cwd:selected.resolved,env,encoding:'utf8'});
  // Async guardian startup is included in disposal and capacity accounting.
  let child=spawned;if(spawned?.then){const pending=Promise.resolve(spawned).then(async value=>{if(value.ownsProcessTree&&this.closing){await value.close();throw Error('Terminals are shutting down.');}return value;});this.pendingSpawns.add(pending);try{child=await pending;}finally{this.pendingSpawns.delete(pending);}}
  const record={id:randomUUID(),agentAccessRevision:0,profile,rootId:selected.root.id,directory:selected.relative,cwd:selected.resolved,cols,rows,child,status:'running',persistence,tmuxSessionId,tmuxSessionTag,createdAt:new Date().toISOString(),output:new TerminalOutputBuffer(MAX_BUFFER),seq:0,truncated:false};this.sessions.set(record.id,record);reservation.started=true;this.remember(record);
  this.#wire(record,child);
  return this.info(record);
 }
 #wire(record,child){
  record.dataSub=child.onData(data=>{
   if(typeof data!=='string'||!data)return;
   if(!record.private)this.transcripts.remember(record,data);
   for(let start=0;start<data.length;){
    let end=Math.min(data.length,start+32768);
    if(/^[\uDC00-\uDFFF]$/.test(data[end]||''))end--;
    const slice=data.slice(start,end);
    // Large callback strings must not stay alive through small retained slices.
    const chunk=data.length>MAX_BUFFER?Buffer.from(slice).toString('utf8'):slice;
    start=end;
    record.output.append(chunk);
    record.truncated=record.output.start>0;
    record.seq++;
    this.emit('event',{type:'data',id:record.id,seq:record.seq,data:chunk});
   }
   this.remember(record);
  });
  record.exitSub=child.onExit(({exitCode,signal})=>{if(record.exitHandled)return;record.exitHandled=true;record.status='exited';this.transcripts.release(record);if(record.closeFailed)record.closePromise=null;this.agentAccess.revoke(record.id);record.exitCode=exitCode;record.signal=signal;this.remember(record);this.emit('event',{type:'exit',id:record.id,session:this.info(record)});record.resolveExit?.();record.resolvePrivateExit?.({exitCode,signal});if(!child.ownsProcessTree){if(process.platform==='win32'){try{child.kill();}catch{}}this.killGroup(child.pid,'SIGTERM');record.killTimer=setTimeout(()=>this.killGroup(child.pid,'SIGKILL'),1000);record.killTimer.unref?.();}});
  for(const item of [...this.sessions.values()])if(this.sessions.size>32&&item.status!=='running'&&item!==record){clearTimeout(item.killTimer);item.dataSub?.dispose();item.exitSub?.dispose();this.sessions.delete(item.id);}
 }
 async #createPrivate({name,file,args,cwd,env:extraEnv={},unset=[]},cols,rows,reservation){
  dimensions(cols,rows);
  if(typeof name!=='string'||!name||typeof file!=='string'||!path.isAbsolute(file)||!Array.isArray(args)||!args.every(arg=>typeof arg==='string'))throw Error('Invalid private terminal task.');
  fs.accessSync(file,fs.constants.X_OK);
  const spawn=this.spawnPty||(await import('node-pty')).spawn;
  if(this.closing)throw new Error('Terminals are shutting down.');
  // No shell history, and no inherited credentials the task did not ask for.
  const env={...process.env,...extraEnv,TERM:'xterm-256color',COLORTERM:'truecolor',TERM_PROGRAM:'Proteus',HISTFILE:'/dev/null',SAVEHIST:'0',HISTSIZE:'0'};
  delete env.TMUX;delete env.TMUX_PANE;for(const key of unset)delete env[key];
  const directory=cwd&&fs.statSync(cwd).isDirectory()?cwd:os.homedir();
  let child=spawn(file,args,{name:'xterm-256color',cols,rows,cwd:directory,env,encoding:'utf8'});
  if(child?.then)child=await child;
  const record={id:randomUUID(),private:true,agentAccessRevision:0,profile:{id:'private',name,fontFamily:'ui-monospace, SFMono-Regular, Menlo, monospace',fontSize:14,scrollback:2000,theme:{background:'#111716',foreground:'#edf2ec',cursor:'#c2e8a0'}},rootId:null,directory:'',cwd:directory,cols,rows,child,status:'running',persistence:'process',tmuxSessionId:null,tmuxSessionTag:null,createdAt:new Date().toISOString(),output:new TerminalOutputBuffer(MAX_BUFFER),seq:0,truncated:false};
  this.sessions.set(record.id,record);reservation.started=true;
  record.exited=new Promise(resolve=>{record.resolvePrivateExit=resolve;});
  this.#wire(record,child);
  return this.info(record);
 }
 /** Resolves with the exit status of a private task; output never leaves this process except to local windows. */
 waitForPrivate(id){const record=this.sessions.get(id);if(!record?.private)throw Error('This private terminal is no longer available.');return record.exited;}
 createPrivate(task,{cols=100,rows=28}={}){return this.create({cols,rows,[PRIVATE_TERMINAL]:task});}
 snapshot(id,tail=false){const s=this.sessions.get(id);if(s)return {...(tail?s.output.frame(undefined,VIEW_TAIL):{data:s.output.data}),session:this.info(s),seq:s.seq,truncated:s.truncated,live:s.status==='running'};const archived=this.history.get(id);if(archived){const {data,seq,truncated,...session}=archived;const result={session,data:tail?data.slice(-VIEW_TAIL):data,seq,truncated,live:false};if(archived.persistence==='tmux'&&archived.status!=='ended'&&archived.tmuxSessionId&&archived.tmuxSessionTag){try{result.detachedOutput=this.tmux.capture(archived.tmuxSessionId,archived.tmuxSessionTag);}catch(error){result.detachedOutputError=error.message;}}return result;}throw new Error('This terminal is no longer available.');}
 write(id,data){const s=this.find(id);if(s.status!=='running')throw new Error('This terminal has exited.');if(typeof data!=='string'||Buffer.byteLength(data)>MAX_INPUT)throw new Error('Terminal input is limited to 64 KiB per message.');s.child.write(data);return {ok:true};}
 resize(id,cols,rows){const s=this.find(id);dimensions(cols,rows);if(s.status==='running'){s.child.resize(cols,rows);s.cols=cols;s.rows=rows;}return {ok:true};}
 async close(id){
  this.agentAccess.revoke(id);
  const session=this.sessions.get(id);
  if(!session){
   if(this.history.delete(id)){this.saveHistory();this.pruneTranscripts();return {ok:true};}
   throw new Error('This terminal is no longer available.');
  }
  if(session.closePromise)return session.closePromise;
  session.closePromise=(async()=>{
   if(session.status==='running'&&session.child.ownsProcessTree){
    // A rejected ownership close leaves this session active and blocks updates.
    // Never substitute legacy PID cleanup for an unconfirmed Job Object exit.
    await session.child.close();
   }else if(session.status==='running'){
    const exit=new Promise(resolve=>{session.resolveExit=resolve;});
    this.killGroup(session.child.pid,'SIGTERM');
    try{session.child.kill(process.platform==='win32'?undefined:'SIGTERM');}catch{}
    let timer;
    await Promise.race([exit,new Promise(resolve=>{timer=setTimeout(resolve,1000);})]);
    clearTimeout(timer);
    this.killGroup(session.child.pid,'SIGKILL');
    try{if(session.status==='running')session.child.kill(process.platform==='win32'?undefined:'SIGKILL');}catch{}
    if(session.status==='running'){
     session.status='closed';this.emit('event',{type:'exit',id:session.id,session:this.info(session)});
    }
   }
   if(session.killTimer)this.killGroup(session.child.pid,'SIGKILL');
   clearTimeout(session.killTimer);
   session.dataSub?.dispose();session.exitSub?.dispose();this.transcripts.release(session);
   this.sessions.delete(id);session.status=session.persistence==='tmux'?'detached':'closed';
   this.remember(session);
   return {ok:true,detached:session.persistence==='tmux',tmuxSessionId:session.tmuxSessionId||null};
  })();
  try{return await session.closePromise;}
  catch(error){
   session.closeFailed=true;
   // Later actual exit permits metadata cleanup without sending another kill.
   if(session.status!=='running')session.closePromise=null;
   throw error;
  }
 }
 async end(id){const item=this.sessions.get(id)||this.history.get(id);if(!item)throw new Error('This terminal is no longer available.');if(item.persistence!=='tmux'||!item.tmuxSessionId)throw new Error('Only a Proteus tmux session can be ended this way.');this.tmux.end(item.tmuxSessionId,item.tmuxSessionTag);if(this.sessions.has(id))await this.close(id);const archived=this.history.get(id);if(archived){archived.status='ended';this.saveHistory();}return {ok:true,ended:true,tmuxSessionId:item.tmuxSessionId};}
 pruneTranscripts(){const ids=new Set([...this.history.keys(),...this.sessions.keys()]);this.transcripts.prune(ids);this.agentAccess.receipts.prune(ids);}
 saveTranscript(id,target){if(this.sessions.get(id)?.private)throw Error('Private setup sessions are never saved.');return this.transcripts.save(this.snapshot(id),this.sessions.get(id),target);}
 forget(id){if(this.sessions.has(id))throw new Error('Close the terminal viewer before removing its local history.');if(!this.history.delete(id))throw new Error('This terminal history is no longer available.');this.saveHistory();this.pruneTranscripts();return {ok:true};}
 async handle(value={}){switch(value.action){case 'state':return {profiles:this.profiles(),roots:this.workspaceFiles.roots().roots,sessions:this.list(),tmux:await (this.tmux.statusAsync?.()??this.tmux.status())};case 'tmux-sessions':return this.tmux.statusAsync?.()??this.tmux.status();case 'save-profiles':return this.saveProfiles(value.profiles,value.expectedRevision);case 'import-ghostty':return importGhosttyProfile(this.ghosttyOptions);case 'create':return this.create(value);case 'agent-access':return this.agentAccess.set(value.id,value.enabled,value.expectedRevision);case 'snapshot':return this.snapshot(value.id,value.tail===true);case 'output-frame':return this.outputFrame(value.id,value.cursor);case 'output-history':return this.outputHistory(value.id,value.before);case 'write':return this.write(value.id,value.data);case 'resize':return this.resize(value.id,value.cols,value.rows);case 'close':return this.close(value.id);case 'end':return this.end(value.id);case 'forget':return this.forget(value.id);default:throw new Error('Unknown terminal action.');}}
 blockingSessions(){
  return [...this.sessions.values()].filter(session=>session.child&&session.status==='running'&&session.persistence!=='tmux');
 }
 updateBlockers({details=false}={}){
  const blockers=[];
  if(this.pendingCreates.size)blockers.push('A local terminal is still opening. Wait for startup before updating.');
  if(this.unconfirmedStarts.size)blockers.push('A terminal startup failed and process cleanup is not confirmed.');
  for(const session of this.blockingSessions()){
   const text='A local terminal process is still attached. Finish or detach it before updating.';
   blockers.push(details?{terminalId:session.id,title:session.profile.name,directory:session.cwd||session.directory,text}:text);
  }
  return blockers;
 }
 async endUpdateTerminals(ids){
  const blocking=this.blockingSessions();
  if(!Array.isArray(ids)||ids.length!==blocking.length||new Set(ids).size!==ids.length||
   blocking.some(session=>!ids.includes(session.id)))throw Error('The blocking terminals changed. Review the current list.');
  const outcomes=await Promise.allSettled(blocking.map(session=>this.close(session.id)));
  return outcomes.map((result,index)=>({id:blocking[index].id,title:blocking[index].profile.name,ended:result.status==='fulfilled',
   ...(result.status==='rejected'?{error:result.reason?.message||'Terminal close could not be confirmed.'}:{})}));
 }
 async dispose(){
  this.closing=true;
  // Preserve synchronous POSIX close ordering when no startup is pending.
  if(this.pendingCreates.size)await Promise.all([...this.pendingCreates].map(item=>item.finished));
  if(this.unconfirmedStarts.size)throw new Error('Terminal process cleanup is not confirmed.');
  await Promise.all([...this.sessions.keys()].map(id=>this.close(id)));
  await this.historyWriter.close(()=>this.historyRecord);this.agentAccess.receipts.close();this.removeAllListeners();
 }
}
