require('./services/console-pipes.cjs').protectConsolePipes(process.stdout,process.stderr);
const {editContextItems,applicationEditMenu}=require('./services/edit-context-menu.cjs');
const {captureBrowserText,captureMenuText,lookup}=require('./browser/lookup.cjs');
const {browserUpdateActivity,browserUpdateBlockers}=require('./browser/browser-update-activity.cjs');
const { app, BrowserWindow, ipcMain, shell, dialog, clipboard, Tray, Menu, nativeImage, screen, safeStorage, Notification, powerMonitor, powerSaveBlocker, globalShortcut, systemPreferences, desktopCapturer, webContents } = require('electron');
const path = require('node:path');
const { BrowserTabs } = require('./browser/browser.cjs');
const { launchPath, closeToTray, protocolURL } = require('./services/platform.cjs');
const {ExternalURLs,webURL}=require('./services/external-urls.cjs');
const {openPreferredBrowser}=require('./link-routing/preferred-browser.cjs');
const {openPrivateSignIn}=require('./link-routing/private-sign-in.cjs');
const { windowChromeOptions, installWindowChrome } = require('./windows/window-chrome.cjs');
const { WorkspaceSession } = require('./windows/workspace-session.cjs');
const {TabSwipeInput, macScrollContact} = require('./windows/tab-swipe.cjs');
const {HistoryService}=require('./browser/history-service.cjs');
const { createProcessSampler, trackedChildren, trackedPids, resourceTotals } = require('./services/resource-metrics.cjs');
const { ArtifactPreview } = require('./documents/artifact-preview.cjs');
const {RendererRecovery}=require('./windows/renderer-recovery.cjs');
const {KeepAwake}=require('./services/keep-awake.cjs');
const keepAwake=new KeepAwake(powerSaveBlocker);
let hostMenu;
let screenshotShare;
let regionCapture;
const {configureDesktopPreview,stageCodexAuthentication,preparePreviewFixtures}=require('./preview-runtime.cjs');
const desktopPreview=configureDesktopPreview(app);
let service, window, browser, preview, credentials, terminals, peers, tray, standupWindow, windows, createAppWindow, closing = false;
const showWindow = () => { const target=windows?.current()?.window;if(!target){if(createAppWindow)void createAppWindow();return;}if(target.isMinimized())target.restore();target.show();target.focus(); };

