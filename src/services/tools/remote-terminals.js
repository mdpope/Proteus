// The encrypted peer transport supplies the device grant. This adapter exposes
// only live PTYs and configured launch options from the desktop that owns them.
const FRAME = 16 * 1024;

export function remoteTerminals(store, action, args, authorize){
 authorize();
 if(action==='options'){
  const sessions=[...store.sessions.values()].filter(session=>session.status==='running'&&!session.private).map(session=>{
   const {id,name,cwd,createdAt}=store.info(session);return {id,name,cwd,createdAt};
  });
  const profiles=store.profiles().profiles.map(({id,name})=>({id,name}));
  const roots=store.workspaceFiles.roots().roots.filter(root=>root.available)
   .map(({id,path,workspaceName,workspaceId})=>({id,path,workspaceName,workspaceId}));
  return {sessions,profiles:{profiles},roots};
 }
 if(action==='create'){
  const {profileId,rootId,directory}=args;
  if(typeof profileId!=='string'||typeof directory!=='string'||directory.length>1024||typeof rootId!=='string')throw Error('Choose a terminal profile and starting folder.');
  return store.create({profileId,rootId,directory,authorize}).then(async created=>{
   try{authorize();}catch(error){await store.close(created.id);throw error;}
   return sessionView(created);
  });
 }
 const record=store.findShareable(args.id);
 if(action==='read'){
  if(args.archive===true){if(record.status!=='running')throw Error('This shared terminal is no longer running.');return store.outputHistory(record.id,args.before);}
  const {gap,...frame}=record.output.frame(args.cursor,FRAME);
  return {session:sessionView(store.info(record)),...frame};
 }
 if(action==='input')return store.write(args.id,args.data);
 throw Error('Unsupported terminal command.');
}

function sessionView({id,name,cwd,status,cols,rows,appearance,persistence,exitCode,agentShared}){
 return {id,name,cwd,status,cols,rows,appearance,persistence,exitCode,agentShared};
}
