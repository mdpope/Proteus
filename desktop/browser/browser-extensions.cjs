const {atomicRename}=require('../../src/shared/atomic-rename.cjs');
const fs=require('node:fs'),path=require('node:path');
const {randomUUID,createHash}=require('node:crypto');
const {BrowserWindow,dialog,nativeImage,app,screen,nativeTheme}=require('electron');
const {extensionName}=require('./extension-metadata.cjs');
const {pageWebPreferences}=require('./browser-page-preferences.cjs');
const {ElectronChromeExtensions}=require('electron-chrome-extensions');
const {downloadExtension}=require('electron-chrome-web-store');
const {packageDigest,reusablePackage}=require('./extension-package-library.cjs');
// Native helpers may retry from several profiles/windows. Warn once per extension
// for this app process; renderer reloads and profile recreation must not reset it.
const nativeFailureNotices=new Set();
function storeExtensionId(value){
 const raw=String(value||'').trim();if(/^[a-p]{32}$/.test(raw))return raw;
 let url;try{url=new URL(raw);}catch{throw new Error('Paste a Chrome Web Store extension link.');}
 if(url.protocol!=='https:'||url.hostname!=='chromewebstore.google.com'||url.username||url.password||!url.pathname.startsWith('/detail/'))throw new Error('Choose an extension detail page on chromewebstore.google.com.');
 const id=url.pathname.split('/').filter(Boolean).at(-1);if(!/^[a-p]{32}$/.test(id))throw new Error('This store link does not identify an extension.');return id;
}
class BrowserExtensions {
 constructor(browser,home){this.browser=browser;this.home=path.join(home,'browser-extensions');this.profiles=new Map();this.windows=new Set();this.commands=new Map();}
 async initialize(profileId,session){
  if(this.profiles.has(profileId)){if(this.profiles.get(profileId).session!==session)throw new Error('Restart Proteus to use this profile with the current account.');return this.profiles.get(profileId).ready;}
  const folder=path.join(this.home,createHash('sha256').update(session.storagePath).digest('hex'));const file=path.join(folder,'installed.json');let rows=[];try{rows=JSON.parse(fs.readFileSync(file,'utf8'));if(!Array.isArray(rows)||rows.length>50||rows.some(row=>!row||!/^[a-p]{32}$/.test(row.id)||!/^[a-f0-9-]{36}$/.test(row.directory)||typeof row.enabled!=='boolean'))throw new Error('Invalid extension list');}catch(error){if(error.code!=='ENOENT')throw error;}
  const host={profileId,session,folder,file,rows,adapter:null};this.profiles.set(profileId,host);
  host.adapter=new ElectronChromeExtensions({license:'GPL-3.0',session,
   createTab:async details=>{
    const context=[...(this.browser.windowRegistry?.contexts.values()||[])].find(ctx=>ctx.window.id===details.windowId);
    const create=()=>this.createExtensionTab(host,details);
    return context?this.browser.windowRegistry.run(context.id,create):create();
   },
   selectTab:wc=>{if(host.reflectingSelection)return;const tab=[...this.browser.tabs.values()].find(tab=>tab.view?.webContents===wc);if(tab){const select=()=>this.browser.actions.send({type:'select-tab',info:this.browser.state(tab)});if(tab.windowId&&this.browser.windowRegistry)this.browser.windowRegistry.run(tab.windowId,select);else select();}},
   removeTab:wc=>{const tab=[...this.browser.tabs.values()].find(tab=>tab.view?.webContents===wc);if(tab)void this.browser.close(tab.id);else{const window=[...this.windows].find(window=>!window.isDestroyed()&&window.webContents===wc);if(window&&!window.extensionClosing)window.close();}},
   removeWindow:window=>{if(!window.isDestroyed())window.close();},
   requestPermissions:async(extension,permissions)=>(await dialog.showMessageBox(this.browser.window,{type:'question',title:extension.name,message:'Allow additional extension permissions?',detail:[...(permissions.permissions||[]),...(permissions.origins||[])].join('\n'),buttons:['Deny','Allow'],defaultId:0,cancelId:0})).response===1
  });
  require('./extension-contexts.cjs').installExtensionContexts(host,()=>this.windows);
  require('./extension-window-context.cjs').installExtensionWindowContext(host,{
   windowForSender:wc=>BrowserWindow.fromWebContents(wc),
   ownerForPopup:wc=>[...this.windows].find(window=>!window.isDestroyed()&&window.webContents===wc&&window.extensionActionPopup)?.getParentWindow(),
   createWindow:(details,extension,parent)=>this.openExtensionWindow(host,details,extension,parent),
   openPopup:(extension,parent)=>{const action=host.adapter.api.browserAction.getAction(extension.id),page=action.popup||extension.manifest.action?.default_popup||extension.manifest.browser_action?.default_popup;if(page)this.openPage(host,new URL(page,'chrome-extension://'+extension.id+'/').href,{parentWindow:parent,toggle:false});}
  });
  require('./extension-permissions.cjs').installExtensionPermissions(host,()=>this.save(host),(extension,error)=>{
   if(nativeFailureNotices.has(extension.id))return;nativeFailureNotices.add(extension.id);
   const message=error?.code==='APPLE_PASSWORDS_BROWSER_UNSUPPORTED'
    ? 'Apple Passwords requires a browser approved by Apple. This version of Proteus cannot connect to it.'
    : extension.name+' could not connect to its desktop app. Open and unlock that app, check browser integration, then retry in this profile.';
   this.browser.actions.send({type:'notice',message});
  });
  host.ready=(async()=>{for(const row of rows)if(row.enabled){try{await session.extensions.loadExtension(path.join(folder,row.directory),{allowFileAccess:false});}catch(error){row.error=error.message;}}})();return host.ready;
 }
 // Creation conveys intent once; later selection and restoration do not.
 async createExtensionTab(host,details){
  if(String(details.url||'').startsWith('chrome-extension:')){const popup=this.openPage(host,details.url,{options:true,toggle:false});return [popup.webContents,popup];}
  const {profileId}=host,inactive=details.active===false,selectionRevision=this.browser.selectionRevision;
  const previous=inactive?host.adapter.ctx?.store?.getActiveTabFromWindow(this.ownerWindow()):null;
  const info=await this.browser.create(details.url||'',null,null,{profileId,...(inactive?{background:true}:{})});
  const tab=this.browser.get(info.id);
  if(inactive){
   // The adapter activates newly observed WebContents. Reflect the current
   // native selection, or the unchanged blank-page selection hidden by HTML.
   const selected=this.browser.tabs.get(this.browser.active);
   const contents=selected?.profileId===profileId?selected.view?.webContents:this.browser.selectionRevision===selectionRevision?previous:null;
   if(contents&&!contents.isDestroyed())this.selectTab(profileId,contents);
   else{
    // With Overview selected there is no prior browser view. Undo only the
    // adapter's automatic activation of this new background WebContents.
    const store=host.adapter.ctx?.store,window=this.ownerWindow();
    if(store?.getActiveTabFromWindow(window)===tab.view.webContents){
     store.windowToActiveTab.delete(window);
     const cached=store.tabDetailsCache.get(tab.view.webContents.id);if(cached)cached.active=false;
    }
   }
  }
  this.browser.actions.send({type:inactive?'background-tab':'select-tab',info,created:true});
  return [tab.view.webContents,this.ownerWindow()];
 }
 save(host){fs.mkdirSync(host.folder,{recursive:true});const tmp=host.file+'.tmp';fs.writeFileSync(tmp,JSON.stringify(host.rows),{mode:0o600});atomicRename(tmp,host.file);host.listCache=null;const notice={type:'extensions-changed',profileId:host.profileId};if(this.browser.windowRegistry){for(const {window} of this.browser.windowRegistry.contexts.values())if(!window.isDestroyed())window.webContents.send('proteus:browser-action',notice);}else this.browser.actions.send(notice);}
 host(id){const host=this.profiles.get(id);if(!host)throw new Error('Open a tab in this browser profile first.');if(this.browser.sessionFor(id)!==host.session)throw new Error('The profile account changed.');return host;}
 storageOrigins(profileId,session){
  if(!session.storagePath)return [];
  let rows=this.profiles.get(profileId)?.session===session?this.profiles.get(profileId).rows:null;
  if(!rows){const file=path.join(this.home,createHash('sha256').update(session.storagePath).digest('hex'),'installed.json');try{if(fs.statSync(file).size>1024*1024)throw Error('Extension definitions are too large.');rows=JSON.parse(fs.readFileSync(file,'utf8'));}catch(error){if(error.code!=='ENOENT')throw error;rows=[];}}
  if(!Array.isArray(rows)||rows.length>50||rows.some(row=>!/^[a-p]{32}$/.test(row?.id||'')))throw Error('Invalid extension definitions.');
  return rows.map(row=>'chrome-extension://'+row.id);
 }
 hasEnabled(profileId){return this.profiles.get(profileId)?.rows.some(row=>row.enabled)===true;}
 list(profileId){const host=this.host(profileId);if(host.listCache)return host.listCache;
  return host.listCache=host.rows.map(row=>{let icon='';try{const base=fs.realpathSync(path.join(host.folder,row.directory)),manifest=JSON.parse(fs.readFileSync(path.join(base,'manifest.json'),'utf8')),icons=manifest.action?.default_icon||manifest.browser_action?.default_icon||manifest.icons||{},relative=typeof icons==='string'?icons:Object.entries(icons).sort((a,b)=>Math.abs(Number(a[0])-20)-Math.abs(Number(b[0])-20))[0]?.[1];if(typeof relative==='string'){const file=fs.realpathSync(path.resolve(base,relative));if(file.startsWith(base+path.sep)&&fs.statSync(file).size<250000){const image=nativeImage.createFromPath(file);if(!image.isEmpty())icon=image.resize({width:20,height:20}).toDataURL();}}}catch{}return {id:row.id,name:row.name,version:row.version,enabled:row.enabled,toolbar:row.toolbar===true,store:row.store===true,icon,error:row.error||null};});
 }
 async library(targetProfile,extensionId=null){
  const candidates=[];
  for(const profile of this.browser.options.profiles?.list().items||[]){
   if(profile.id===targetProfile)continue;
   const storage=this.browser.sessionFor(profile.id).storagePath;
   if(!storage)continue;
   const folder=path.join(this.home,createHash('sha256').update(storage).digest('hex'));
   let rows;
   try{rows=JSON.parse(await fs.promises.readFile(path.join(folder,'installed.json'),'utf8'));}
   catch(error){if(error.code==='ENOENT')continue;throw error;}
   if(!Array.isArray(rows)||rows.length>50)continue;
   for(const row of rows){
    if(!/^[a-p]{32}$/.test(row?.id)||!/^[a-f0-9-]{36}$/.test(row.directory||'')||extensionId&&row.id!==extensionId)continue;
    const root=path.join(folder,row.directory);
    let value;
    try{value=await reusablePackage(root,row);}
    catch(error){if(error.code==='ENOENT')continue;throw error;}
    if(value)candidates.push({id:row.id,name:row.name,version:row.version,store:row.store===true,
     sourceProfile:profile.id,sourceName:profile.name,storage,root,...value});
   }
  }
  return candidates;
 }
 async installFromLibrary(host,value){
  const {profileId}=host;
  if(host.rows.length>=50)throw Error('Remove an extension before installing another (50 per profile).');
  if(host.rows.some(row=>row.id===value.extensionId))throw Error('This extension is already installed in this profile.');
  const candidate=(await this.library(profileId,value.extensionId)).find(row=>row.digest===value.digest);
  if(!candidate)throw Error('The selected package changed or is unavailable. Refresh the extension library.');
  const permissions=[...(candidate.manifest.permissions||[]),...(candidate.manifest.host_permissions||[])];
  const response=await dialog.showMessageBox(this.browser.window,{type:'question',message:`Install ${candidate.name} in ${this.browser.profile(profileId).name}?`,
   detail:`Version ${candidate.version} from the local package library. Review this profile’s permissions.\n\n${permissions.join('\n')}`,
   buttons:['Cancel','Install'],defaultId:0,cancelId:0});
  if(response.response!==1)return;
  const checkSource=()=>{
   if(this.browser.sessionFor(candidate.sourceProfile).storagePath!==candidate.storage)throw Error('The source profile changed.');
  };
  this.host(profileId);checkSource();
  const directory=randomUUID(),destination=path.join(host.folder,directory);
  await fs.promises.mkdir(host.folder,{recursive:true});
  let installed;
  try{
   await fs.promises.cp(candidate.root,destination,{recursive:true,errorOnExist:true,force:false});
   if(await packageDigest(destination)!==candidate.digest)throw Error('The extension package changed during installation.');
   this.host(profileId);checkSource();host.installing=true;
   installed=await host.session.extensions.loadExtension(destination,{allowFileAccess:false});
   if(installed.id!==candidate.id||installed.version!==candidate.version)throw Error('The package identity changed.');
   host.rows.push({id:installed.id,name:installed.name,version:installed.version,directory,enabled:true,store:candidate.store});
   this.save(host);
  }catch(error){
   if(installed)host.session.extensions.removeExtension(installed.id);
   host.rows=host.rows.filter(row=>row.directory!==directory);
   await fs.promises.rm(destination,{recursive:true,force:true});
   throw error;
  }finally{host.installing=false;}
 }