if(!desktopPreview)app.setName('Proteus');
if (process.platform === 'linux') app.setDesktopName('proteus.desktop');
process.env.PATH = launchPath(process.platform, require('node:os').homedir(), process.env.PATH);
if(process.platform==='win32')require('../src/shared/private-paths.cjs').ensurePrivateHome(app.getPath('userData'));
if (!app.requestSingleInstanceLock()) app.quit();
else {
  // CLI-driven updates and service stops use the same graceful shutdown as Quit.
  for (const signal of ['SIGTERM', 'SIGINT']) process.once(signal, () => app.quit());
  let lifeCallback,chatLink,authWindowId,linkRouter,externalLinksStarted=false;
  const openWebsiteLink=(url,{auth=false,providerId}={})=>{
    if(auth)authWindowId=windows?.current()?.id;
    return openPreferredBrowser(url,{
      preference:service?.settings.get().preferences?.clickedLinks,
      system:value=>shell.openExternal(value),
      embedded:providerId==='claude'?value=>openPrivateSignIn(value,windows?.current()?.window):browser?async value=>{
        const info=await browser.create(value,null,null,{explicitParent:true});
        browser.actions.send({type:'select-tab',info,created:true});
        showWindow();
      }:null,
    });
  };
  const externalURLs=new ExternalURLs({
    target:async()=>{if(!externalLinksStarted||closing)return null;if(!windows.current())await createAppWindow();const ctx=windows.current();return ctx?.externalURLReady&&!ctx.closing?ctx:null;},
    open:async(ctx,url)=>linkRouter?linkRouter.route(url):windows.run(ctx.id,async()=>{const info=await browser.create(url,null,null,{profileId:'default',explicitParent:true});ctx.window.webContents.send('proteus:browser-action',{type:'select-tab',info});showWindow();}),
    onError:error=>{console.error('Opening website link: '+error.message);if(window&&!window.isDestroyed())window.webContents.send('proteus:browser-action',{type:'error',message:'Could not open an incoming website link. '+error.message});}
  });
  const returnToAuthWindow=()=>{const ctx=windows?.contexts.get(authWindowId)||windows?.current();if(ctx)windows.run(ctx.id,showWindow);else showWindow();};
  const receiveURL=raw=>{linkRouter?.noteIncoming?.(raw);if(externalURLs.receive(raw))return;const url=protocolURL([raw]);if(!url)return;const value=new URL(url);if(value.protocol==='proteus:'){chatLink=url;if(window&&!window.isDestroyed()){window.webContents.send('proteus:open-chat-link',url);chatLink=null;}showWindow();return;}if(service)void service.life.callback(url).catch(()=>{});else lifeCallback=url;returnToAuthWindow();};
  app.on('second-instance',(_event,argv)=>{const urls=argv.filter(raw=>webURL(raw)||protocolURL([raw]));if(urls.length)urls.forEach(receiveURL);else showWindow();});
  app.on('open-url',(event,url)=>{event.preventDefault();receiveURL(url);});
  if(process.platform!=='darwin')process.argv.filter(raw=>webURL(raw)||protocolURL([raw])).forEach(receiveURL);
  app.on('activate', showWindow);
  void (async () => {
    const { isWithin,defaultHome } = await import('../src/shared/files.js');
    const {Updates,pendingUpdate}=await import('../src/services/updates/updates.js');
    const freshHome=!require('node:fs').existsSync(defaultHome());
    const installation=app.isPackaged?(process.platform==='darwin'?path.resolve(app.getAppPath(),'../../..'):path.resolve(app.getAppPath(),'../..')):null;
    const pendingRecovery=installation&&!desktopPreview?pendingUpdate(defaultHome(),installation):null;
    if(pendingRecovery){
      const {readJob}=require('./updates/update-package.cjs'),{supervisorOwnsCapture}=require('./updates/pre-owner-gate.cjs');
      const alive=pid=>{try{process.kill(pid,0);return true;}catch(error){if(error.code==='ESRCH')return false;throw error;}};
      if(supervisorOwnsCapture(readJob(pendingRecovery),{home:require('node:fs').realpathSync(defaultHome()),installation:require('node:fs').realpathSync(installation),alive})){
        // A modal would hold the single-instance lock and block the helper's
        // replacement launch. Yield immediately without initializing data.
        console.warn('Proteus update is in progress. This launch yielded to the supervisor; Proteus will reopen automatically.');
        app.quit();return;
      }
      process.env.PROTEUS_UPDATE_JOB=pendingRecovery;
    }
    await app.whenReady();
    const updateBridge={handle:(value,runId)=>service.updates?.handle(value,runId)||Promise.reject(Error('Supervised updates are not ready.'))};
    const appIcon = nativeImage.createFromPath(path.join(__dirname, 'icon.png'));
    app.dock?.setIcon(appIcon);
    const { startServer } = await import('../src/server.js');
    const { CredentialBroker } = await import('../src/services/integrations/credentials.js');
    const { TerminalStore } = await import('../src/services/tools/terminals.js');
    const { terminalAgentForTurn } = await import('../src/services/tools/terminal-agent-requests.js');
    const { remoteTerminals } = await import('../src/services/tools/remote-terminals.js');
    if(desktopPreview){
      const fs=require('node:fs');
      const {seedDesktopPreview,assertDesktopPreviewHome}=await import('../src/desktop-preview.js');
      if(fs.existsSync(path.join(desktopPreview.home,'desktop-preview.json')))assertDesktopPreviewHome(desktopPreview.home);
      else {
        const workFolders=preparePreviewFixtures(desktopPreview);
        await seedDesktopPreview({home:desktopPreview.home,workFolders,sourceFolders:[desktopPreview.sourceRoot]});
      }
      stageCodexAuthentication(desktopPreview);
    }
    // The provider only receives this bounded interface, never Electron or a CDP endpoint.
    const {prepareAttachmentPreview}=require('./features/attachment-preview.cjs');
    const previewRemoteDesktop = desktopPreview?.protectedCredentials === true && process.env.PROTEUS_PREVIEW_REMOTE_DESKTOP === "1";
    service = await startServer({attachmentPreview:file=>prepareAttachmentPreview(nativeImage,file),updateRecovery:!!pendingRecovery, ...(desktopPreview?{home:desktopPreview.home,port:0,desktopPreview:{codexHome:desktopPreview.codexHome,remoteDesktopViewer:previewRemoteDesktop},withSeed:false}:{port:Number(process.env.PORT || 4317)}), openExternal:(url,options)=>openWebsiteLink(url,{auth:true,...options}), browser: {terminalForTurn:runId=>service?.terminalForTurn?.(runId)??(()=>{throw Error('Terminal service is not ready.');}),updates:updateBridge,historyContext:()=>service?.agentHistory,remoteDesktopContext:()=>service?.agentRemoteDesktop, projects:true,preview:!!desktopPreview,manageTabs:(args,runId)=>service.tabManagement.handle(args,runId),agent:async(value,runId)=>{if(!windows?.contexts.size)await createAppWindow();return browser.agent(value,runId);}, openDocument:async(args,runId)=>(await import('../src/services/chats/document-tools.js')).openChatDocument(service,args,runId) }, background: true, lifeOptions: { managedSafeStorage:require('./services/managed-credential-storage.cjs').managedCredentialStorage(app,safeStorage), safeStorage, Notification, powerMonitor,client:'desktop',callbackURL:'proteus-desktop://life-oauth/callback',openExternal:url=>openWebsiteLink(url,{auth:true}) } });
    const { browserResolverOptions } = await import('../src/services/browser/browser-dns.js');
    let resolverOptions;
    try {
      resolverOptions = browserResolverOptions(service.settings.get().browser?.dns);
    } catch {
      console.warn('Invalid saved Browser DNS settings. Using machine DNS.');
      resolverOptions = browserResolverOptions();
    }
    app.configureHostResolver(resolverOptions);
    if (lifeCallback) { const value=lifeCallback; lifeCallback=null; void service.life.callback(value).catch(()=>{}); }
    keepAwake.onChange=enabled=>{const saved=service.settings.get();service.settings.save({...saved,preferences:{...saved.preferences,keepScreenAwake:enabled}},saved.revision);};
    try{keepAwake.setEnabled(service.settings.get().preferences?.keepScreenAwake===true);}catch(error){console.warn('Keep Screen Awake: '+error.message);}
    windows=new (require('./windows/windows.cjs').WindowRegistry)(service.home,{ipcMain,screen});
    service.contentTabs.migrateWindowTeams();
    const records=windows.records(),firstRecord=records[0];
    const {navigationPreferences} = await import('../src/services/settings/navigation.js');
    const swipeInput = new TabSwipeInput({pauseMs:navigationPreferences(service.settings,{action:'get'}).tabSwipePauseMs, native:macScrollContact(app)});
    swipeInput.registerSession(require('electron').session.defaultSession);
    service.settings.on('tab-swipe-pause',ms => swipeInput.setPause(ms));
    const makeWindow=record=>new BrowserWindow({ ...windows.bounds(record), ...windowChromeOptions(), minWidth: 850, minHeight: 650, title: desktopPreview?.name||'Proteus', icon: appIcon, backgroundColor: '#121512',
      ...(process.platform==='darwin'?{titleBarStyle:'hidden',trafficLightPosition:{x:15,y:19}}:{}),
      webPreferences: { additionalArguments:['--proteus-window-id='+record.id,'--proteus-window-preview'],preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: true } });
    const firstWindow=makeWindow(firstRecord);windows.attach(firstWindow,firstRecord.id);window=windows.proxy();
    if(desktopPreview)window.on('page-title-updated',event=>{event.preventDefault();window.setTitle(desktopPreview.name);});
    const browsingHistory=new HistoryService(service.browserHistory,{onError:error=>window.webContents.send('proteus:browser-action',{type:'error',message:error.message})});
    const {notificationDeadline,activityAttentionItem}=await import('../public/features/chats/notification-delivery.js');
    const {resolvedPalette,defaultPalette}=await import('../public/shared/ui/palette.js');
    const errorPalette=()=>resolvedPalette(service.settings.get().appearance?.palette||defaultPalette());
    const {browserDestination,browserDestinations,previewChatResourcePlacement}=await import('../src/services/browser/browser-destinations.js');
    const projects=service.workspaceProjects||service.desktopPreview;
    const {remapPreviewProjectSession,resolvePreviewProject,remapPreviewBrowserPlacement}=await import('../public/features/workspaces/preview-project-placement.js');
    const {restoreWindowContent}=await import('./windows/restore-content.js');
    const resolvePreviewPlacement=value=>projects.remapBrowserPlacement(value);
    await service.browserProfiles.refresh().catch(()=>{});
    browser = new BrowserTabs(firstWindow, service.origin,{errorPalette,swipeInput,windowRegistry:windows,newWindow:()=>createAppWindow?.(),projects:true,preview:!!desktopPreview,resolvePreviewPlacement,retainedTabs:()=>service.settings.get().browser?.loadedTabLimit??6,home:service.home,handleCallback:url=>{if(!url.startsWith('proteus-desktop://life-oauth/callback?'))return false;void service.life.callback(url).catch(error=>browser.actions.send({type:'error',message:error.message}));returnToAuthWindow();return true;},diagnostics:service.performanceDiagnostics,history:browsingHistory,agentDestination:(runId,value)=>browserDestination(service,runId,value,{preview:!!projects}),agentDestinations:runId=>browserDestinations(service,runId,{preview:!!projects}),profiles:service.browserProfiles,onSiteNotification:(item,tab)=>{service.activity.websiteNotification({windowId:tab.windowId||'main',tabId:tab.id,logicalTabId:tab.thumbnailId,profileId:item.profileId,origin:item.origin,siteNotificationId:item.id,title:item.title,body:item.body,silent:item.silent,occurredAt:item.occurredAt||item.at,hostId:service.remote.info().hostId,hostName:require('node:os').hostname()});service.notify();service.remote.changed();},onLoadError:({error,url,detail,tabId,windowId,retained})=>{const log=service.activity.log('warning','browser.load-failed',`${error}\n${url||''}`,{hostId:service.remote.info().hostId,tabId,error:detail,url});let site='this page';try{site=new URL(url).host;}catch{}const item=service.activity.browserIssue({kind:'load-error',windowId,tabId,logId:log.id,title:retained?site+' is unreachable':'Could not load '+site,body:retained?'Showing the last saved view. '+error:error});service.notify();return {...log,notificationId:item.id};}});
    browser.options.closeLogicalTab=(await import('./browser/logical-close.js')).logicalBrowserCloser(service);
    service.previewAllowed=tab=>browser.profileAvailable({profileId:tab.profileId||'default'});
    service.browserAttention=()=>browser.permissions.list().filter(item=>item.kind!=='site-notification');
    service.browserProfiles.onNotificationPermission=profileId=>browser.permissions.settleNotifications(profileId);
    const closeCurrentTab=()=>{const ctx=windows.current();if(ctx&&!closing)ctx.window.webContents.send('proteus:close-current-tab');};
    browser.closeCurrentTab=closeCurrentTab;

    windows.current().preview=new ArtifactPreview(firstWindow);preview=windows.proxy('preview');
    service.browserHistoryIcons = value=>browser.savedIcons(value);
    credentials = new CredentialBroker(service.home);
    const trusted = event => { if (new URL(event.senderFrame.url).origin !== service.origin || event.sender !== window.webContents) throw new Error('Untrusted renderer.'); };
    if(process.platform==='darwin'){
      const {installScreenshotShare}=require('./features/screenshot-share/install.cjs');
      const {installMacRegionCapture,offerScreenRecordingSettings,registerScreenshotExtension,screenRecordingRequester,screenRecordingReset}=require('./features/screenshot-share/mac-capture.cjs');
      screenshotShare=installScreenshotShare({windows,trusted,nativeImage,clipboard,showWindow,browser,
        saveImage:(binding,image)=>service.workspaceExplorer.importScreenshot(binding,image),
      });
      // The updater passes PROTEUS_HOME to both its real relaunch and disposable
      // smoke test. Only the latter uses mock Keychain storage. An ordinary
      // bundle launched with preview options must not publish into its live group.
      const shareEnabled=desktopPreview?require('../package.json').desktopPreview===true:!app.commandLine.hasSwitch('use-mock-keychain');
      const installedBundleId=bundle=>{try{return require('node:child_process').execFileSync('/usr/bin/plutil',['-extract','CFBundleIdentifier','raw','-o','-',path.join(bundle,'Contents','Info.plist')],{encoding:'utf8',timeout:3000}).trim();}catch{return null;}};
      const reportScreenshot=message=>{
        void Promise.resolve(showWindow()).then(()=>windows.current()?.window.webContents.send('proteus:browser-action',{type:'error',message}));
      };
      regionCapture=installMacRegionCapture({globalShortcut,systemPreferences,registerShortcut:shareEnabled,
        receive:bytes=>{const result=screenshotShare.addImage(bytes,'image/png');if(result.message)throw Error(result.message);},
        requestPermission:async status=>{await showWindow();return offerScreenRecordingSettings({dialog,shell,parent:windows.current()?.window,status,
          requestAccess:screenRecordingRequester(desktopCapturer),
          resetAccess:app.isPackaged&&installation?screenRecordingReset(installedBundleId(installation)):null,
          relaunch:app.isPackaged?()=>{app.relaunch();app.quit();}:null});},
        report:reportScreenshot});
      if(installation&&shareEnabled){
        void registerScreenshotExtension(installation).catch(error=>console.warn('Send to Proteus registration: '+error.message));
        if(require('node:fs').existsSync(path.join(installation,'Contents','Helpers','ProteusShareContainer')))void screenshotShare.publish(installation).catch(error=>{
          console.warn('Screenshot sharing is unavailable: '+error.message);
        });
      }
    }
    const configureWindowChrome=installWindowChrome({windows,trusted,Menu,isClosing:()=>closing});
    const notices=new Map();
    const notificationPanels=new WeakMap();
    const hasVisibleNativeContent=target=>!target.isDestroyed()&&target.contentView.children.some(view=>{
      const contents=view.webContents;
      return contents&&contents!==target.webContents&&!contents.isDestroyed()&&view.getVisible();
    });
    const closeRendererPanel=target=>{
      const panel=notificationPanels.get(target);
      if(panel?.surface==='renderer')panel.close();
    };
    const priorSurfaceChanged=browser.options.onSurfaceChanged;
    browser.options.onSurfaceChanged=target=>{
      priorSurfaceChanged?.(target);
      if(notificationPanels.get(target)?.surface==='renderer'&&hasVisibleNativeContent(target))closeRendererPanel(target);
    };
    windows.handle('proteus:notification-panel',(event,value)=>{
      trusted(event);
      if(closing)throw Error('Notifications are unavailable during shutdown.');
      const {panelId}=value||{};
      if(typeof panelId!=='string'||!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(panelId))throw Error('Invalid notification panel identity.');
      const target=windows.current().window,panel=notificationPanels.get(target);
      if(value.action==='close'){if(panel?.id===panelId)panel.close();return;}
      if(!['open','update'].includes(value.action)||!Array.isArray(value.rows)||value.rows.length>60||value.rows.some(row=>typeof row.key!=='string'||typeof row.title!=='string'||!Array.isArray(row.actions)))throw Error('Invalid notification panel.');
      if(value.action==='update'){if(panel?.id===panelId)panel.update?.(value);return;}
      if(panel?.id===panelId)return panel.opening;
      panel?.close();
      const respond=action=>{
        if(notificationPanels.get(target)?.id!==panelId)return;
        if(action.action==='closed')notificationPanels.delete(target);
        if(!target.isDestroyed())target.webContents.send('proteus:notification-panel-action',{...action,panelId});
      };
      if(!hasVisibleNativeContent(target)){
        const opening={surface:'renderer'};
        notificationPanels.set(target,{...opening,id:panelId,opening,close:()=>respond({action:'closed'})});
        return opening;
      }
      const next=require('./features/notifications/panel-window.cjs').showNotificationPanel(target,{...value,top:Number.isFinite(value.top)?value.top:48},respond);
      const opening=next.opening.then(()=>({surface:'native'}));
      notificationPanels.set(target,{...next,id:panelId,surface:'native',opening});
      return opening;
    });
    const noticeDeadline=id=>{
      if(id.startsWith('notification:')){
        const item=service.activity.data.notifications.find(item=>item.id===id.slice('notification:'.length));
        const preferences=service.activity.data.preferences;
        return preferences.inAppEnabled===false||preferences[item?.type]===false?0:notificationDeadline(item);
      }
      return notificationDeadline(service.browserAttention?.().find(item=>item.id===id));
    };
    windows.handle('proteus:notice',(event,value)=>{trusted(event);if(event.senderFrame!==window.webContents.mainFrame||closing)throw new Error('Notification access unavailable.');return (()=>{const ctx=windows.current();if(!notices.has(ctx.id))notices.set(ctx.id,new (require('./features/notifications/notice-window.cjs').NoticeWindow)(ctx.window,{noticeDeadline}));return notices.get(ctx.id).show(value);})();});
    const openBrowserNotification=(item,intent='review')=>{
      let issue=item?.browserIssue;
      if(!issue)throw Error('Browser notification not found.');
      if(issue.kind==='site-notification'&&['review','open-tab'].includes(intent)){
        intent='open-tab';
        let target;
        try{target=browser.permissions.read(issue.siteNotificationId,true).target;}catch{}
        if(target)issue={...issue,...target};
        else if(issue.logicalTabId){
          const restored=[...browser.tabs.values()].find(tab=>tab.thumbnailId===issue.logicalTabId&&tab.profileId===issue.profileId);
          if(restored)issue={...issue,tabId:restored.id,windowId:restored.windowId||issue.windowId};
        }
      }
      const actions=issue.kind==='history-conflict'?['review','keep-history','open-copy']:['review','open-tab','reload','logs'];
      if(!actions.includes(intent))throw Error('Choose an available notification action.');
      const ctx=windows.contexts.get(issue.windowId);
      if(!ctx||ctx.window.isDestroyed())throw Error('Restore the original window in Engine Room → Windows before reviewing this browser issue.');
      windows.run(ctx.id,()=>{
        ctx.window.show();ctx.window.focus();
        ctx.window.webContents.send('proteus:notification-open',{browserIssueId:item.id,issueAction:intent,browserIssueTarget:issue});
      });
      if(item.type==='website.notification'){service.activity.read(item.id);service.notify();service.remote.changed();}
      return {dispatched:true};
    };
    service.openWebsiteNotification=id=>{const item=service.activity.notifications().items.find(item=>item.id===id&&item.type==='website.notification');if(!item)throw Error('Website notification is no longer available.');return openBrowserNotification(item);};
    windows.handle('proteus:document-find',(event,value)=>{trusted(event);if(event.senderFrame!==event.sender.mainFrame)throw Error('Document search requires the application window.');const query=value?.query;if(typeof query!=='string'||query.length>200)throw Error('Enter a search up to 200 characters.');if(!query){event.sender.stopFindInPage('clearSelection');return {cleared:true};}return {requestId:event.sender.findInPage(query,{forward:value.forward!==false,findNext:true})};});
    windows.handle('proteus:browser-notification',(event,value)=>{trusted(event);if(event.senderFrame!==window.webContents.mainFrame||closing)throw Error('Browser notification access unavailable.');if(value?.action==='record'){const item=service.activity.browserIssue({...value,windowId:windows.current().id});service.notify();return item;}if(value?.action==='act'){const item=service.activity.notifications().items.find(item=>item.id===value.id&&['browser.issue','website.notification'].includes(item.type));return openBrowserNotification(item,value.intent);}throw Error('Choose a browser notification action.');});
    windows.handle('proteus:default-browser',event=>{trusted(event);return app.getApplicationNameForProtocol('https:')||null;});
    windows.handle('proteus:open-link',async(event,value)=>{
      trusted(event);
      if(event.senderFrame.parent!==null)throw Error('Untrusted frame.');
      const url=new URL(value);
      if(url.protocol==='obsidian:'){
        const {obsidianNoteLink}=await import('../public/shared/navigation/obsidian-links.js');
        if(!obsidianNoteLink(value))throw Error('Invalid Obsidian note link.');
        if(!app.getApplicationNameForProtocol('obsidian:'))throw Error('Install Obsidian to open this note. You can copy the link.');
        return shell.openExternal(value).catch(()=>{throw Error('Obsidian could not open this note. You can copy the link.');});
      }
      if(!['http:','https:'].includes(url.protocol)||url.username||url.password)throw Error('Use an HTTP or HTTPS link without credentials.');
      return shell.openExternal(url.href);
    });
    windows.handle('proteus:open-external',(event,value)=>{trusted(event);if(event.senderFrame.parent!==null)throw new Error('Untrusted frame.');const url=new URL(value);if(url.protocol!=='https:'||url.username||url.password)throw new Error('Use an HTTPS website address.');return openWebsiteLink(url.href);});
    windows.handle('proteus:life-account', (event, value) => { trusted(event); if(event.senderFrame.parent!==null||event.senderFrame.routingId!==window.webContents.mainFrame.routingId||event.senderFrame.processId!==window.webContents.mainFrame.processId||closing)throw new Error('Life account access is unavailable.'); if(['begin','relay-begin','upgrade'].includes(value?.action))authWindowId=windows.current().id;return service.life.auth(value?.action, value); });
    // PTYs are desktop-only. Neither the HTTP API nor embedded web pages receive this bridge.
    terminals = new TerminalStore(service.home, { workspaceFiles: service.workspaceFiles });
    if(process.platform==='win32')service.performanceDiagnostics.ownerPrivateBytes=()=>{
      const bytesInKiB=app.getAppMetrics().find(item=>item.pid===process.pid)?.memory?.privateBytes;
      return Number.isFinite(bytesInKiB)?bytesInKiB*1024:undefined;
    };
    app.on('child-process-gone',(_event,{type,reason,exitCode})=>{
      if(reason==='clean-exit'||closing)return;
      service.performanceDiagnostics.sampleMemory();
      service.activity.log('warning','desktop.child-process-gone','A desktop child process exited.',{type,reason,exitCode});
    });
    terminals.agentAccess.active=owner=>owner==='operator'||['running','awaiting_input'].includes(service.engine.getRun(owner)?.status);
    service.terminalAgent=(args,owner)=>terminals.agentAccess.handle(args,owner);
    service.terminalForTurn=runId=>terminalAgentForTurn(terminals,service.engine,runId,{
      available:()=>!closing&&!service.engine.updateBarrier&&!service.engine.stopping,
      placementFor:run=>browserDestination(service,run.id,undefined,{preview:!!projects}),
      openTab:async(session,run,placement)=>{
        if(!windows.current())await createAppWindow();
        const ctx=service.windowForChat(run.id);
        const result=await requestTabAction(ctx,{action:'select-terminal',session,placement,sourceTitle:run.title});
        if(!result.opened||!result.tabId||result.parentId!==placement.parentId)throw Error('The shell tab placement did not match the approved destination.');
        return {windowId:ctx.id,tabId:result.tabId,parentId:result.parentId,destination:placement.destination};
      },
      projectFor:(id,run)=>{
        const catalog=projects.read(),seen=new Set();
        if(!id&&run)id=projects.membership(run,catalog).projectId;
        while(catalog.projectRedirects?.[id]&&!seen.has(id)){seen.add(id);id=catalog.projectRedirects[id].projectId;}
        return catalog.projects.find(project=>project.id===id);
      },
    });

    windows.handle('proteus:artifact-preview', (event, value) => { trusted(event); if(event.senderFrame.parent!==null||event.senderFrame.routingId!==window.webContents.mainFrame.routingId||event.senderFrame.processId!==window.webContents.mainFrame.processId||closing)throw new Error('Document preview is unavailable.');if(value?.action==='hide')return preview.hide();if(value?.action==='show'){closeRendererPanel(windows.current().window);return preview.show(value);}if(value?.action==='follow-scroll')return preview.followScroll(value);throw new Error('Unknown document preview action.'); });
    const terminalChanges=new Set();
    let terminalNotice;
    terminals.on('event', value => {
      if(value.type!=='data'){
        if(value.type==='history-error')service.activity.log('warning','terminal.history-save','Terminal scrollback checkpoint could not be saved.',{code:value.code});
        else windows.broadcast('proteus:terminal-event',value);
        return;
      }
      terminalChanges.add(value.id);
      if(terminalNotice)return;
      terminalNotice=setTimeout(()=>{
        terminalNotice=null;
        const ids=[...terminalChanges];terminalChanges.clear();
        if(!closing)windows.broadcast('proteus:terminal-event',{type:'output',ids});
      },32);
      terminalNotice.unref?.();
    });
    const { DesktopPeers } = await import('../src/services/remote/desktop-peers.js');
    peers = new DesktopPeers(service.home, { safeStorage, localHostId: service.remote.info().hostId,browserHistory:service.browserHistory, diagnostics: service.performanceDiagnostics,accessPolicy:service.computerAccess,relayGrant:binding=>service.life.api.relayGrant(binding) });
    peers.computerOrder=()=>service.settings.get().preferences?.computerOrder;
    windows.handle('proteus:desktop-peers', (event, value) => { trusted(event); if(event.senderFrame.parent!==null||event.senderFrame.routingId!==window.webContents.mainFrame.routingId||event.senderFrame.processId!==window.webContents.mainFrame.processId||closing)throw new Error('Desktop peer access is unavailable.');return peers.handle(value); });
    peers.on('event', value => windows.broadcast('proteus:desktop-peer-event',value));
    service.peers=peers;
    void service.browserHistory.importAccount(service.account).catch(()=>{});
    service.projectTabThumbnail=tab=>browser.projectTabThumbnail(tab);
    const {LiveBrowser}=await import('../src/services/browser/live-browser.js');
    service.liveBrowser=new LiveBrowser({
      list:chatId=>browser.list().filter(info=>{const tab=browser.get(info.id);return !tab.incognito&&info.loaded&&browser.profileAvailable(tab)&&(tab.parentId===chatId||tab.owner===chatId||tab.resumeOwner===chatId||tab.lookupChatId===chatId||tab.automationRuns?.has(chatId));}).map(({id,title,agentControlling,agentPaused})=>{
        const activity=agentPaused?null:browser.get(id).livePlaywrightActivity?.get(chatId);
        return {id,title,agentControlling,...(activity&&Date.now()-activity.at<20000?{playwrightActivity:activity}:{})};
      }),
      current:(id,revision)=>{const tab=browser.tabs.get(id);return !tab?.incognito&&!!tab?.view?.webContents&&browser.profileAvailable(tab)&&!tab.view.webContents.isDestroyed()&&revision===`${tab.view.webContents.id}:${tab.captureRevision||0}`;},
      lookup:(id,x,y)=>captureBrowserText(browser.get(id).view.webContents,x,y),
      search:async(chatId,id,text)=>{
        const tab=browser.get(id),{googleLookupURL}=await lookup;
        if(tab.incognito||tab.closePromise||!browser.tabs.has(id))throw Error('The originating browser tab closed.');
        const info=await browser.withTabWindow(tab,()=>browser.createLinkedTab(tab,googleLookupURL(text),{
          profileId:tab.profileId,group:tab.group,parentId:tab.parentId,destination:tab.destination,workspaceName:tab.workspaceName,associationChatId:tab.associationChatId
        }));
        browser.get(info.id).lookupChatId=chatId;
        return {tabId:info.id};
      },
      capture:async(chatId,id)=>{
        const tab=browser.get(id),wc=tab.view?.webContents;if(tab.incognito)throw Error('Incognito tabs cannot be shared.');if(!browser.profileAvailable(tab))throw new Error('This browser profile is unavailable.');if(!wc||wc.isDestroyed())throw new Error('Browser tab is unloaded.');
        const revision=`${wc.id}:${tab.captureRevision||0}`,size=tab.view.getBounds();
        const image=await wc.capturePage(undefined,{stayHidden:true});if(image.isEmpty())throw new Error('The browser has not rendered a frame yet.');
        const resized=image.resize({width:Math.min(1440,image.getSize().width)});let bytes=resized.toJPEG(65);
        if(bytes.length>350000)bytes=resized.toJPEG(35);if(bytes.length>500000)throw new Error('Browser frame is too large.');
        return {revision,width:size.width,height:size.height,image:'data:image/jpeg;base64,'+bytes.toString('base64'),pointer:tab.agentPointer||null};
      }
    });

    powerMonitor.on('resume',()=>peers?.resumeConnections());
    const makeSession=id=>new WorkspaceSession(service.home,{windowId:id,projects:true,sharedTeam:true,remap:value=>projects.remapSession(value,service.engine)});
    windows.current().session=makeSession(firstRecord.id);const workspaceSession=windows.proxy('session');
    service.navigationSessions=()=>[...windows.contexts.values()].filter(ctx=>ctx.session).map(ctx=>({id:ctx.id,session:ctx.session.get()}));
    const tabActions=new Map();
    const windowLayouts=new (require('./windows/window-layouts.cjs').WindowLayouts)(service.home);
    const {WindowContentRecovery}=await import('./windows/content-recovery.js');
    const windowContentRecovery=new WindowContentRecovery(service);
    const checkpointWindow=(ctx,{update=false,review,decision,retry}={})=>ctx.recovery?.restoring||ctx.window.webContents.isCrashed()?(update?Promise.reject(Error('Wait for every window to finish restoring before updating.')):Promise.resolve()):new Promise((resolve,reject)=>{const requestId=require('node:crypto').randomUUID();const timer=setTimeout(()=>{tabActions.delete(requestId);reject(Error('The window did not finish saving. Try again after it responds.'));},10000);tabActions.set(requestId,{resolve,reject,timer,windowId:ctx.id});ctx.window.webContents.send('proteus:tab-management',{action:'window-checkpoint',requestId,settleContent:update,review,decision,retry});});
    const windowPositions=id=>{const prefix='window:'+id+':';return viewPositions.get().flatMap(([key,position])=>key.startsWith(prefix)?[[key.slice(prefix.length),position]]:id==='main'&&!key.startsWith('window:')?[[key,position]]:[]);};
    const captureWindow=(ctx,kind,name,expectedRevision)=>windowLayouts.capture({windowId:ctx.id,session:ctx.session.get(),positions:windowPositions(ctx.id),...windows.geometry(ctx.id),kind,name},expectedRevision);
    if(windowLayouts)windows.checkpointForQuit=async({update=false}={})=>{for(const ctx of windows.contexts.values()){ctx.checkpointing=true;try{await checkpointWindow(ctx,{update});captureWindow(ctx,'previous');}finally{ctx.checkpointing=false;}}};
    service.reviewUpdateWindows=async()=>{
      const results=await Promise.all(Array.from(windows.contexts.values(),async ctx=>{
        try{return {windowId:ctx.id,...await checkpointWindow(ctx,{update:true,review:true})};}
        catch{return {windowId:ctx.id,conflicts:[],unavailable:[{reason:'window-unavailable'}]};}
      }));
      if(!results.length)throw Error('There is no owner window available for this checkpoint.');
      return results;
    };
    service.decideUpdateConflict=(windowId,decision)=>{
      const ctx=windows.contexts.get(windowId);
      if(!ctx)throw Error('The owning window is unavailable. Reopen it and recheck the update.');
      return checkpointWindow(ctx,{update:true,decision});
    };
    service.retryUpdateWindow=(windowId,retry)=>{const ctx=windows.contexts.get(windowId);if(!ctx)throw Error('The owning window is unavailable.');return checkpointWindow(ctx,{update:true,retry});};
    service.prepareUpdateCheckpoint=()=>windows.checkpointForQuit?.({update:true});
    windows.handle('proteus:window-layouts',async(event,value)=>{
      trusted(event);if(!windowLayouts)throw Error('Window sessions are available in the design preview.');
      if(value?.action==='audit-content')return windowContentRecovery.audit();
      if(value?.action==='recover-content')return windowContentRecovery.restore(value);
      if(value?.action==='list')return windowLayouts.list(windows);
      if(value?.action==='new'){await createAppWindow();return windowLayouts.list(windows);}
      if(value?.action==='rename'){if(!windows.contexts.has(value.id))throw Error('Choose an open window.');windowLayouts.rename(value.id,value.name,value.expectedRevision);}
      else if(value?.action==='rename-session')windowLayouts.renameLayout(value.id,value.name,value.expectedRevision);
      else if(value?.action==='save'){const ctx=windows.contexts.get(value.id);if(!ctx)throw Error('Choose an open window.');await checkpointWindow(ctx);captureWindow(ctx,'named',value.name,value.expectedRevision);}
      else if(value?.action==='focus'){const ctx=windows.contexts.get(value.id);if(!ctx)throw Error('The window is closed. Refresh the list.');ctx.window.show();ctx.window.focus();}
      else if(value?.action==='restore'){
        const data=windowLayouts.read();if(data.revision!==value.expectedRevision)throw Error('Window sessions changed. Refresh and retry.');const row=data.layouts.find(row=>row.id===value.id);if(!row)throw Error('This saved session is unavailable.');
        const open=windows.contexts.get(row.windowId);if(open){open.window.show();open.window.focus();return windowLayouts.list(windows);}
        const snapshot=windowLayouts.snapshot(row.id),session=await restoreWindowContent(snapshot.session,service);makeSession(row.windowId).save({...session,windowId:row.windowId});for(const [key,position]of snapshot.positions)viewPositions.set('window:'+row.windowId+':'+key,position);
        await createAppWindow({id:row.windowId,bounds:row.bounds,maximized:row.maximized});
      }else if(value?.action==='remove')windowLayouts.remove(value.id,value.expectedRevision);
      else if(value?.action!=='rename')throw Error('Choose a window-session action.');
      return windowLayouts.list(windows);
    });
    windows.handle('proteus:tab-action-result',(event,value)=>{trusted(event);const pending=tabActions.get(value?.requestId);if(!pending)return;if(pending.windowId!==windows.current().id)throw Error('This action belongs to another app window.');clearTimeout(pending.timer);tabActions.delete(value.requestId);if(value.error)pending.reject(new Error(String(value.error).slice(0,1000)));else pending.resolve(value.result);});
    const reconcileWindowProjects=async()=>{
      // The catalog redirect is the durable commit. Normalize every session
      // writer as well, so a late save cannot resurrect deleted project roots.
      const saved=workspaceSession.get();if(saved)workspaceSession.save(saved);
      browser.reparentPreviewProjects(resolvePreviewPlacement);
      if(window.isDestroyed())return;
      const requestId=require('node:crypto').randomUUID();
      await new Promise((resolve,reject)=>{
        const timer=setTimeout(()=>{tabActions.delete(requestId);reject(new Error('Project deletion was saved. Refresh Proteus to finish updating its tabs.'));},10000);
        tabActions.set(requestId,{resolve,reject,timer,windowId:windows.current().id});
        window.webContents.send('proteus:tab-management',{action:'project-catalog',catalog:projects.get(service.engine),requestId});
      });
    };
    if(projects)service.reconcileWorkspaceProjects=service.reconcilePreviewProjects=async()=>{for(const ctx of windows.contexts.values())await windows.run(ctx.id,reconcileWindowProjects);};
    const runtimeIdentity=(tab,saved)=>{
      if(tab.contentTabId)return tab.contentTabId;
      if(tab.type==='markdown'&&tab.file){const parent=saved.tabs?.find(item=>item.id===tab.parentId),owner=parent?.type==='workspace'?'workspace:'+parent.workspaceId:parent?.type==='run'?parent.runId||parent.id:saved.team?.tabs?.includes(tab)?'team':windows.current().id==='main'?(saved.team?.tabs?.includes(tab)?'team':'main'):'window:'+windows.current().id;return 'document:'+require('node:crypto').createHash('sha256').update(owner+'\0'+tab.file).digest('hex');}
      if(tab.type==='terminal'&&tab.terminal?.id)return 'terminal:'+tab.terminal.id;
      if(['run','workspace-chat'].includes(tab.type))return 'chat:'+(tab.runId||tab.id);
      return tab.id;
    };
    const windowInventory=()=>{
      const saved=workspaceSession.get();if(!saved)return [];
      const records=[...(saved.tabs||[]),...(saved.team?.tabs||[])].filter(tab=>!tab.navigationClosed).map(tab=>({
        id:runtimeIdentity(tab,saved),runtimeId:tab.id,
        manageable:!['overview','omi','life','team','engine','home','standup'].includes(tab.type),type:tab.type==='workspace'?'workspace':['run','remote-run'].includes(tab.type)?'chat':tab.type==='markdown'||tab.type==='remote-document'?'document':tab.type==='browser'?'browser':['terminal','agent-terminal'].includes(tab.type)?'terminal':'viewer',
        scope:'shell',scopeId:'shell',browserId:tab.type==='browser'?tab.browserId||tab.id:undefined,location:(()=>{const parent=saved.tabs?.find(item=>item.id===tab.parentId);return parent?.type==='workspace'?{scope:parent.projectId?'project':'workspace',id:parent.projectId||parent.workspaceId,hostId:parent.hostId||null}:['run','remote-run'].includes(parent?.type)?{scope:'chat',id:parent.runId||parent.id,hostId:parent.hostId||null}:{scope:saved.team?.tabs?.includes(tab)?'team':'main',id:saved.team?.tabs?.includes(tab)?'team':windows.current().id==='main'?(saved.team?.tabs?.includes(tab)?'team':'main'):'window:'+windows.current().id};})(),group:saved.team?.tabs?.includes(tab)?'team':'main',liveSession:tab.type==='agent-terminal',parentId:tab.parentId||null,title:tab.customTitle||tab.label||tab.title||'Tab',
        url:tab.type==='browser'?require('./browser/browser-history.cjs').safeHistoryURL(tab.url)||null:tab.type==='markdown'&&tab.file?require('node:url').pathToFileURL(tab.file).href:null,
        openedAt:tab.openedAt||null,lastTouchedAt:tab.lastTouchedAt||null,...(projects?{lastActivityAt:tab.lastActivityAt||null}:{}),hidden:tab.hidden===true,persist:tab.persist===true,
        ...(tab.workspaceId?{workspaceId:tab.workspaceId}:{}),...(tab.hostId?{hostId:tab.hostId}:{}),...(tab.terminal?.id?{terminalId:tab.terminal.id}:{}),...(tab.runId||tab.type==='run'?{chatId:tab.runId||tab.id}:{}),...(tab.favicon?{favicon:tab.favicon}:{})
      }));
      for(const record of records)if(record.type==='browser'){const tab=browser.windowTabs().find(tab=>tab.id===record.browserId);if(tab){const info=browser.state(tab);Object.assign(record,{id:record.id===record.runtimeId?tab.thumbnailId||record.id:record.id,url:require('./browser/browser-history.cjs').safeHistoryURL(info.url,service.origin)||record.url,loaded:info.loaded,profileId:info.profileId,persist:info.persist,shared:info.shared,developerShared:info.developerShared===true,pid:info.pid||null,openedAt:info.openedAt,lastTouchedAt:info.lastTouchedAt,...(projects?{lastActivityAt:info.lastActivityAt}:{}),favicon:info.favicon});}}
      const revision=require('node:crypto').createHash('sha256').update(JSON.stringify(records)).digest('hex');return records.map(record=>({...record,revision}));
    };
    service.tabInventory=()=>[...windows.contexts.values()].flatMap(ctx=>windows.run(ctx.id,()=>windowInventory().map(row=>({...row,logicalId:row.id,id:'view:'+ctx.id+':'+row.runtimeId,windowId:ctx.id}))));
    const requestTabAction=(ctx,value)=>new Promise((resolve,reject)=>{
      const requestId=require('node:crypto').randomUUID();
      const timer=setTimeout(()=>{tabActions.delete(requestId);reject(new Error('The app view did not acknowledge this operation. Refresh the inventory before retrying.'));},10000);
      tabActions.set(requestId,{resolve,reject,timer,windowId:ctx.id});
      ctx.window.webContents.send('proteus:tab-management',{...value,requestId});
    });
    const terminalSearchViews=()=>{
      const current=windows.current(),ordered=[...new Set([current,...windows.contexts.values()])];
      const views=new Map();
      for(const ctx of ordered){
        if(!ctx||ctx.closing||ctx.window.isDestroyed())continue;
        const saved=windows.run(ctx.id,()=>workspaceSession.get());
        const tabs=new Map((saved?.tabs||[]).map(tab=>[tab.id,tab]));
        for(const tab of [...(saved?.tabs||[]),...(saved?.team?.tabs||[])]){
          const id=tab.terminal?.id;
          if(tab.type!=='terminal'||!id||tab.hostId||tab.navigationClosed||views.has(id))continue;
          const seen=new Set([tab.id]);
          let parent=tabs.get(tab.parentId);
          while(parent&&!parent.navigationClosed&&!seen.has(parent.id)){seen.add(parent.id);parent=tabs.get(parent.parentId);}
          if(!parent)views.set(id,{ctx,tab});
        }
      }
      return views;
    };
    const openingTerminalResults=new Map();
    service.remoteTerminal=(action,args,authorize)=>{
      const result=remoteTerminals(terminals,action,args,()=>{
        if(closing||service.engine.updateBarrier)throw Error('Wait for the owning desktop to finish updating.');
        authorize();
      });
      if(action==='options'){
        const views=terminalSearchViews();
        for(const session of result.sessions)session.title=views.get(session.id)?.tab.customTitle||session.name;
      }
      return result;
    };
    windows.handle('proteus:terminal',async(event,value)=>{
      trusted(event);
      if(event.senderFrame.parent!==null||event.senderFrame.routingId!==window.webContents.mainFrame.routingId||event.senderFrame.processId!==window.webContents.mainFrame.processId||closing)throw Error('Terminal access is unavailable.');
      if(value?.action==='claude-setup'){
        // D02-09: a user-only shell with commands supplied by Proteus. The renderer
        // receives only the session ID; completion is verified by the owner.
        if(!service.claudeSetupTask)throw Error('Claude setup-token sign-in is unavailable on this computer.');
        if([...terminals.sessions.values()].some(item=>item.private&&item.status==='running'))throw Error('Finish or close the open Claude setup shell first.');
        return terminals.createPrivate(await service.claudeSetupTask());
      }
      if(value?.action==='private-exit')return terminals.waitForPrivate(value.id);
      if(value?.action==='search'){
        const views=terminalSearchViews();
        return [...terminals.sessions.values()].filter(session=>session.status==='running').map(record=>{
          const session=terminals.info(record), view=views.get(session.id);
          return {id:session.id,name:session.name,title:view?.tab.customTitle||view?.tab.label||view?.tab.title||session.name,cwd:session.cwd,createdAt:session.createdAt};
        });
      }
      if(value?.action==='open-search-result'){
        if(openingTerminalResults.has(value.id))return openingTerminalResults.get(value.id);
        const session=terminals.sessions.get(value.id);
        if(session?.status!=='running')throw Error('This terminal is no longer running.');
        const view=terminalSearchViews().get(value.id), target=view?.ctx||windows.current();
        const result=requestTabAction(target,{action:'select-terminal',runtimeId:view?.tab.id,session:terminals.info(session)}).then(answer=>{
          if(!target.window.isDestroyed())windows.run(target.id,showWindow);
          return answer;
        });
        openingTerminalResults.set(value.id,result);
        try{return await result;}finally{openingTerminalResults.delete(value.id);}
      }
      if(['transcript-save','transcript-list','transcript-read'].includes(value?.action)){
        const catalog=projects.read();
        const resolveProject=id=>{
          const seen=new Set();
          while(catalog.projectRedirects?.[id]&&!seen.has(id)){seen.add(id);id=catalog.projectRedirects[id].projectId;}
          return id;
        };
        if(!value.projectId)throw Error('Choose a project for the transcript.');
        const project=projects.projectFor({projectId:value.projectId});
        if(value.action==='transcript-save')return terminals.saveTranscript(value.id,{projectId:project.id,title:value.title});
        if(value.action==='transcript-list')return terminals.transcripts.list(project.id,resolveProject);
        return terminals.transcripts.read(project.id,value.id,value.offset,resolveProject);
      }
      return terminals.handle(value);
    });
    const windowRuntime=async value=>{
      // Validated owner navigation metadata lets the first placement succeed in
      // windows whose project catalog has not caught up yet. This supplies no
      // execution roots or permission grants.
      if(value.destination?.scope==='project'&&projects&&(value.action==='move'||value.action==='shell-action'&&value.operation==='move')){const project=projects.projectFor({projectId:value.destination.id}),workspace=service.context.scope(project.workspaceId),catalog=projects.read();value={...value,navigationCatalog:{revision:catalog.revision,projects:catalog.projects,defaultProjectIds:catalog.defaultProjectIds},destination:{...value.destination,project:{id:project.id,name:project.name,workspaceId:project.workspaceId},workspace:{id:workspace.id,name:workspace.name}}};}
      if(value.action==='shell-action'){
        if(['load','unload'].includes(value.operation)){if(value.tab.type!=='browser')throw new Error('Load/unload applies to browser pages.');const tab=browser.get(value.tab.browserId||value.tab.runtimeId||value.tab.id);return value.operation==='unload'?browser.unload(tab.id):browser.reload(tab.id,true,{background:true});}
        if(value.operation==='move'&&value.tab.type==='browser'){const native=browser.windowTabs().find(tab=>tab.id===(value.tab.browserId||value.tab.runtimeId));if(native)await browser.command({action:'transfer',id:native.id,group:value.destination.scope==='team'?'team':'main',parentId:value.destination.scope==='project'?'project:local:'+value.destination.id:value.destination.scope==='workspace'?'workspace:local:'+value.destination.id:['chat','shell'].includes(value.destination.scope)?value.destination.id:null});}
        if(value.operation==='reorder'&&Array.isArray(value.ids)){const rows=service.tabInventory();value={...value,ids:value.ids.map(id=>rows.find(tab=>tab.id===id)?.runtimeId||id)};}
        return requestTabAction(windows.current(),value);
      }
      if(['chat-moved','chat-project-moved'].includes(value.action)){if(!window.isDestroyed())window.webContents.send('proteus:tab-management',value);return;}
      if(value.action==='workspace-deleted'){if(!window.isDestroyed())window.webContents.send('proteus:tab-management',value);return;}
      const saved=workspaceSession.get(),descriptor=value.tab;
      if(!descriptor)return;
      let sourceFile;if(descriptor.type==='document'){try{sourceFile=JSON.parse(require('node:fs').readFileSync(service.contentTabs.sourcesFile,'utf8'))[descriptor.documentId]?.file;}catch{}}
      const savedTab=[...(saved?.tabs||[]),...(saved?.team?.tabs||[])].find(tab=>runtimeIdentity(tab,saved)===descriptor.id||descriptor.terminalId&&tab.terminal?.id===descriptor.terminalId||sourceFile&&tab.type==='markdown'&&tab.file===sourceFile);
      const browserTab=descriptor.type==='browser'&&browser.windowTabs().find(tab=>tab.id===descriptor.id||tab.id===savedTab?.browserId||tab.id===savedTab?.id);
      if(value.action==='prepare-move'){if(browserTab?.agentActions)throw new Error('Wait for the active browser operation to finish before moving this tab.');return {ready:true};}
      if(browserTab){
        if(value.action==='load'||value.action==='unload')return value.action==='unload'?browser.unload(browserTab.id):browser.reload(browserTab.id,true,{background:true});
        if(projects&&['hide','restore'].includes(value.action)){if(value.notifyOnly!==true)await browser.command({action:'visibility',id:browserTab.id,hidden:value.action==='hide'});}
        else if(value.action==='close')await browser.close(browserTab.id);
        else if(value.action==='persist')await browser.command({action:'persist',id:browserTab.id,enabled:value.enabled});
        else if(value.action==='move'){const parentId=value.destination.scope==='project'?'project:local:'+value.destination.id:value.destination.scope==='workspace'?'workspace:local:'+value.destination.id:value.destination.scope==='chat'?value.destination.id:null;await browser.command({action:'transfer',id:browserTab.id,group:value.destination.scope==='team'?'team':'main',parentId});}
      }
      if(projects&&value.nativeOnly===true&&['hide','restore'].includes(value.action))return {ready:true};
      if(value.action==='close'&&descriptor.type==='terminal'&&terminals.sessions.has(descriptor.terminalId))await terminals.close(descriptor.terminalId);
      if(!window.isDestroyed()){
        const requestId=require('node:crypto').randomUUID();
        await new Promise((resolve,reject)=>{const timer=setTimeout(()=>{tabActions.delete(requestId);reject(new Error('The app did not acknowledge the tab placement. Refresh its inventory.'));},10000);tabActions.set(requestId,{resolve,reject,timer,windowId:windows.current().id});window.webContents.send('proteus:tab-management',{...value,requestId,runtimeId:browserTab?.id||savedTab?.id});});
      }
    };
    service.tabRuntime=async value=>{
      const entries=[...windows.contexts.values()];
      if(['chat-moved','chat-project-moved','workspace-deleted'].includes(value.action)){for(const ctx of entries)await windows.run(ctx.id,()=>windowRuntime(value));return;}
      if(value.action==='shell-action'){
        const ctx=entries.find(ctx=>ctx.id===value.tab.windowId);if(!ctx)throw Error('The owning window was closed. Refresh the inventory.');
        return windows.run(ctx.id,()=>windowRuntime({...value,tab:{...value.tab,id:value.tab.logicalId||value.tab.id}}));
      }
      const matches=entries.filter(ctx=>windows.run(ctx.id,()=>windowInventory().some(row=>row.id===value.tab?.id||row.runtimeId===value.tab?.id)));
      let result;for(const ctx of matches){const answer=await windows.run(ctx.id,()=>windowRuntime(value));if(answer!==undefined)result=answer;}return result;
    };
    try{service.contentTabs.seedWorkspace(workspaceSession.get());}catch(error){service.activity.log('warning','tabs.restore-failed',error.message);}
    service.workspaceExplorer.trash=file=>shell.trashItem(file);
    const {readFilePreview}=await import('../src/services/workspaces/workspace-preview.js');
    const {mayContainBases}=await import('../src/services/workspaces/obsidian-base-preview.js');
    service.contentTabDocument = async value => {
      if(!['chat','workspace','project','main','team'].includes(value.scope)||!/^[a-f0-9]{64}$/.test(value.documentId||''))throw new Error('Choose a host-bound chat document.');
      if(value.scope==='chat')service.engine.getRun(value.id);else if(value.scope==='workspace')service.context.scope(value.id);else if(value.scope==='project')projects.projectFor({projectId:value.id});
      const file=service.contentTabs.documentSource(value.id,value.documentId,value.scope),descriptor=service.contentTabs.get(value.scope,value.id).tabs.find(tab=>tab.documentId===value.documentId);
      for(const root of service.workspaceFiles.roots().roots.filter(root=>root.available)){
        const relative=path.relative(root.path,file);
        if(!relative||relative.startsWith('..'+path.sep)||relative==='..'||path.isAbsolute(relative))continue;
        let document=value.metadataOnly===true?{file:service.workspaceFiles.resolve(root.id,relative).resolved}:readFilePreview(file,[root.path]);
        let binding;
        if(value.metadataOnly!==true&&mayContainBases(file,document.content)){
          try{binding=service.workspaceExplorer.reference({workspaceId:root.workspaceId,file});}catch{/* Single-document permission remains available. */}
          if(binding)document=await service.workspaceExplorer.documentPreview(binding);
        }
        return {...document,workspaceId:binding?.workspaceId||root.workspaceId,rootId:binding?.rootId||root.id,relativePath:binding?.file||relative.split(path.sep).join('/'),title:descriptor.title,mediaType:document.mediaType||descriptor.mediaType};
      }
      throw new Error('Document is outside a currently authorized workspace.');
    };
    const {chatResourcePlacement}=await import('../public/features/chats/chat-resource-placement.js');
    const {agentWindow}=require('./windows/agent-origin.cjs');
    const scheduledBrowserWindows=new Map();
    const agentWindowFor=(runId,explicitWindowId)=>{
      const run=service.engine.getRun(runId),destination=browserDestination(service,runId,undefined,{preview:!!projects});
      const scheduled=['scheduled','manual','schedule'].includes(run.trigger);
      const result=agentWindow({contexts:[...windows.contexts.values()],origin:run.turnOrigin,currentId:windows.current()?.id,runId,parentId:destination.parentId,explicitWindowId,scheduled,allocatedWindowId:scheduledBrowserWindows.get(runId)});
      if(scheduled)scheduledBrowserWindows.set(runId,result.id);
      return result;
    };
    browser.options.agentWindow=agentWindowFor;
    if(service.desktopControl)service.desktopControl.protectedContent=async pid=>{
      if(pid!==process.pid)return false;
      const {addressHistoryVisible}=require('./browser/browser-address-popup.cjs');
      for(const {window:target} of windows.contexts.values()){
        if(target.isDestroyed())continue;
        if(browser.nativeHistoryMenus?.has(target)||addressHistoryVisible(target))return true;
        try{
          const protectedSurface=await target.webContents.executeJavaScript(
            `!window.desktop||!!document.querySelector('[data-history-rows], .browser-home-inner [data-history-url], .browser-recents:not([hidden])')`);
          if(protectedSurface)return true;
        }catch{return true;}
      }
      return false;
    };
    service.agentHistory={engine:service.engine,history:service.browserHistory,profiles:service.browserProfiles,
      readTab:(_runId,id)=>{
        const tab=browser.tabs.get(id);
        if(!tab||tab.incognito||tab.closePromise||!browser.profileAvailable(tab))throw Error('Choose an available nonprivate browser tab.');
        return browser.withTabWindow(tab,()=>browser.state(tab,true));
      }};
    const openDesktopViewer=async (url,device,placement,disconnect)=>{
      const address=new URL(url), fields=[...address.searchParams];
      if(address.protocol!=='https:'||address.username||address.password||address.pathname!=='/proteus/enter'||address.hash||
         fields.length!==1||fields[0][0]!=='t'||!fields[0][1])throw Error('The Remote Desktop returned an invalid viewer address.');
      const title='Remote Desktop · '+device.name;
      const info=await browser.create(url,null,null,{...placement,remoteDesktopTitle:title,remoteDesktopOrigin:address.origin,remoteDesktopDeviceId:device.id,incognito:true,background:true,pendingCreation:true});
      const tab=browser.get(info.id);
      if(info.error){await browser.close(info.id);throw Error('The Remote Desktop viewer could not load.');}
      tab.remoteDesktopClose=disconnect;
      const viewer={...info,title};
      return {tab,viewer};
    };
    if(!desktopPreview&&service.getRemoteDesktopSettings)service.agentRemoteDesktop={engine:service.engine,
      identity:()=>service.life.api.identity(),settings:service.getRemoteDesktopSettings,
      placeViewer:async(run,device,url,disconnect)=>{
        if(!windows.contexts.size)await createAppWindow();
        const {id:windowId}=agentWindowFor(run.id);
        return windows.run(windowId,async()=>{
          const destination=browserDestination(service,run.id,undefined,{preview:!!projects});
          const placement=previewChatResourcePlacement(service,run,windows.current().session?.get());
          const {tab,viewer:info}=await openDesktopViewer(url,device,{...destination,associationChatId:run.id},disconnect);
          browser.actions.send({type:'background-tab',info,afterId:placement.afterId,created:true});
          tab.pendingCreation=false;
          browser.changed();
          return {tabId:info.id,windowId,destination:info.destination};
        });
      }};
    service.windowForChat=runId=>windows.contexts.get(agentWindowFor(runId).id);
    service.agentTabInventory=runId=>{const target=agentWindowFor(runId);return {window:target,tabs:service.tabInventory().filter(tab=>tab.windowId===target.id)};};
    service.chatResourcePlacement=run=>{const ctx=service.windowForChat(run.id),saved=ctx?.session.get();return {...(projects?previewChatResourcePlacement(service,run,saved):chatResourcePlacement(run.id,saved,{workspaceId:Object.hasOwn(run,'workspaceId')?run.workspaceId:run.schedule.context?.workspaceId})),windowId:ctx?.id};};
    service.onDocumentOpened=value=>{const ctx=windows.contexts.get(value.placement?.windowId)||service.windowForChat(value.runId);if(ctx&&!ctx.window.isDestroyed())ctx.window.webContents.send('proteus:open-document',value);};
    service.engine.releaseBrowser=runId=>browser.releaseRun(runId).catch(()=>{}).finally(()=>scheduledBrowserWindows.delete(runId));
    const sampleProcesses=createProcessSampler();
    service.resources={
      list:async()=>{
        const [psOutput,tmuxState]=await Promise.all([sampleProcesses(),terminals.tmux.statusAsync()]);
        const privatePids=new Set(browser.list().filter(info=>info.incognito).map(info=>info.pid));
        const tabs=browser.list().filter(info=>!info.incognito).map(({id,title,url,group,loaded,pid,error,persist})=>({id,title,url,group,loaded,pid,error,persist,logicalId:browser.tabs.get(id)?.thumbnailId||id,canUnload:loaded&&!persist,canClose:true,windowId:browser.tabs.get(id)?.windowId}));
        for(const row of service.contentTabs.list({type:'browser'}))if(!tabs.some(tab=>tab.id===row.id||tab.logicalId===row.id))tabs.push({...row,loaded:false,canUnload:false,canClose:true,canonical:true});
        for(const ctx of windows.contexts.values()){
          let descriptors=[];try{const saved=ctx.session?.get();descriptors=[...(saved?.tabs||[]),...(saved?.team?.tabs||[])];}catch{}
          const rendererPid=!ctx.window.isDestroyed()&&!ctx.window.webContents.isDestroyed()?ctx.window.webContents.getOSProcessId():null;
          for(const tab of descriptors)if(tab.type!=='browser')tabs.push({id:'view:'+ctx.id+':'+tab.id,runtimeId:tab.id,windowId:ctx.id,title:tab.label,group:tab.type,loaded:!!rendererPid,pid:rendererPid,sharedProcess:true,canUnload:false,canClose:!['overview','home','engine','team','terminal','workspace'].includes(tab.type)});
        }
        const processes=app.getAppMetrics().filter(p=>!privatePids.has(p.pid)).map(p=>({pid:p.pid,type:p.type,name:p.name||p.serviceName||p.type,cpuPercent:p.cpu.percentCPUUsage,memoryBytes:(p.memory.workingSetSize||0)*1024,tabIds:tabs.filter(t=>t.pid===p.pid).map(t=>t.id)}));
        const terminalPids=new Set([...terminals.sessions.values()].map(record=>record.child?.pid).filter(Number.isSafeInteger));
        const children=trackedChildren(process.pid,new Set([...processes.map(item=>item.pid),...privatePids]),psOutput);
        for(const child of children)if(terminalPids.has(child.pid)){child.type='terminal';child.name='Terminal process';}
        processes.push(...children);
        const knownPids=new Set(processes.map(item=>item.pid));
        const persistent=trackedPids(tmuxState.managedPids,knownPids,psOutput);
        processes.push(...persistent);
        return {supported:true,processes,tabs,totals:resourceTotals(processes),scope:'Proteus Electron, tracked child processes, and tagged persistent tmux sessions',observedAt:new Date().toISOString()};
      },
      action:async value=>{
        if(!['unload','close'].includes(value.action)||typeof value.tabId!=='string')throw new Error('Choose Close or Unload for a tab.');
        const canonical=service.contentTabs.list({type:'browser'}).find(row=>row.id===value.tabId);
        if(canonical&&(value.action==='close'||!browser.tabs.has(value.tabId))){if(value.action==='unload')throw Error('This logical tab has no loaded page.');await service.tabManagement.handle({action:'close',scope:canonical.scope,id:canonical.scopeId,tabId:canonical.id,expectedRevision:canonical.revision});}
        else if(browser.tabs.has(value.tabId)){if(browser.get(value.tabId).incognito)throw Error('Tab not found.');if(value.action==='unload')await browser.unload(value.tabId);else await browser.close(value.tabId);}
        else {const row=service.tabInventory().find(tab=>tab.id===value.tabId);if(!row)throw new Error('Tab not found.');if(!row.manageable)throw new Error('This permanent application surface stays open.');if(row.type==='terminal')throw new Error('Close terminal sessions from their terminal tab.');if(value.action==='unload')throw new Error('This tool shares the app renderer. Close its view to release its data; its execution stays on the host.');windows.contexts.get(row.windowId).window.webContents.send('proteus:close-tool',row.runtimeId);}
        return service.resources.list();
      }
    };
    const resetNotificationDelivery=()=>{
      for(const notice of notices.values())notice.clearAttention();
      windows.broadcast('proteus:notification-reset');
    };
    powerMonitor.on('suspend',resetNotificationDelivery);
    powerMonitor.on('resume',resetNotificationDelivery);
    service.activity.on('notification',item=>{
      const now=Date.now();
      if(notificationDeadline(item,now)<=now)return;
      const focused=[...windows.contexts.values()].find(ctx=>!ctx.closing&&(ctx.window.isFocused()||notificationPanels.get(ctx.window)?.focused?.()));
      if(focused)focused.window.webContents.send('proteus:notification-live',activityAttentionItem(item));
      if(item.type==='instant-message')return; // The verified IM notifier owns its system alert.
      const preferences=service.activity.data.preferences;
      if(!preferences.systemEnabled||preferences[item.type]===false||!Notification.isSupported())return;
      const notification=new Notification({title:item.title,body:item.body,silent:item.sound===false});
      notification.on('click',()=>{
        if(item.browserIssue){try{openBrowserNotification(item);}catch{showWindow();}return;}
        const ctx=service.windowForChat(item.runId||item.chatId)||windows.current();
        if(ctx)windows.run(ctx.id,()=>{showWindow();ctx.window.webContents.send('proteus:notification-open',item);});else showWindow();
      });
      notification.show();
    });
    const instantMessageNotifier=require('./features/notifications/instant-messages.cjs').createInstantMessageNotifier({
      identity:()=>service.life.api.identity(),preferences:()=>service.activity.data.preferences,Notification,
      read:(detail,identity)=>service.life.api.instantMessages('messages.list',{conversationId:detail.conversationId,...(detail.parentId?{parentId:detail.parentId}:{})},identity),
      record:detail=>{service.activity.instantMessage(detail);service.notify();},
      open:detail=>{const ctx=[...windows.contexts.values()].find(item=>!item.closing&&!item.window.isDestroyed());if(ctx)windows.run(ctx.id,()=>{showWindow();ctx.window.webContents.send('proteus:instant-message-open',detail);});}
    });
    windows.handle('proteus:instant-message-notification',(event,detail)=>{trusted(event);if(event.senderFrame!==window.webContents.mainFrame||closing)throw Error('Use the application window.');return instantMessageNotifier(detail);});
    windows.handle('proteus:keyboard-edit-context-menu',event=>{trusted(event);const ctx=windows.current();if(closing||!ctx||event.senderFrame!==ctx.window.webContents.mainFrame)throw Error('Use the application window.');return require('./browser/browser-page-menu.cjs').openKeyboardEditContextMenu({parent:ctx.window,contents:ctx.window.webContents,palette:errorPalette()});});
    const instantMessageRelay=require('./features/notifications/instant-message-relay.cjs').createInstantMessageRelay({
      identity:()=>service.life.api.identity(),ticket:identity=>service.life.api.instantMessages('relay.ticket',{},identity),
      send:(id,value)=>{const ctx=windows.contexts.get(id);if(ctx&&!ctx.window.isDestroyed())ctx.window.webContents.send('proteus:instant-message-relay-event',value);}
    });
    const instantMessageRelayWindows=new WeakSet();
    windows.handle('proteus:instant-message-relay',(event,value)=>{trusted(event);if(event.senderFrame!==window.webContents.mainFrame||closing||!value||Object.keys(value).some(key=>!['action','channelId'].includes(key)))throw Error('Use the application window.');const ctx=windows.current();if(value.action==='start'){if(!instantMessageRelayWindows.has(ctx.window)){instantMessageRelayWindows.add(ctx.window);ctx.window.once('closed',()=>instantMessageRelay.closeWindow(ctx.id));}return instantMessageRelay.start(ctx.id,value.channelId);}if(value.action==='stop')return instantMessageRelay.stop(ctx.id,value.channelId);throw Error('Choose a messaging relay action.');});

    windows.handle('proteus:workspace-session', async (event, value) => { trusted(event); if(value?.action==='reconcile-peer-projects'&&!closing){const hostId=value.hostId;if(!/^[a-f0-9-]{36}$/i.test(hostId||''))throw new Error('Choose a paired computer.');const catalog=await peers.request(hostId,'projects.get',{});const prefix='project:'+hostId+':';const current=workspaceSession.get();if(current)workspaceSession.save(remapPreviewProjectSession(current,catalog,{hostId}));browser.reparentPreviewProjects(placement=>{if(!placement.parentId?.startsWith(prefix))return placement;return remapPreviewBrowserPlacement(placement,catalog,{hostId});});return {catalog};} if(value?.action==='get'){const saved=workspaceSession.get(),recovery=windows.current().recovery;return saved?{...saved,rendererRecovery:recovery?.restoring===true,recoveryGeneration:recovery?.generation||0}:saved;}if(value?.action==='restore-status'){const stages=['state','session','inventory','child','team','unknown'],outcomes=['failed','partial','recovered'],count=item=>Number.isSafeInteger(item)&&item>=0?Math.min(item,100000):undefined;if(!outcomes.includes(value.outcome))return;service.activity.log(value.outcome==='recovered'?'info':'warning','desktop.window-restore','Window tab restoration',{windowId:windows.current().id,outcome:value.outcome,...(stages.includes(value.stage)?{stage:value.stage}:{}),attempts:count(value.attempts),failed:count(value.failed),total:count(value.total)});return;}if(value?.action==='ready'){const ctx=windows.current();const recovered=ctx.recovery?.ready(value.generation)===true;if(recovered){ctx.externalURLReady=true;void externalURLs.drain();}return recovered;} if(value?.action==='save'&&(!closing||windows.current()?.checkpointing)){const saved=service.performanceDiagnostics.measureSync('desktop.session.save',()=>workspaceSession.save(value.session));service.contentTabs.seedWorkspace(saved);return;} });
    const viewPositions=new (require('./windows/view-positions.cjs').ViewPositions)(service.home);
    windows.handle('proteus:view-positions',(event,value)=>{trusted(event);const prefix='window:'+windows.current().id+':';if(value?.action==='get')return viewPositions.get().flatMap(([key,position])=>key.startsWith(prefix)?[[key.slice(prefix.length),position]]:windows.current().id==='main'&&!key.startsWith('window:')?[[key,position]]:[]);if(value?.action==='set')return viewPositions.set(prefix+value.key,value.position);throw Error('Choose a reading-position action.');});
    const pendingThumbnails=new Map();
    windows.handle('proteus:thumbnails',async(event,value)=>{
      trusted(event);if(event.senderFrame!==event.sender.mainFrame)throw Error('Use the app window for thumbnails.');
      const cache=browser.thumbnails;if(!cache)return [];
      if(value?.action==='get'){if(!Array.isArray(value.keys)||value.keys.length>200||value.keys.some(key=>typeof key!=='string'||!(/^(chat|resource):/.test(key))||key.length>1024))throw Error('Choose bounded tab thumbnails.');return value.keys.map(key=>({key,...cache.get(key)}));}
      for(const [token,row] of pendingThumbnails)if(row.expires<Date.now())pendingThumbnails.delete(token);
      if(value?.action==='commit'){const row=pendingThumbnails.get(value.token);if(!row||row.sender!==event.sender.id)throw Error('Thumbnail capture expired.');pendingThumbnails.delete(value.token);return cache.set(row.key,row.bytes);}
      if(value?.action==='capture'){
        if(typeof value.key!=='string'||!(/^(chat|resource):/.test(value.key))||value.key.length>1024||pendingThumbnails.size>=4)throw Error('Choose a bounded tab capture.');
        const rect=value.bounds,bounds=window.getContentBounds();if(!rect||!['x','y','width','height'].every(key=>Number.isFinite(rect[key])&&rect[key]>=0)||rect.width<24||rect.height<24||rect.x+rect.width>bounds.width+1||rect.y+rect.height>bounds.height+1)throw Error('The chat viewport changed.');
        const image=await event.sender.capturePage(Object.fromEntries(Object.entries(rect).map(([key,value])=>[key,Math.round(value)])));if(image.isEmpty())return null;
        const token=require('node:crypto').randomUUID();pendingThumbnails.set(token,{key:value.key,bytes:image.resize({width:360}).toJPEG(65),sender:event.sender.id,expires:Date.now()+30000});return {token};
      }
      throw Error('Choose a thumbnail action.');
    });
    windows.handle('proteus:open-path', async (event, file) => {
      trusted(event);
      const settings = service.settings.get();
      const roots = [service.home, ...(service.omi && require('node:fs').existsSync(service.omi.getSettings().pipelineRoot) ? [service.omi.getSettings().pipelineRoot] : []), ...service.context.roots(), ...service.context.config().documents.map(doc => path.dirname(doc.path)), ...service.engine.listRuns().flatMap(run => [run.nativeSessionPath, ...(run.providerSessionId && run.schedule.provider==='copilot' ? [path.join(run.providerHome || process.env.COPILOT_HOME || require('node:os').homedir()+'/.copilot', 'session-state', run.providerSessionId)] : [])]).filter(Boolean), settings.workspace.cwd, ...settings.workspace.additionalDirectories, ...service.engine.schedules.list().filter(s => !s.error).flatMap(s => [s.workspace.cwd, ...s.workspace.additionalDirectories])];
      if (typeof file !== 'string' || !isWithin(file, roots)) throw new Error('Path is outside the configured workspaces.');
      const error = await shell.openPath(file); if (error) throw new Error(error);
    });
    windows.handle('proteus:credentials', async (event, value) => {
      trusted(event);
      if (value.action === 'get') return credentials.get();
      if (value.action === 'save') return credentials.save(value.config, value.expectedRevision);
      if (['status', 'unlock', 'lock'].includes(value.action)) return credentials.operation(value.providerId, value.action, value.password);
      if (value.action === 'fill') return browser.fillLogin(value.tabId, value.bindingId, credentials);
      throw new Error('Unknown credential action.');
    });
    windows.handle('proteus:copy-text', (event, text) => { trusted(event); if (typeof text !== 'string' || text.length > 1_000_000) throw new Error('Invalid clipboard text.'); clipboard.writeText(text); });
    windows.handle('proteus:choose-paths', async (event, options) => {
      trusted(event); const folder = options.kind === 'folder';
      const result = await dialog.showOpenDialog(windows.current().window, { properties: [...(options.kind==='update-candidate'?['openFile','openDirectory','treatPackageAsDirectory']:[folder?'openDirectory':'openFile']), ...(options.multiple ? ['multiSelections'] : [])], ...(folder||options.kind==='update-candidate' ? {} : { filters: [{ name: options.kind === 'workspace' ? 'VS Code workspace' : options.kind === 'update-release' ? 'Signed Proteus release' : options.kind === 'life-profile' ? 'Private database profile' : options.kind === 'life-backup' ? 'Private SQL backup' : 'Markdown', extensions: options.kind === 'workspace' ? ['code-workspace'] : ['life-profile','update-release'].includes(options.kind) ? ['json'] : options.kind === 'life-backup' ? ['sql'] : ['md'] }] }) });
      return result.canceled ? [] : result.filePaths;
    });
    windows.handle('proteus:browser', async (event, value) => {
      trusted(event);
      if(event.senderFrame !== window.webContents.mainFrame)throw new Error('Browser access is unavailable from this document.');
      // Checkpointing can finish a renderer paint after quit begins. Its surface
      // cleanup is already superseded by owner shutdown; never dispatch it or
      // turn it into another error notification. All other commands stay closed.
      if(closing){if(value?.action==='hide'||value?.action==='overlay')return;throw new Error('Browser access is unavailable from this document.');}
      if(value?.action==='remote-desktop-disconnect'){
        const tab=browser.get(value.id);
        if(!tab.remoteDesktopOrigin||!browser.ownsWindow(tab))throw Error('Choose a Remote Desktop session in this window.');
        await browser.close(tab.id,{waitForRemoteDesktop:true});
        return {closed:true};
      }
      if(value?.action==='remote-desktop-open'){
        if(!service.getRemoteDesktopSettings)throw Error('Live Remote Desktop is unavailable in this window.');
        const id=value.id;
        if(id!==undefined&&(!/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(id)||browser.tabs.has(id)))throw Error('The Remote Desktop tab changed. Open the picker again.');
        const broker=await service.getRemoteDesktopSettings(), identity=value.identity;
        const {devices}=await broker.handle({action:'viewable',identity});
        const device=devices.find(item=>item.id===value.deviceId);
        if(!device)throw Error('Choose a computer shared with this Life account.');
        const session=await broker.handle({action:'connect',identity,deviceId:device.id,client:'Proteus desktop'});
        const disconnect=()=>broker.handle({action:'disconnect',identity,sessionId:session.id});
        try{
          const {tab,viewer}=await openDesktopViewer(session.url,device,{id,parentId:value.parentId,explicitParent:true},disconnect);
          tab.pendingCreation=false;
          browser.changed();
          return {info:viewer,attended:session.attended};
        }catch(error){
          await disconnect().catch(()=>{});
          throw error;
        }
      }
      return browser.command(value);
    });
    windows.handle('proteus:standup-popout', async (event, width) => {
      trusted(event);
      if (standupWindow && !standupWindow.isDestroyed()) { standupWindow.show(); standupWindow.focus(); return; }
      const area = screen.getDisplayMatching(window.getBounds()).workArea;
      standupWindow = new BrowserWindow({ x: area.x, y: area.y, width: Math.round(Math.max(180, Math.min(320, Number(width) || 230))), height: area.height,
        title: 'Proteus Standup', frame: false, alwaysOnTop: true, minimizable: false, fullscreenable: false, minWidth: 180, minHeight: 300, backgroundColor: '#19201e',
        webPreferences: { preload: path.join(__dirname, 'features/standup/standup-preload.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: true } });
      standupWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
      standupWindow.webContents.on('will-navigate', event => event.preventDefault());
      standupWindow.on('closed', () => { standupWindow = null; });
      await standupWindow.loadFile(path.join(__dirname, 'features/standup/standup.html'));
    });
    const trustedStandup = event => { if (!standupWindow || event.sender !== standupWindow.webContents || event.senderFrame !== standupWindow.webContents.mainFrame) throw new Error('Untrusted standup renderer.'); };
    ipcMain.handle('proteus:standup-current', event => { trustedStandup(event); return service.standup.get().current; });
    ipcMain.handle('proteus:standup-close', event => { trustedStandup(event); standupWindow.close(); });
    const configureWindow=ctx=>{
      const target=ctx.window,id=ctx.id;
      swipeInput.watchWindow(target,windows.bind(id,() => {
        const tab = browser.tabs.get(browser.active);
        return !tab?.videoPopout && tab?.view?.getVisible() ? tab.view.webContents : null;
      }));
      configureWindowChrome(target);
      ctx.recovery=new RendererRecovery(target,{url:service.url,closing:()=>closing||ctx.closing===true,prepare:windows.bind(id,()=>{
        ctx.externalURLReady=false;browser.invalidateRendererSelection();void ctx.preview.hide().catch(()=>{});
        for(const [key,pending]of tabActions)if(pending.windowId===id){clearTimeout(pending.timer);tabActions.delete(key);pending.reject(Error('The window renderer restarted. Refresh the owner inventory before retrying; the action was not replayed.'));}
      }),log:detail=>{
        service.performanceDiagnostics.sampleMemory();
        service.activity.log(detail.reason==='recovered'?'info':'warning','desktop.renderer-recovery','Window renderer recovery',{windowId:id,...detail});
      }});
      if(desktopPreview)target.on('page-title-updated',event=>{event.preventDefault();target.setTitle(desktopPreview.name);});
      const closeOverlay=require('./windows/renderer-overlay.cjs').installRendererOverlay(target);
      target.webContents.on('context-menu',(event,params)=>{
        if(!params.isEditable)return;
        event.preventDefault();
        const contents=target.webContents;
        void (async()=>{
          const items=editContextItems(contents,params);
          const hit=params.formControlType!=='input-password'&&params.frame&&params.frame.parent===null ? await captureMenuText(contents,params.x,params.y,params.frame) : null;
          if(target.isDestroyed()||contents.isDestroyed())return;
          if(hit){const {lookupLabel}=await lookup;items.unshift({label:lookupLabel(hit.text).replaceAll('&','&&'),click:()=>contents.send('proteus:browser-action',{type:'lookup-renderer',text:hit.text})},{type:'separator'});}
          const zoom=contents.getZoomFactor();
          await require('./browser/browser-page-menu.cjs').openContentsContextMenu({parent:target,contents,
            frame:params.frame,template:items,flags:params.editFlags,x:params.x*zoom,y:params.y*zoom,palette:errorPalette()});
        })().catch(error=>{if(!contents.isDestroyed())contents.send('proteus:browser-action',{type:'error',message:error.message});});
      });
      target.webContents.on('will-navigate',(event,url)=>{if(new URL(url).origin!==service.origin)event.preventDefault();});
      target.webContents.on('did-start-navigation',windows.bind(id,details=>{if(details.isMainFrame&&!details.isSameDocument){closeOverlay();closeRendererPanel(target);ctx.externalURLReady=false;browser.invalidateRendererSelection();}}));
      target.webContents.on('did-finish-load',windows.bind(id,()=>{if(chatLink){target.webContents.send('proteus:open-chat-link',chatLink);chatLink=null;}}));
      target.webContents.on('before-input-event',windows.bind(id,(event,input)=>{
        if(input.type!=='keyDown'||!(input.meta||input.control)||input.shift||input.alt)return;
        const key=String(input.key).toLowerCase();
        if(key==='p'){event.preventDefault();target.webContents.send('proteus:browser-action',{type:'universal-search'});}
        else if(key==='w'){event.preventDefault();closeCurrentTab();}
        else if(key==='n'){event.preventDefault();void createAppWindow();}
        else if(key==='t'){event.preventDefault();browser.requestNewTab();}
      }));
      target.on('resize',()=>target.webContents.send('proteus:browser-resize'));
      target.on('close',event=>{
        if(closing||ctx.finishedClose)return;event.preventDefault();if(ctx.closing)return;ctx.closing=true;
        void windows.run(id,async()=>{if(windowLayouts){await checkpointWindow(ctx);captureWindow(ctx,'closed');}target.webContents.send('proteus:shutdown');await ctx.preview.hide();await browser.closeWindow(id);windows.forget(id);ctx.finishedClose=true;notices.delete(id);target.destroy();}).catch(error=>{ctx.closing=false;console.error('Window close: '+error.message);target.webContents.send('proteus:browser-action',{type:'error',message:error.message});});
      });
    };
    createAppWindow=async(record={id:require('node:crypto').randomUUID()})=>{
      if(closing)throw Error('Proteus is shutting down.');
      const target=makeWindow(record),ctx=windows.attach(target,record.id,record);browser.addWindow(target,record.id);ctx.session=makeSession(record.id);ctx.preview=new ArtifactPreview(target);configureWindow(ctx);
      await target.loadURL(service.url).catch(()=>ctx.recovery.failed('initial-load-failed'));if(record.maximized)target.maximize();return target;
    };
    configureWindow(windows.contexts.get(firstRecord.id));
    const projectRouter=new (require('./link-routing/controller.cjs').LinkRouter)({service,windows,browser,createWindow:()=>createAppWindow(),app,preview:!!desktopPreview});
    browser.options.openLinkInProject=(url,profileId)=>projectRouter.route(url,{chooseProject:true,profileId});
    if(process.platform==='darwin'){
      linkRouter=projectRouter;
      windows.handle('proteus:link-routing',(event,value)=>{trusted(event);if(closing)throw Error('Proteus is shutting down.');return linkRouter.preferences(value);});
      windows.handle('proteus:project-activity',(event,value)=>{
        trusted(event);
        if(!closing&&event.senderFrame===window.webContents.mainFrame&&window.isFocused())linkRouter.store.recordProjectActivity(value);
      });
      browser.options.projectActivity=destination=>{
        if(destination?.type==='project')linkRouter.store.recordProjectActivity({hostId:destination.hostId,workspaceId:destination.workspaceId,projectId:destination.id});
      };
    }
    else app.once('will-quit',()=>projectRouter.close());
    service.updateUIHealth=async({requireSavedWindows=false}={})=>{
      const restored=[...windows.contexts.values()];
      if(!restored.length)return false;
      if(requireSavedWindows&&records.some(record=>!windows.contexts.has(record.id)))return false;
      for(const ctx of restored){
        if(!ctx.externalURLReady||ctx.window.isDestroyed()||ctx.window.webContents.isLoading())return false;
        if(!await ctx.window.webContents.executeJavaScript("!!(document.querySelector('#topbar-home')&&document.querySelector('#main')&&window.desktop)"))return false;
      }
      return restored.length===windows.contexts.size&&restored.every(ctx=>windows.contexts.get(ctx.id)===ctx&&ctx.externalURLReady);
    };
    service.windowCount=()=>[...windows.contexts.values()].filter(ctx=>!ctx.window.isDestroyed()&&!ctx.window.webContents.isLoading()).length;
    service.browserUpdateActivity=()=>browserUpdateActivity(browser.tabs.values());
    service.updates=new Updates(service,{packaged:app.isPackaged&&!desktopPreview,installation,freshHome,browserHome:app.getPath('userData'),quit:()=>app.quit(),endTerminals:ids=>terminals.endUpdateTerminals(ids),blockers:()=>terminals.updateBlockers({details:true}).concat(browserUpdateBlockers(service.browserUpdateActivity()))});
    service.onUpdateResumed=runId=>{const ctx=service.windowForChat(runId);if(ctx)windows.run(ctx.id,()=>{showWindow();ctx.window.webContents.send('proteus:notification-open',{runId});});};
    const mac = process.platform === 'darwin';
    const icon = nativeImage.createFromPath(path.join(__dirname, mac ? 'trayTemplate.png' : 'icon.png')).resize({ width: mac ? 18 : 24, height: mac ? 18 : 24 });
    if (mac) icon.setTemplateImage(true);
    const remoteDesktopItems=()=>{
      const agent=service.remoteDesktopAgent;
      if(!agent||(!agent.installed()&&agent.state==='stopped'))return [];
      const running=['running','starting','restarting'].includes(agent.state);
      const act=action=>()=>void Promise.resolve(agent[action]()).catch(error=>dialog.showErrorBox('Remote Desktop',error.message));
      return [{type:'separator'},{label:'Remote Desktop: '+({running:'Running',starting:'Starting',restarting:'Restarting'}[agent.state]||'Stopped'),enabled:false},
        ...(running?[{label:'Restart Remote Desktop',click:act('restart')},{label:'Stop Remote Desktop',click:act('stop')}]:[{label:'Start Remote Desktop',click:act('start')}])];
    };
    const hostMenuTemplate = [
      { label: 'Open '+(desktopPreview?.name||'Proteus'), click: showWindow },
      { label: 'Connections…', click: () => { showWindow(); window.webContents.send('proteus:remote'); } },
      { id:'keep-screen-awake', label:'Keep Screen Awake', type:'checkbox', checked:keepAwake.enabled, click:item=>{
        try { keepAwake.setEnabled(item.checked); }
        catch(error) { dialog.showErrorBox('Keep Screen Awake unavailable', error.message); }
        item.checked=keepAwake.enabled;
        tray?.setContextMenu(hostMenu);
        tray?.setToolTip(keepAwake.enabled?'Proteus — keeping screen awake':desktopPreview?'Proteus Design Preview — synthetic data':'Proteus — schedules and chats');
      } },
      ...(regionCapture?[{type:'separator'},{label:'Capture screen selection',click:()=>void regionCapture.capture()},
        ...(!regionCapture.registered?[{label:'Command+Shift+E unavailable',enabled:false}]:[])]:[]),
      {id:'remote-desktop-placeholder',visible:false,label:'Remote Desktop'},
      { type: 'separator' },
      { label: closeToTray(process.platform) ? 'Closing a window keeps the host running' : 'Closing the window minimizes; the host keeps running', enabled: false },
      { label: 'Quit Proteus and stop runs', click: () => app.quit() }
    ];
    const buildHostMenu=()=>{const index=hostMenuTemplate.findIndex(item=>item.id==='remote-desktop-placeholder');return Menu.buildFromTemplate([...hostMenuTemplate.slice(0,index),...remoteDesktopItems(),...hostMenuTemplate.slice(index+1)]);};
    hostMenu=buildHostMenu();
    service.remoteDesktopAgent?.on('change',()=>{hostMenu=buildHostMenu();tray?.setContextMenu(hostMenu);});
    if(mac&&service.remoteDesktopAgent){
      // These checks describe Proteus. A separate MeshAgent capture process can have its own grant.
      const agent=service.remoteDesktopAgent;
      agent.permissions=()=>({screen:systemPreferences.getMediaAccessStatus('screen'),accessibility:systemPreferences.isTrustedAccessibilityClient(false)});
      agent.openSettings=async kind=>{
        if(kind==='screen'&&systemPreferences.getMediaAccessStatus('screen')==='not-determined'){
          // Registers this signed build in the Screen Recording list before opening it.
          await desktopCapturer.getSources({types:['screen'],thumbnailSize:{width:0,height:0},fetchWindowIcons:false}).catch(()=>{});
        }
        if(kind==='accessibility')systemPreferences.isTrustedAccessibilityClient(true);
        if(kind==='screen'&&agent.installed())shell.showItemInFolder(agent.binary);
        await shell.openExternal('x-apple.systempreferences:com.apple.preference.security?Privacy_'+(kind==='screen'?'ScreenCapture':'Accessibility'));
      };
    }
    try {
      tray = new Tray(icon); tray.setToolTip(desktopPreview?'Proteus Design Preview — synthetic data':'Proteus — schedules and chats');
      tray.setContextMenu(hostMenu);
      tray.on(process.platform === 'linux' ? 'click' : 'double-click', showWindow);
    } catch (error) { if (process.platform !== 'linux') throw error; console.warn('System tray unavailable:', error.message); }
    const menuWindow=action=>['linux','win32'].includes(process.platform)?(_item,target)=>{const ctx=[...windows.contexts.values()].find(ctx=>ctx.window===target)||windows.current();if(ctx)return windows.run(ctx.id,action);}:action;
    Menu.setApplicationMenu(Menu.buildFromTemplate([
      ...(process.platform==='darwin'?[{label:app.name,submenu:[{role:'about'},{type:'separator'},{role:'hide'},{role:'hideOthers'},{role:'unhide'},{type:'separator'},{role:'quit'}]}]:[]),
      {label:'File',submenu:[{label:'Search Proteus…',accelerator:'CommandOrControl+P',click:menuWindow(()=>windows.current()?.window.webContents.send('proteus:browser-action',{type:'universal-search'}))},{label:'New Window',accelerator:'CommandOrControl+N',click:()=>void createAppWindow()},{label:'New Tab',accelerator:'CommandOrControl+T',click:menuWindow(()=>browser.requestNewTab())},{type:'separator'},{label:'Close Window',accelerator:'CommandOrControl+Shift+W',click:menuWindow(()=>windows.current()?.window.close())},{label:'Close Tab',accelerator:'CommandOrControl+W',click:menuWindow(closeCurrentTab)},...(['linux','win32'].includes(process.platform)?[{type:'separator'},{label:'Connections…',click:menuWindow(()=>window.webContents.send('proteus:remote'))},{type:'separator'},{label:'Quit Proteus and stop runs',accelerator:'Control+Q',click:()=>app.quit()}]:[])]},
      applicationEditMenu({BrowserWindow,Menu,webContents,windows,browser}),
      {label:'View',submenu:[{id:'refresh-current-tab',label:'Refresh Current Tab',accelerator:'CommandOrControl+R',click:menuWindow(()=>windows.current()?.window.webContents.send('proteus:browser-action',{type:'refresh-current-tab'}))},{id:'reload-window',label:'Reload Window',click:menuWindow(()=>windows.current()?.recovery.reload())},{role:'forceReload'},{role:'toggleDevTools'},{type:'separator'},{role:'resetZoom'},{role:'zoomIn'},{role:'zoomOut'},{type:'separator'},{role:'togglefullscreen'}]},{role:'windowMenu'}
    ]));
    if(['linux','win32'].includes(process.platform))for(const ctx of windows.contexts.values())ctx.window.setMenuBarVisibility(false);
    await firstWindow.loadURL(service.url).catch(()=>windows.contexts.get(firstRecord.id).recovery.failed('initial-load-failed'));if(firstRecord.maximized)firstWindow.maximize();
    for(const record of records.slice(1))await createAppWindow(record);
    externalLinksStarted=true;void externalURLs.drain();
  })().catch(error => { console.error(error.message); app.quit(); });
  app.on('window-all-closed', () => {});
  app.on('before-quit', event => {
    keepAwake.dispose();linkRouter?.close();regionCapture?.close();screenshotShare?.close();
    if (closing || !service) return;
    event.preventDefault(); closing = true;
    (async () => { if(windows?.checkpointForQuit)try{await windows.checkpointForQuit();}catch(error){console.error('Window session checkpoint: '+error.message);}windows?.prepareQuit();browser?.prepareShutdown();windows?.broadcast('proteus:shutdown');credentials?.close(); peers?.close(); await Promise.all([...windows.contexts.values()].map(ctx=>ctx.preview.hide())); await terminals?.dispose(); await browser?.dispose(); await service.close(); })().catch(error => { console.error('Proteus shutdown: ' + error.message); }).finally(() => { tray?.destroy(); app.quit(); });
  });
}
// Main-process integration tests use the same broker as the provider adapter.
module.exports.getBrowser = () => browser;
module.exports.getService = () => service;
module.exports.getTray = () => tray;
module.exports.getHostMenu = () => hostMenu;

module.exports.getTerminals = () => terminals;

module.exports.getDesktopPeers = () => peers;

module.exports.getWindows=()=>windows;
module.exports.getScreenshotShare=()=>screenshotShare;
module.exports.createWindow=()=>createAppWindow();
