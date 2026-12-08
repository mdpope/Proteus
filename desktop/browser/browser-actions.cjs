const { app, Menu, shell, clipboard, dialog, nativeImage, WebContentsView, ipcMain } = require('electron');
const path = require('node:path');
const {editContextItems}=require('../services/edit-context-menu.cjs');
const { safeHistoryURL } = require('./browser-history.cjs');
const {BrowserDownloads}=require('./browser-downloads.cjs');
const {pageWebPreferences}=require('./browser-page-preferences.cjs');

class BrowserActions {
  constructor(browser) {
    this.browser = browser; this.downloads = new Map();this.downloadManager=browser.options?.home?new BrowserDownloads(browser):null;
    this.downloadHandler = (event, item, contents) => {
      const grant = this.downloads.get(contents?.id);
      const chain = item.getURLChain();
      if(this.downloadManager){
        if(!this.downloadManager.adopt(event,item,contents,grant))return;
        if(grant){grant.claimed=true;clearTimeout(grant.timer);item.once('done',()=>this.disposeDownload(contents.id));}
        return;
      }
      if (!grant || grant.claimed || chain[0] !== grant.url || chain.some(url => !this.link(url))) { event.preventDefault(); return; }
      grant.claimed = true; clearTimeout(grant.timer); item.setSavePath(grant.file);
      item.once('done', (_event, state) => { this.disposeDownload(contents.id); if (state !== 'completed') this.send({type:'error',message:'The linked file could not be downloaded.'}); });
    };
    browser.partition.on('will-download', this.downloadHandler);
    this.keyboardEditHandler=event=>{
      const tab=[...browser.tabs.values()].find(item=>item.view?.webContents===event.sender),contents=event.sender;
      if(!tab||event.senderFrame!==contents.mainFrame)return;
      browser.withTabWindow(tab,()=>{const parent=browser.window,valid=()=>!browser.shuttingDown&&browser.tabs.get(tab.id)===tab&&tab.view?.webContents===contents&&browser.active===tab.id;
        if(!valid())return;void require('./browser-page-menu.cjs').openKeyboardEditContextMenu({parent,contents,palette:browser.options.errorPalette?.(),offset:tab.view.getBounds(),valid}).catch(()=>{});
      });
    };
    ipcMain.on('proteus:browser-keyboard-edit',this.keyboardEditHandler);
  }
  link(value) {
    try { const url = new URL(value); return ['http:','https:'].includes(url.protocol) && !url.username && !url.password && url.origin !== this.browser.appOrigin ? url.href : null; } catch { return null; }
  }
  async openPublicSite(tab) {
    const address=!tab.incognito&&this.browser.profileAvailable(tab)&&this.link(this.browser.state(tab).url);
    if(!address)throw Error('Open a website in an ordinary browser tab first.');
    return require('../link-routing/preferred-browser.cjs').openPublicSite(address,{
      handlerName:url=>app.getApplicationNameForProtocol(url),system:url=>shell.openExternal(url),
    });
  }
  send(value) { if(this.browser.sendAction)return this.browser.sendAction(value);if (!this.browser.shuttingDown && !this.browser.window.isDestroyed()) this.browser.window.webContents.send('proteus:browser-action',value); }
  icon(name) {
    if (process.platform !== 'darwin') return {};
    try { const image = nativeImage.createFromNamedImage(name).resize({width:16,height:16}); if (!image.isEmpty()) { image.setTemplateImage(true); return {icon:image}; } } catch {}
    return {};
  }
  profileItems() {
    const items=this.browser.options.profiles?.list().items||[];
    const list=items.length?items:[{id:'default',name:'Default'}];
    return [...list.filter(profile=>profile.id==='default'),...list.filter(profile=>profile.id!=='default')];
  }
  contextMenu(tab, params) {
    const parent=this.browser.window, contents=tab.view?.webContents;
    const open=(hit,element)=>{
      const valid=()=>!parent.isDestroyed()&&this.browser.tabs.get(tab.id)===tab&&tab.view?.webContents===contents;
      if(!valid()||!contents||contents.isDestroyed())return;
      const bounds=tab.view.getBounds(),zoom=contents.getZoomFactor();
      return require('./browser-page-menu.cjs').openContentsContextMenu({parent,contents,frame:params.frame,
       template:this.menu(tab,params,hit,true,element),flags:params.editFlags,valid,
       x:bounds.x+params.x*zoom,y:bounds.y+params.y*zoom,palette:this.browser.options.errorPalette?.()});
    };
    if(!contents||!params.frame||params.formControlType==='input-password')return open(null);
    const {captureMenuText,lookup}=require('./lookup.cjs');
    void Promise.all([captureMenuText(contents,params.x,params.y,params.frame),lookup,this.browser.elementFilter?.capture(tab,params.frame,params.x,params.y)]).then(([hit,definitions,element])=>{
      open(hit&&{...hit,definitions},element);
    }).catch(error=>this.send({type:'error',id:tab.id,message:error.message}));
  }
  menu(tab, params, hit = null, asTemplate=false, element=null) {
    const url = this.link(params.linkURL);
    // Capture ownership when the menu opens, before another surface can become active.
    const source={incognito:tab.incognito===true,profileId:tab.profileId,group:tab.group,parentId:tab.parentId||null,destination:tab.destination,workspaceName:tab.workspaceName,associationChatId:tab.associationChatId};
    // Native Menu callbacks run after the originating IPC/webContents scope ends.
    // Re-enter that tab's window before any async creation or selection occurs.
    const run = action => () => { if (this.browser.shuttingDown || !this.browser.tabs.has(tab.id)) return; Promise.resolve().then(()=>this.browser.withTabWindow?this.browser.withTabWindow(tab,action):action()).catch(error => this.send({type:'error',id:tab.id,message:error.message})); };
    const contents = tab.view?.webContents;
    const groups = [], parent=this.browser.window;
    const valid=()=>!this.browser.shuttingDown&&!parent.isDestroyed()&&!tab.closePromise&&this.browser.tabs.get(tab.id)===tab&&tab.view?.webContents===contents&&!contents.isDestroyed();
    const lookupItems=[];
    if (hit && valid()) {
        const {openLookup}=require('./lookup.cjs');
        const {googleLookupURL,lookupLabel}=hit.definitions;
        lookupItems.push({label:lookupLabel(hit.text).replaceAll('&','&&'),click:run(()=>openLookup({
          parent,appOrigin:this.browser.appOrigin,contents,hit,valid,sourceBounds:tab.view.getBounds(),palette:this.browser.options.errorPalette?.(),
          search:()=>this.browser.withTabWindow(tab,()=>this.browser.createLinkedTab(tab,googleLookupURL(hit.text),source,'select-tab'))
            .catch(error=>this.send({type:'error',message:error.message}))
        }))});
    }
    const imageItems = this.imageItems(tab, params, source, run);
    if (url) {
      const profiles = source.incognito ? [] : this.profileItems().map(profile => ({
        label:'Open Link in New '+String(profile.name||'Default').replace(/[\r\n]/g,' ').replace(/&/g,'&&')+' Browser Tab',
        ...this.icon('NSAddTemplate'), click:run(() => this.browser.createLinkedTab(tab,url,{...source,profileId:profile.id},'select-tab'))
      }));
      const opens = [
        ...profiles.slice(0,1),
        {label:'Open Link in Background Tab', ...this.icon('NSAddTemplate'), click:run(() => this.browser.createLinkedTab(tab,url,{...source,hidden:false,unloaded:false,background:true},'background-tab'))},
        {label:'Open Link in Incognito Tab', ...this.icon('NSUserAccountsTemplate'), click:run(() => this.browser.createLinkedTab(tab,url,{...source,incognito:true},'select-tab'))},
        ...profiles.slice(1),
        {label:'Open Link in Unloaded Tab', ...this.icon('NSAddTemplate'), click:run(() => this.browser.createLinkedTab(tab,url,{...source,hidden:true,unloaded:true,title:String(params.linkText||'').trim().slice(0,200)},'unloaded-tab'))}
      ];
      if (!source.incognito) {
        if(this.browser.options.openLinkInProject) opens.push({label:'Open in project…', ...this.icon('NSFolder'), click:run(() => this.browser.options.openLinkInProject(url,source.profileId))});
        let browserName = 'Default Browser';
        try { browserName = app.getApplicationNameForProtocol('https://') || browserName; } catch {}
        opens.push({label:'Open Link in '+browserName.replace(/[\r\n]/g,' ').replace(/&/g,'&&'), ...this.icon('NSFollowLinkFreestandingTemplate'), click:run(() => shell.openExternal(url))});
      }
      groups.push(opens,lookupItems);
      const linkItems = [{label: 'Copy Link', ...this.icon('NSLinkTemplate'), click: run(() => clipboard.writeText(url))}];
      if (!source.incognito) linkItems.push({label: 'Download Linked File As…', ...this.icon('NSTouchBarDownloadTemplate'), click: run(() => this.download(url, source.profileId))});
      groups.push(linkItems, imageItems);
      if (!source.incognito) groups.push([{label: 'Start New Chat with Link', ...this.icon('NSTouchBarComposeTemplate'), click: run(() => this.send({type:'chat-link',url}))}]);
    } else {
      groups.push(lookupItems,imageItems);
      if (contents) groups.push([
        {label:'Back', enabled:contents.navigationHistory.canGoBack(), click:run(() => this.browser.command({action:'back',id:tab.id}))},
        {label:'Forward', enabled:contents.navigationHistory.canGoForward(), click:run(() => this.browser.command({action:'forward',id:tab.id}))},
        {label:'Reload', click:run(() => this.browser.command({action:'reload',id:tab.id}))}
      ]);
    }
    if (!url || !source.incognito) {
      if (params.isEditable) groups.push(editContextItems(contents, params));
      else if (params.selectionText) groups.push([{label:'Copy Selection',role:'copy'},{role:'selectAll'}]);
    }
    const filter=this.browser.elementFilter,elementActions=[];
    if(element)elementActions.push({label:'Block this element',click:run(()=>{
      if(!valid())return;
      const bounds=tab.view.getBounds(),zoom=contents.getZoomFactor();
      return filter.edit(tab,element,parent,{x:bounds.x+params.x*zoom,y:bounds.y+params.y*zoom},this.browser.options.errorPalette?.());
    })});
    if(filter?.hasUndo(tab))elementActions.push({label:'Undo element block',click:run(()=>filter.undoLast(tab))});
    if(elementActions.length)groups.push(elementActions);
    if (contents) groups.push([{label:'Inspect Element', ...this.icon('NSRevealFreestandingTemplate'), click:run(() => this.browser.command({action:'devtools',id:tab.id,x:params.x,y:params.y}))}]);
    const items = groups.filter(group => group.length).flatMap((group, index) => index ? [{type:'separator'}, ...group] : group);
    return asTemplate?items:(items.length ? Menu.buildFromTemplate(items) : null);
  }
  imageItems(tab, params, source, run) {
    if (params.mediaType !== 'image' && params.mediaType !== 'canvas') return [];
    const imageURL = params.mediaType === 'image' ? this.link(params.srcURL) : null;
    const contents = tab.view?.webContents;
    const items = [];
    if (imageURL) {
      items.push({label:'Open Image in New Tab', ...this.icon('NSAddTemplate'), click:run(() => this.browser.createLinkedTab(tab, imageURL, source, 'select-tab'))});
      if (!source.incognito) items.push({label:'Save Image As…', ...this.icon('NSTouchBarDownloadTemplate'), click:run(() => this.download(imageURL, source.profileId, 'image'))});
    }
    if (params.hasImageContents && contents && Number.isInteger(params.x) && Number.isInteger(params.y)) {
      // Chromium copies the rendered image from the originating page, including images with no reusable URL.
      items.push({label:'Copy Image', ...this.icon('NSMultipleDocuments'), click:run(() => {
        if (tab.view?.webContents === contents && !contents.isDestroyed() && params.frame !== null && (!params.pageURL || contents.getURL() === params.pageURL)) {
          contents.copyImageAt(params.x, params.y);
        }
      })});
    }
    if (imageURL) items.push({label:'Copy Image Address', ...this.icon('NSLinkTemplate'), click:run(() => clipboard.writeText(imageURL))});
    return items;
  }
  async download(url,profileId='default',kind='link') {
    if(this.browser.incognito.has(profileId))throw Error('Open this download in an ordinary tab to save it.');
    let filename = kind === 'image' ? 'image' : 'download';
    try { filename = path.basename(decodeURIComponent(new URL(url).pathname)).replace(/[\x00-\x1f/\\:]/g,'_').slice(0,180) || filename; } catch {}
    const result = await dialog.showSaveDialog(this.browser.window,{title:kind === 'image' ? 'Save image as' : 'Save link as',defaultPath:path.join(this.downloadManager?.settings().directory||app.getPath('downloads'),filename),buttonLabel:'Save'});
    if (result.canceled || !result.filePath || this.browser.shuttingDown) return;
    return this.startDownload(url,profileId,result.filePath);
  }
  startDownload(url,profileId,file,options={}) {
    if(this.browser.incognito.has(profileId))throw Error('Open this download in an ordinary tab to save it.');
    if(!this.link(url)||!this.browser.profileAvailable({profileId}))throw Error('This download source or profile is unavailable.');
    // A page cannot consume this grant: only a new, never-navigated webContents may download.
    const view = new WebContentsView({webPreferences:pageWebPreferences({session:this.browser.sessionFor(profileId)})});
    const wc = view.webContents;
    this.downloads.set(wc.id,{view,url,profileId,file,windowId:this.browser.windowId?.()||'main',...options,claimed:false,timer:setTimeout(() => this.disposeDownload(wc.id),60000)});
    try { wc.downloadURL(url); } catch (error) { this.disposeDownload(wc.id); throw error; }
  }
  disposeDownload(id) { const grant = this.downloads.get(id); if (!grant) return; this.downloads.delete(id); clearTimeout(grant.timer); if (!grant.view.webContents.isDestroyed()) grant.view.webContents.close(); }
  async overview(group) {
    const browser = this.browser;
    browser.overviewOpen = true;
    const tabs = browser.list(true).filter(tab => !group || tab.group === group);
    for(const info of tabs){const tab=browser.tabs.get(info.id);if(tab&&!tab.incognito&&browser.profileAvailable(tab))Object.assign(info,browser.thumbnails?.get(browser.thumbnailKey(tab))||{});}
    browser.show(null);return {tabs};
  }
  dispose() { ipcMain.removeListener('proteus:browser-keyboard-edit',this.keyboardEditHandler);this.downloadManager?.close();for (const id of this.downloads.keys()) this.disposeDownload(id); for(const partition of this.browser.sessions.values())partition.removeListener('will-download',this.downloadHandler); }
}
module.exports = { BrowserActions };
