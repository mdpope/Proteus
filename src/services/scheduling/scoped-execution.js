import path from 'node:path';
import {assertExecutionCapabilities} from './execution-capabilities.js';
import {createHash} from 'node:crypto';
import {canonicalPath} from '../settings/permissions.js';
const within=(file,root)=>{const rel=path.relative(root,file);return rel===''||(!rel.startsWith('..'+path.sep)&&rel!=='..'&&!path.isAbsolute(rel));};

// Equivalent folder lists have one stable representation. A duplicate read-only
// grant is a restriction, not permission to promote that path to writable.
export function canonicalScopedFolders(folders,cwd){
 const unique=new Map();
 for(const folder of folders){
  const resolved=canonicalPath(folder.path,cwd);if(resolved!==folder.path)throw Error('Scoped folder identity changed; review and save current grants.');
  const prior=unique.get(resolved);unique.set(resolved,prior==='read'||folder.access==='read'?'read':'read-write');
 }
 return [...unique].sort(([a],[b])=>a<b?-1:a>b?1:0).map(([path,access])=>({path,access}));
}

export function validateScopedExecution(schedule){
 const p=schedule.executionPermissions;
 if(p?.sandboxedCommands===undefined)return;
 if(typeof p.sandboxedCommands!=='boolean')throw Error('sandboxedCommands must be a boolean.');
 if(!p.sandboxedCommands)return;
 assertExecutionCapabilities(schedule);
 if(p.mode!=='custom'||!p.folders?.length)throw Error('Scoped commands require custom mode and explicit folder grants.');
 for(const folder of p.folders)if(!path.isAbsolute(folder.path||'')||path.parse(folder.path).root===folder.path||!['read','read-write'].includes(folder.access))throw Error('Scoped commands require narrow absolute folder grants.');
 if(!p.folders.some(folder=>within(schedule.workspace.cwd,folder.path)))throw Error('Scoped command folders must include the working directory.');
}

// This is native sandbox autonomy, never an owner rule approving an interpreter.
// Network stays disabled; research uses separately authorized connector tools.
export function scopedExecutionSandbox(schedule){
 if(!schedule.executionPermissions?.sandboxedCommands)return null;
 validateScopedExecution(schedule);
 const cwd=canonicalPath(schedule.workspace.cwd,schedule.workspace.cwd),folders=canonicalScopedFolders(schedule.executionPermissions.folders,cwd);
 const filesystem={':root':'deny',':minimal':'read',':tmpdir':'deny',':slash_tmp':'deny',':workspace_roots':{'.':'read','.git':'read','.agents':'read','.codex':'read','.aws':'read'}};
 // Node on macOS loads the OS OpenSSL configuration before running a command.
 // This public runtime directory contains no user credential state.
 if(process.platform==='darwin')filesystem['/System/Library/OpenSSL']='read';
 for(const folder of folders)filesystem[folder.path]=folder.access==='read-write'?'write':'read';
 const roots=[...new Set([cwd,...folders.map(folder=>folder.path)])].sort();
 const name='proteus-scoped-'+createHash('sha256').update(JSON.stringify({filesystem,roots})).digest('hex').slice(0,16);
 return {cwd,sandbox:'workspace-write',runtimeWorkspaceRoots:roots,managedProfile:name,scopedCommands:true,approvalPolicy:'on-request',policy:{networkAccess:false},config:{default_permissions:name,permissions:{[name]:{filesystem,network:{enabled:false}}}}};
}