 // The adapter calls selectTab for both host bookkeeping and extension requests.
 // Reflecting host state must not enqueue a second, potentially stale UI selection.
 reflectSelection(profileId,update){const host=this.profiles.get(profileId);if(!host)return;host.reflectingSelection=(host.reflectingSelection||0)+1;try{return update(host.adapter);}finally{host.reflectingSelection--;}}
 ownerWindow(){return this.browser.windowRegistry?.current()?.window||this.browser.window;}
 addTab(profileId,wc){this.reflectSelection(profileId,adapter=>adapter.addTab(wc,this.ownerWindow()));}
 selectTab(profileId,wc){this.reflectSelection(profileId,adapter=>adapter.selectTab(wc));}
 closePages(host,id){for(const window of this.windows)if(!window.isDestroyed()&&window.webContents.session===host.session&&(window.extensionOwnerID===id||new URL(window.extensionURL).hostname===id))window.destroy();}
 openPage(host,url,{x,y,options=false,parentWindow=this.ownerWindow(),toggle=true}={}){
  const target=new URL(url),extension=host.session.extensions.getExtension(target.hostname);
  if(target.protocol!=='chrome-extension:'||!extension)throw new Error('Choose an installed extension page.');
  const applePopup=!options&&target.hostname==='pejdijmoenmkgeppbflobdenhhabjlaj'&&target.pathname==='/page_popup.html';
  if(applePopup)target.searchParams.set('popupWindow','1');
  const existing=[...this.windows].find(window=>!window.isDestroyed()&&window.extensionURL===target.href&&window.webContents.session===host.session&&window.getParentWindow()===parentWindow);
  if(existing){if(toggle)existing.close();else{existing.show();existing.focus();}return existing;}
  const parent=parentWindow.getBounds(),area=screen.getDisplayMatching(parent).workArea;
  const width=Math.min(options?760:applePopup?400:420,area.width),height=Math.min(options?650:applePopup?220:260,area.height);
  const popup=new BrowserWindow({parent:parentWindow,title:extension.name+' · '+(options?'Options':'Extension'),
   width,height,x:Math.round(Math.max(area.x,Math.min(area.x+area.width-width,parent.x+(Number.isFinite(x)?x:parent.width-width)))),
   y:Math.round(Math.max(area.y,Math.min(area.y+area.height-height,parent.y+(Number.isFinite(y)?y:90)))),
   show:false,backgroundColor:applePopup?'#243128':nativeTheme.shouldUseDarkColors?'#292a2d':'#ffffff',frame:true,closable:true,minimizable:false,maximizable:false,fullscreenable:false,resizable:options,
   webPreferences:pageWebPreferences({session:host.session,enablePreferredSizeMode:!options})});
  popup.extensionURL=target.href;popup.extensionOwnerID=extension.id;popup.extensionActionPopup=!options;this.windows.add(popup);
  let focused=false;popup.on('close',()=>{focused=popup.isFocused();});
  popup.on('closed',()=>{this.windows.delete(popup);if(focused&&!this.closing&&!parentWindow.isDestroyed())parentWindow.focus();});
  popup.webContents.setWindowOpenHandler(()=>({action:'deny'}));
  if(!options)popup.webContents.on('preferred-size-changed',(_event,size)=>{
   if(popup.isDestroyed()||!Number.isFinite(size.width)||!Number.isFinite(size.height))return;
   const width=Math.max(280,Math.min(Math.ceil(size.width),760,area.width)),height=Math.max(120,Math.min(Math.ceil(size.height),650,area.height-40));
   popup.setContentSize(width,height);
   const bounds=popup.getBounds();popup.setPosition(Math.round(Math.max(area.x,Math.min(bounds.x,area.x+area.width-bounds.width))),Math.round(Math.max(area.y,Math.min(bounds.y,area.y+area.height-bounds.height))));
  });
  popup.webContents.on('dom-ready',async()=>{
   if(popup.isDestroyed())return;
   if(applePopup)await popup.webContents.insertCSS(`:root,body.dark{--background-color:#243128!important;--text-color:#e8eee8!important;--separator-color:#3d4b40!important;--table-cell-hover-color:#3b4c3e!important;--pin-input-background-color:#1c2921!important;--pin-input-border-color:#748476!important;--need-to-pair-message-color:#d3dfd2!important;--from-icloud-passwords-background-color:#2e3c31!important;--from-icloud-passwords-text-color:#e8eee8!important;--dismiss-button-color:#d3dfd2!important}html{background:#243128!important;color-scheme:dark!important}body.popup{width:376px!important;box-sizing:border-box!important;margin:0!important;padding:18px 16px!important;min-height:120px!important}body.popup.popupWindow{padding-top:18px!important}body.popup div,body.popup #iCloudIconId{animation:none!important}button:empty,.titleline:empty,.messageline:empty{display:none!important}#divPIN:has(#divPINTitle:empty){display:none!important}`,{cssOrigin:'user'}).catch(()=>{});
   if(!popup.isDestroyed())popup.show();
  });
  popup.webContents.on('before-input-event',(event,input)=>{if(input.key==='Escape'){event.preventDefault();popup.close();}});
  popup.webContents.on('will-navigate',(event,next)=>{try{const url=new URL(next);if(url.protocol!==target.protocol||url.hostname!==target.hostname)event.preventDefault();}catch{event.preventDefault();}});
  const load=()=>popup.loadURL(target.href).catch(async()=>{if(popup.isDestroyed())return;popup.show();const {response}=await dialog.showMessageBox(popup,{type:'error',message:'This extension could not open.',detail:'You can retry or close this window. Your extension and website data are preserved.',buttons:['Close','Retry'],defaultId:0,cancelId:0});if(!popup.isDestroyed()){if(response===1)void load();else popup.close();}});
  void load();return popup;
 }
 openExtensionWindow(host,details,extension,parentWindow=this.ownerWindow()){
  this.host(host.profileId);
  const urls=Array.isArray(details.url)?details.url:[details.url||'about:blank'];
  if(urls.length!==1)throw Error('Extension windows currently support one initial tab.');
  const target=new URL(urls[0]);
  const allowed=url=>!url.username&&!url.password&&(['http:','https:'].includes(url.protocol)||url.protocol==='chrome-extension:'&&url.hostname===extension.id||url.href==='about:blank');
  if(!allowed(target)||!host.session.extensions.getExtension(extension.id))throw Error('This extension window destination is unavailable.');
  parentWindow||=this.ownerWindow();
  const area=screen.getDisplayMatching(parentWindow.getBounds()).workArea;
  const dimension=(value,fallback,min,max)=>Number.isFinite(value)?Math.max(min,Math.min(Math.round(value),max)):Math.min(fallback,max);
  const width=dimension(details.width,520,280,area.width),height=dimension(details.height,680,180,area.height);
  const window=new BrowserWindow({parent:parentWindow,title:extension.name+' · Window',width,height,
   x:Math.round(Math.max(area.x,Math.min(Number.isFinite(details.left)?details.left:parentWindow.getBounds().x+40,area.x+area.width-width))),
   y:Math.round(Math.max(area.y,Math.min(Number.isFinite(details.top)?details.top:parentWindow.getBounds().y+60,area.y+area.height-height))),
   show:false,webPreferences:pageWebPreferences({session:host.session})});
  window.extensionURL=target.href;window.extensionOwnerID=extension.id;window.extensionWindowType=details.type==='popup'?'popup':'normal';
  this.windows.add(window);host.adapter.addTab(window.webContents,window);
  let focused=false;
  window.on('close',()=>{focused=window.isFocused();window.extensionClosing=true;if(!window.webContents.isDestroyed())host.adapter.removeTab(window.webContents);});
  window.on('closed',()=>{
   this.windows.delete(window);
   if(!focused||this.closing||parentWindow.isDestroyed())return;
   parentWindow.focus();host.adapter.api.windows.onFocusChanged(parentWindow.id);
   const tab=host.adapter.ctx.store.getActiveTabFromWindow(parentWindow);if(tab&&!tab.isDestroyed())host.adapter.selectTab(tab);
   const popup=[...this.windows].find(value=>!value.isDestroyed()&&value.extensionActionPopup&&value.extensionOwnerID===extension.id&&value.getParentWindow()===parentWindow&&value.webContents.session===host.session);
   popup?.focus();
  });
  window.webContents.on('will-navigate',(event,next)=>{try{if(!allowed(new URL(next)))event.preventDefault();}catch{event.preventDefault();}});
  window.webContents.setWindowOpenHandler(({url})=>{try{if(allowed(new URL(url)))this.openExtensionWindow(host,{url,type:'popup'},extension,parentWindow);}catch{}return {action:'deny'};});
  window.once('ready-to-show',()=>{if(!window.isDestroyed()){if(details.focused===false)window.showInactive();else window.show();}});
  void window.loadURL(target.href).catch(()=>{if(!window.isDestroyed())window.show();});
  return window;
 }
 async installStore(profileId,host,value){
  const id=storeExtensionId(value.extensionId||value.url),row=host.rows.find(item=>item.id===id);
  if(row&&!row.store)throw new Error('This extension was installed from a folder. Update it from its original folder to retain its identity.');
  if(!row&&host.rows.length>=50)throw new Error('Remove an extension before installing another (50 per profile).');
  fs.mkdirSync(host.folder,{recursive:true});const stage=fs.mkdtempSync(path.join(host.folder,'store-download-'));
  this.browser.actions.send({type:'notice',message:row?'Checking the Chrome Web Store for an update…':'Downloading extension from the Chrome Web Store…'});
  try{
   const downloaded=await downloadExtension(id,stage),manifest=JSON.parse(fs.readFileSync(path.join(downloaded,'manifest.json'),'utf8')),name=extensionName(downloaded,manifest,app.getLocale());
   if(manifest.manifest_version!==3)throw new Error('This extension requires an unsupported manifest version. Choose a Manifest V3 extension.');
   if(row?.version===manifest.version){this.browser.actions.send({type:'notice',message:row.name+' is up to date.'});return;}
   const permissions=[...(manifest.permissions||[]),...(manifest.host_permissions||[])];
   const confirm=await dialog.showMessageBox(this.browser.window,{type:'question',message:(row?'Update ':'Install ')+name+'?',detail:'Version '+manifest.version+' from Chrome Web Store. Review its permissions below. '+'Agents can use website tabs in this profile. Extensions may place data into those pages.'+'\n\n'+permissions.join('\n')+'\n\nNative messaging requires the extension’s desktop application and your local approval. Some Chrome APIs and passkeys may not be supported.',buttons:['Cancel',row?'Update':'Install'],defaultId:0,cancelId:0});
   if(confirm.response!==1)return;this.host(profileId);
   const directory=row?.directory||randomUUID(),destination=path.join(host.folder,directory),backup=destination+'.rollback-'+randomUUID(),before=row?{...row}:null;
   let installed,backedUp=false;host.installing=true;
   try{
    
    if(row){this.closePages(host,id);host.session.extensions.removeExtension(id);fs.renameSync(destination,backup);backedUp=true;}
    fs.renameSync(downloaded,destination);
    installed=await host.session.extensions.loadExtension(destination,{allowFileAccess:false});
    if(installed.id!==id)throw new Error('Downloaded extension identity does not match the store link.');
    const next={id,name:installed.name,version:installed.version,directory,enabled:row?.enabled??true,store:true,error:null};
    if(row)Object.assign(row,next);else host.rows.push(next);
    if(!next.enabled)host.session.extensions.removeExtension(id);
    this.save(host);if(backedUp)fs.rmSync(backup,{recursive:true,force:true});
    this.browser.actions.send({type:'notice',message:next.name+(row?' updated.':' installed. Open its popup from the extension controls.')});
   }catch(error){
    if(installed)host.session.extensions.removeExtension(installed.id);
    if(backedUp){fs.rmSync(destination,{recursive:true,force:true});fs.renameSync(backup,destination);Object.assign(row,before);if(row.enabled)await host.session.extensions.loadExtension(destination,{allowFileAccess:false}).catch(()=>{});}
    else if(!row){host.rows=host.rows.filter(item=>item.directory!==directory);fs.rmSync(destination,{recursive:true,force:true});}
    throw new Error('Extension '+(row?'update':'installation')+' failed: '+error.message);
   }finally{host.installing=false;this.browser.changed();}
  }finally{fs.rmSync(stage,{recursive:true,force:true});}
 }
 command(value){const key=value.profileId||'default',previous=this.commands.get(key)||Promise.resolve();const task=previous.catch(()=>{}).then(()=>this.perform(value));this.commands.set(key,task);void task.finally(()=>{if(this.commands.get(key)===task)this.commands.delete(key);}).catch(()=>{});return task;}
 async perform(value){const profileId=value.profileId||'default';const session=this.browser.sessionFor(profileId);
  if(!session.storagePath){
   if(value.action==='extensions-list')return [];
   throw Error('Electron cannot load extensions in an in-memory Incognito session.');
  }
  await this.initialize(profileId,session);const host=this.host(profileId);
  if(value.action==='extensions-list')return this.list(profileId);
  if(value.action==='extensions-library'){
   const installed=new Set(host.rows.map(row=>row.id));
   const unique=new Map((await this.library(profileId)).map(row=>[row.id+':'+row.digest,row]));
   return [...unique.values()].map(({id,name,version,sourceName,digest})=>({id,name,version,sourceName,digest,installed:installed.has(id)}));
  }
  if(value.action==='extensions-library-install'){
   await this.installFromLibrary(host,value);this.browser.changed();return this.list(profileId);
  }
  if(value.action==='extensions-order'){
   const ids=value.ids;if(!Array.isArray(ids)||ids.length!==host.rows.length||new Set(ids).size!==ids.length||ids.some(id=>!host.rows.some(row=>row.id===id)))throw Error('Refresh the extension list before reordering.');
   const before=host.rows;host.rows=ids.map(id=>before.find(row=>row.id===id));try{this.save(host);}catch(error){host.rows=before;throw error;}return this.list(profileId);
  }
  if(value.action==='extensions-toolbar'){
   const row=host.rows.find(row=>row.id===value.extensionId);if(!row||typeof value.pinned!=='boolean')throw Error('Choose an installed extension and toolbar visibility.');
   const before=row.toolbar;row.toolbar=value.pinned;try{this.save(host);}catch(error){row.toolbar=before;throw error;}return this.list(profileId);
  }
  if(value.action==='extensions-store-browse'){const info=await this.browser.create('https://chromewebstore.google.com/',null,null,{profileId,group:value.group,parentId:value.parentId});this.browser.actions.send({type:'select-tab',info});return this.list(profileId);}
  if(['extensions-store-install','extensions-store-update'].includes(value.action)){await this.installStore(profileId,host,value);return this.list(profileId);}
  if(value.action==='extensions-install'){
   const selected=await dialog.showOpenDialog(this.browser.window,{title:'Install unpacked browser extension',properties:['openDirectory']});if(selected.canceled)return this.list(profileId);const source=selected.filePaths[0],manifestFile=path.join(source,'manifest.json');if(fs.lstatSync(manifestFile).isSymbolicLink()||fs.statSync(manifestFile).size>1024*1024)throw new Error('Extension manifest is invalid.');const manifest=JSON.parse(fs.readFileSync(manifestFile,'utf8'));if(![2,3].includes(manifest.manifest_version)||typeof manifest.name!=='string')throw new Error('Choose a Chrome extension folder.');
   let size=0,count=0;const scan=(folder,depth=0)=>{if(depth>30)throw new Error('Extension folder is too deep.');for(const name of fs.readdirSync(folder)){const file=path.join(folder,name),stat=fs.lstatSync(file);if(stat.isSymbolicLink())throw new Error('Extension folders cannot contain symbolic links.');if(stat.isDirectory())scan(file,depth+1);else{size+=stat.size;count++;if(size>150*1024*1024||count>15000)throw new Error('Extension folder is too large.');}}};scan(source);
   const confirm=await dialog.showMessageBox(this.browser.window,{type:'question',message:'Install '+extensionName(source,manifest,app.getLocale())+'?',detail:'This extension can access the sites listed in its manifest. Agents can use website tabs in every browser profile.\n\n'+[...(manifest.permissions||[]),...(manifest.host_permissions||[])].join('\n'),buttons:['Cancel','Install'],defaultId:0,cancelId:0});if(confirm.response!==1)return this.list(profileId);
   this.host(profileId);const directory=randomUUID(),destination=path.join(host.folder,directory);fs.mkdirSync(host.folder,{recursive:true});fs.cpSync(source,destination,{recursive:true});let installed;host.installing=true;try{installed=await host.session.extensions.loadExtension(destination,{allowFileAccess:false});if(host.rows.some(row=>row.id===installed.id))throw new Error('This extension is already installed. Use Update from folder.');host.rows.push({id:installed.id,name:installed.name,version:installed.version,directory,enabled:true});this.save(host);}catch(error){if(installed){host.session.extensions.removeExtension(installed.id);host.rows=host.rows.filter(row=>row.directory!==directory);}fs.rmSync(destination,{recursive:true,force:true});throw error;}finally{host.installing=false;}
  }else{
   const row=host.rows.find(row=>row.id===value.extensionId);if(!row)throw new Error('Extension is unavailable.');
   if(value.action==='extensions-open'||value.action==='extensions-options'){const extension=host.session.extensions.getExtension(row.id);if(!extension)throw new Error('Enable this extension first.');const manifest=extension.manifest;const page=value.action==='extensions-options'?(manifest.options_ui?.page||manifest.options_page):(manifest.action?.default_popup||manifest.browser_action?.default_popup);if(!page)throw new Error('This extension has no '+(value.action==='extensions-options'?'options page':'popup')+'.');this.openPage(host,new URL(page,'chrome-extension://'+row.id+'/').href,{x:value.x,y:value.y,options:value.action==='extensions-options'});}
   else if(value.action==='extensions-enable'){if(typeof value.enabled!=='boolean')throw new Error('Choose extension state.');const previous=row.enabled;host.installing=value.enabled;try{if(value.enabled){await host.session.extensions.loadExtension(path.join(host.folder,row.directory),{allowFileAccess:false});}else{this.closePages(host,row.id);host.session.extensions.removeExtension(row.id);}row.enabled=value.enabled;this.save(host);}catch(error){row.enabled=previous;if(previous)await host.session.extensions.loadExtension(path.join(host.folder,row.directory),{allowFileAccess:false}).catch(()=>{});else host.session.extensions.removeExtension(row.id);throw error;}finally{host.installing=false;}}
   else if(value.action==='extensions-remove'){const before=host.rows;host.rows=host.rows.filter(item=>item!==row);try{this.save(host);}catch(error){host.rows=before;throw error;}this.closePages(host,row.id);host.session.extensions.removeExtension(row.id);}
   else if(value.action==='extensions-update'){
    const selected=await dialog.showOpenDialog(this.browser.window,{title:'Update '+row.name+' from an unpacked extension folder',properties:['openDirectory']});if(selected.canceled)return this.list(profileId);
    const source=selected.filePaths[0],manifestFile=path.join(source,'manifest.json');if(fs.lstatSync(manifestFile).isSymbolicLink()||fs.statSync(manifestFile).size>1024*1024)throw new Error('Invalid extension manifest.');const manifest=JSON.parse(fs.readFileSync(manifestFile,'utf8'));if(![2,3].includes(manifest.manifest_version)||typeof manifest.name!=='string')throw new Error('Choose a Chrome extension folder.');
    let size=0,count=0;const scan=(folder,depth=0)=>{if(depth>30)throw new Error('Extension folder is too deep.');for(const name of fs.readdirSync(folder)){const file=path.join(folder,name),stat=fs.lstatSync(file);if(stat.isSymbolicLink()||!stat.isDirectory()&&!stat.isFile())throw new Error('Extension contains unsupported files.');if(stat.isDirectory())scan(file,depth+1);else{size+=stat.size;if(size>150*1024*1024||++count>15000)throw new Error('Extension is too large.');}}};scan(source);
    const confirm=await dialog.showMessageBox(this.browser.window,{type:'question',message:'Update '+row.name+' to '+manifest.version+'?',detail:'Review this version’s permissions. Website and vault data stay in the same profile.\n\n'+[...(manifest.permissions||[]),...(manifest.host_permissions||[])].join('\n'),buttons:['Cancel','Update'],defaultId:0,cancelId:0});if(confirm.response!==1)return this.list(profileId);this.host(profileId);
    const destination=path.join(host.folder,row.directory),staged=path.join(host.folder,randomUUID()),backup=destination+'.rollback-'+randomUUID(),before={...row};fs.cpSync(source,staged,{recursive:true});host.installing=true;
    try{this.closePages(host,row.id);host.session.extensions.removeExtension(row.id);fs.renameSync(destination,backup);fs.renameSync(staged,destination);const updated=await host.session.extensions.loadExtension(destination,{allowFileAccess:false});if(updated.id!==row.id){host.session.extensions.removeExtension(updated.id);throw new Error('The update has a different extension identity.');}Object.assign(row,{name:updated.name,version:updated.version,error:null});if(!row.enabled)host.session.extensions.removeExtension(row.id);this.save(host);fs.rmSync(backup,{recursive:true,force:true});}
    catch(error){host.session.extensions.removeExtension(row.id);if(fs.existsSync(backup)){fs.rmSync(destination,{recursive:true,force:true});fs.renameSync(backup,destination);}Object.assign(row,before);if(row.enabled)await host.session.extensions.loadExtension(destination,{allowFileAccess:false}).catch(()=>{});throw error;}
    finally{host.installing=false;fs.rmSync(staged,{recursive:true,force:true});}
   }
   else if(value.action==='extensions-reload'){if(!row.enabled)throw new Error('Enable this extension first.');this.closePages(host,row.id);host.session.extensions.removeExtension(row.id);await host.session.extensions.loadExtension(path.join(host.folder,row.directory),{allowFileAccess:false});}
   else throw new Error('Unsupported extension action.');
  }
  for(const tab of this.browser.tabs.values())if(tab.profileId===profileId)tab.captureRevision=(tab.captureRevision||0)+1;
  this.browser.changed();return this.list(profileId);
 }
 close(){this.closing=true;for(const window of this.windows)window.close();this.windows.clear();}
}
module.exports={BrowserExtensions,storeExtensionId};
