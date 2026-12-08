import {PASTED_ASSET_REQUEST_LIMIT} from './shared/pasted-document-assets.js';
import {operationTiming} from './services/chats/run-timing.js';
import {desktopSetupStatus, startDesktopSetup} from "./services/remote/desktop-setup.js";
import {ownerSelectionUpdate,clearOwnerSelection} from './services/scheduling/source-selection-overrides.js';
import {qualifyScopedCommandRuntime} from './services/scheduling/host-scoped-executor.js';
import {resolveExecutionCapabilities} from './services/scheduling/execution-capabilities.js';
import {effectiveScheduleAccess,reviewFutureScheduleAccess,revokeScheduleAccess} from './services/scheduling/access-overlay.js';
import {futureScheduleAccessReview,saveFutureScheduleAccess} from './services/scheduling/future-schedule-access.js';
import {inspectSchedule} from './services/scheduling/schedule-inspection.js';
import {validateManagedRequirements,managedWorkspace} from './services/integrations/managed-requirements.js';
import {ScheduleControl} from './services/scheduling/schedule-control.js';
import {clearQuestionFromQueue} from './services/chats/user-questions.js';
import {localInputOrigin} from './services/chats/input-origin.js';
import {attachmentDates} from './services/chats/attachment-dates.js';
import {attachmentPrompt} from './services/chats/attachment-prompt.js';
import {refreshRunSources,resolveScheduleContext,sourceRefreshEvent} from './services/scheduling/schedule-context.js';
import { StateProjectionClient } from './services/state/state-projection-client.js';
import { StateResponseCache } from './services/state/state-response-cache.js';
import { MainThreadProfiler } from './services/telemetry/main-thread-profiler.js';
import { permissionDisplaySchedule } from './services/state/state-projection.js';
import {subagentPage} from './services/chats/subagents.js';
import {publicAssets} from './shared/public-assets.js';
import {navigationPreferences} from './services/settings/navigation.js';
import {providerPickerPreferences} from './services/settings/provider-picker.js';
import {MtplxProvider} from './providers/mtplx.js';
import {LlamaCppProvider} from './providers/llama-cpp.js';
import {SharedLlmProvider} from './providers/shared-llm.js';
import {SharedInference} from './services/inference/shared-inference.js';
import {replyWithAttachments,answerQuestionWithAttachments,questionAttachmentMediaTypes} from './services/chats/question-attachments.js';
import {readMarkdownFile} from './shared/file-metadata.js';
import {ensurePrivateHome} from './shared/private-paths.cjs';
import {DesktopControl} from './services/remote/desktop-control.js';
import { DesktopPreview, desktopPreviewCodexHome } from './desktop-preview.js';
import { WorkspaceProjects } from './services/workspaces/workspace-projects.js';
import { hostPlatformMetadata } from './shared/host-platform.js';
import {TabManagement} from './services/workspaces/tab-management.js';
import {ChatControl} from './services/chats/chat-control.js';
import { PerformanceDiagnostics } from './services/telemetry/performance-diagnostics.js';
import {BrowserHistory,browserHistorySettings,historyWithSavedIcons} from './services/browser/browser-history.js';
import {BrowserProfiles} from './services/browser/browser-profiles.js';
import { SessionProvider } from './providers/session-provider.js';
import {ManagedConnectionOwner} from './services/integrations/managed-connection-owner.js';
import { IntegrationHealth } from './services/integrations/integrations.js';
import { ActivityStore } from './services/telemetry/activity.js';
import { AppAccount } from './services/remote/app-account.js';
import { ModelCatalog, chatModelOptions, validateModelOptions, providerCatalogSummaries } from './models/model-catalog.js';
import http from 'node:http';
import { contextPlan } from '../public/features/workspaces/context-plan.js';
import {chatMembership} from '../public/features/chats/chat-membership.js';
import { agentName } from '../public/features/chats/agent-name.js';
import { ProviderUsageCache } from './services/telemetry/usage.js';
import fs from 'node:fs';
import { configureHumanTimeZone } from './shared/human-time.js';
import {AttentionStore} from './services/chats/attention-store.js';
import {needsAttention} from '../public/features/chats/attention-state.js';
import {affectedChatIds} from './services/chats/delegation.js';
import {activityAttentionItem} from '../public/features/chats/notification-delivery.js';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { randomBytes } from 'node:crypto';
import { Engine } from './engine.js';
import { CopilotProvider } from './providers/copilot.js';
import { CodexProvider } from './providers/codex.js';
import { ClaudeProvider, claudeExecutable } from './providers/claude.js';
import {MnemosyneOperations} from './services/mnemosyne/operations.js';
import { OmiIntegration, isOmiSchedule } from './services/tools/omi.js';
import { LifeAskStore } from './services/life/life-ask.js';
import { reminderCommand } from './services/life/reminder-tools.js';
import {homeCommand} from './services/life/home-tools.js';
import {demoReminders} from './services/life/demo-reminders.js';
import {Scratchpad} from './services/scratchpad/scratchpad.js';
import {captureScratchProject} from './services/scratchpad/scratch-access.js';
import { LifeAskHost } from './services/life/life-ask-host.js';
import { LifeStore } from './services/life/life.js';
import {WorkspaceExplorer} from './services/workspaces/workspace-explorer.js';
import {prepareFileReferences,previewChatReference} from './services/chats/file-references.js';
import {readFilePreview} from './services/workspaces/workspace-preview.js';
import {mayContainBases} from './services/workspaces/obsidian-base-preview.js';
import { WorkspaceFiles } from './services/workspaces/workspace-files.js';
import { SettingsStore } from './services/settings/settings.js';
import { ContextStore } from './services/workspaces/context.js';
import { chatContextOptions, chatStartError, pairedStartingWorkspace, refreshChatDraftContext, withChatStartBoundary } from './services/chats/new-chat-context.js';
import { StandupStore } from './services/tools/standup.js';
import { storagePaths, exportTranscript } from './services/tools/transcripts.js';
import { atomicJSON, defaultHome, readJSON, isWithin } from './shared/files.js';
import { nextRuns, revision, validateSchedule } from './services/scheduling/schedules.js';
import { readChatImage, readImage } from './services/chats/chat-images.js';
import { chatDelta, withoutDeepSeekHistory } from './services/chats/chat-deltas.js';
import { RemoteHost, remoteRun, runSummary, chatActivityAt } from './services/remote/remote.js';
import { ContentTabs } from './services/workspaces/content-tabs.js';
import {ComputerAccess} from './services/remote/computer-access.js';
import { ProjectFollow } from './services/workspaces/project-follow.js';
import { fileStamp } from './shared/file-stamp.js';
import { ChatAttachmentStore, chatAttachmentLimits } from './services/chats/chat-attachments.js';
import { ProviderAuthManager } from './providers/provider-auth.js';
import { ClaudeSetupToken } from './providers/claude-setup-token.js';
import { OpenRouterCredentials, OpenRouterProvider } from './providers/openrouter.js';
import { DeepSeekCredentials, DeepSeekProvider } from './providers/deepseek.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const assets=publicAssets(path.join(root,'public'));
assets['/remote.js']=['services/remote/remote.js','text/javascript'];
assets['/features.js']=['shared/ui/features.js','text/javascript'];
assets['/apple-reminders-export.swift']=['features/tools/apple-reminders-export.swift','text/plain; charset=utf-8'];
assets['/apple-reminders-export.plist']=['features/tools/apple-reminders-export.plist','text/plain; charset=utf-8'];
assets['/terminal/ghostty-vt.wasm']=['terminal/ghostty-vt.wasm','application/wasm'];
export function seed(home, cwd = root) {
  const file = path.join(home, 'schedules', 'workspace-pulse.json');
  if (!fs.existsSync(file)) atomicJSON(file, {
    schemaVersion: 1, id: 'workspace-pulse', name: 'Workspace pulse', enabled: false,
    cron: '0 9 * * 1-5', timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    provider: 'rehearsal', model: '', workspace: { cwd, additionalDirectories: [] }, misfire: 'skip',
    prompt: 'Rehearse a scheduled workspace check and ask for feedback before the next checkpoint.'
  });
}
function lock(home) {
  if(process.platform==='win32')ensurePrivateHome(home);else fs.mkdirSync(home, { recursive: true, mode: 0o700 }); const file = path.join(home, 'runner.lock');
  try { fs.writeFileSync(file, String(process.pid), { flag: 'wx', mode: 0o600 }); }
  catch (error) {
    if (error.code !== 'EEXIST') throw error;
    const pid = Number(fs.readFileSync(file, 'utf8'));
    if (!Number.isSafeInteger(pid) || pid <= 0) throw new Error('Invalid runner lock. Inspect it before restarting.');
    try { process.kill(pid, 0); throw new Error(`A runner already owns this data directory (PID ${pid}).`); }
    catch (probe) { if (probe.code !== 'ESRCH') throw probe; }
    fs.unlinkSync(file); fs.writeFileSync(file, String(process.pid), { flag: 'wx', mode: 0o600 });
  }
  return () => { if (fs.existsSync(file) && fs.readFileSync(file, 'utf8') === String(process.pid)) fs.unlinkSync(file); };
}
async function body(req, maxBytes = 2_000_000) {
  let bytes = 0; const chunks = [];
  for await (const chunk of req) {
    bytes += chunk.length; if (bytes > maxBytes) throw new Error('Request too large.');
    chunks.push(chunk);
  }
  return bytes ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {};
}

export async function startServer({ home = defaultHome(), port = 4317, providers, browser, openExternal, timers = true, withSeed = true, background = false, lifeOptions = {}, desktopPreview = false, updateRecovery=false, attachmentPreview } = {}) {
  const styleNonce=randomBytes(24).toString('base64');
  async function sendHumanMessage(draftRevision,...args){const result=await engine.send(...args);await service.sharedDrafts?.clearSent({kind:'reply',id:args[0]},args[1],draftRevision).catch(()=>{});return result;}
  const previewCodexHome = desktopPreview ? desktopPreviewCodexHome(home, desktopPreview.codexHome) : null;
  const previewRemoteDesktop = desktopPreview?.remoteDesktopViewer === true;
  // Validate the access boundary before starting workers, providers or network owners.
  const computerAccess=new ComputerAccess(home);
  const unlock = lock(home);
  if (withSeed && !desktopPreview) seed(home);
  const settings = new SettingsStore(home, root);
  if (browser) browser.navigationPreferences = args => navigationPreferences(settings, args);
  // Owner-written messages show times in the user's configured time zone (read when formatting).
  configureHumanTimeZone(() => { try { return settings.get().timezone; } catch { return undefined; } });
  const context = new ContextStore(home, settings, {skipRefresh:true});
  const preview = desktopPreview ? new DesktopPreview(home, context) : new WorkspaceProjects(home, context);
  await context.refreshAsync();
  context.deferRefresh = true;
  const standup = new StandupStore(home, settings.get().timezone);
  const copilot = new SessionProvider(() => new CopilotProvider({}, { browser, context, settings }));
  const codex = new SessionProvider(() => new CodexProvider(desktopPreview ? { permissionControls:true, desktopPreview:true, env: {...process.env,CODEX_HOME:previewCodexHome} } : {permissionControls:true}, { browser, context, lifeAskPolicy:run=>service.lifeAskHost?.toolPolicy(run) }));
  if (desktopPreview) codex.options = codex.metadata.options;
  const claudeSetupToken = new ClaudeSetupToken(home,{enabled:process.platform==='darwin'&&!!browser&&!desktopPreview});
  const claude = new SessionProvider(() => new ClaudeProvider({setupToken:claudeSetupToken}, { browser, context }));
  const omi = new OmiIntegration(home);
  let relayAccountSession;
  const life = new LifeStore(home, {...lifeOptions, openExternal:lifeOptions.openExternal||openExternal, onChange: () => queueMicrotask(() => {
    const session = life.api.identity()?.sessionId || null;
    if (session !== relayAccountSession) {
      relayAccountSession = session;
      void remote?.accountChanged().catch(() => {});
      service.peers?.relayAccountChanged();
    }
    notify();
  })});
  const account = new AppAccount(life);
  const browserProfiles=new BrowserProfiles(home,account);
  const activity = new ActivityStore(home, { identity: () => life.api.identity(), publish: (item, identity, kind='notifications') => account.request({ path:'/'+kind, method:'POST', body:item, identity }) });
  const workspaceFiles = new WorkspaceFiles(() => context.config());
  const workspaceExplorer = new WorkspaceExplorer(() => context.config());
  const attachments = new ChatAttachmentStore(home);
  // MTPLX is a local Apple-silicon model server. The Mac app registers it so it is
  // available when the server is running; status reports it unavailable otherwise.
  const mtplx=new SessionProvider(()=>new MtplxProvider({}, {context,browser}));
  let sharedInference;
  const sharedModels=new SessionProvider(()=>new SharedLlmProvider({manager:()=>sharedInference},{context,browser}));
  const llamaCpp=new SessionProvider(()=>new LlamaCppProvider({}, {context,browser}));
  const openRouterCredentials=new OpenRouterCredentials(home,lifeOptions.managedSafeStorage??lifeOptions.safeStorage);
  const openrouter=new SessionProvider(()=>new OpenRouterProvider({credentials:openRouterCredentials,catalog:()=>catalogs.openrouter.get()},{context,browser}));
  const deepSeekCredentials=new DeepSeekCredentials(home,lifeOptions.managedSafeStorage??lifeOptions.safeStorage);
  const deepseek=new SessionProvider(()=>new DeepSeekProvider({credentials:deepSeekCredentials,catalog:()=>catalogs.deepseek.get()},{context,browser}));
  let deepSeekConnectionChanging=false;
  const adapters = { ...(providers || (desktopPreview ? { codex, mtplx, openrouter, deepseek } : { copilot, codex, claude, openrouter, deepseek, 'llama-cpp':llamaCpp, 'shared-llm':sharedModels, ...(process.platform==='darwin'?{mtplx}:{}) })), ...(!desktopPreview ? {'local-process': omi.provider()} : {}) };
  const engine = new Engine(home, adapters, undefined, {permissionControls:true,recoveryBarrier:updateRecovery});
  engine.attachmentPreview=attachmentPreview;
  const designReminders=desktopPreview&&process.env.PROTEUS_DESIGN_DEMO==='1'?demoReminders(path.join(home,'demo-reminders.json')):null;
  const scratchpad = new Scratchpad(home, {projects:preview, engine, memoryLocations:()=>{
    const configuration=context.config();
    // Source Library registrations are independent of workspace selections. Read
    // the current catalog on each settings request, including newly added roots.
    return [...new Set([...(preview?.read().sourceLibrary||[]).filter(source=>!source.removedAt).map(source=>source.path),...(configuration.libraryFolders||[]),...(configuration.universalFolders||[]),...configuration.workspaces.flatMap(workspace=>[...(workspace.libraryFolders||[]),...(workspace.universalFolders||[])])])];
  }});
  if(browser)browser.scratchpad=(args,runId)=>{if(!runId||runId==='operator')throw Error('Scratchpad agent access requires a captured chat.');return scratchpad.handle(args,{runId});};
  engine.historyCache.configure(settings.get().resources);
  const desktopControl=desktopPreview?null:new DesktopControl({active:owner=>owner==='operator'||['running','awaiting_input'].includes(engine.getRun(owner)?.status)});
  if(browser)browser.desktopControl=desktopControl;
  if(browser)browser.reminders=(args,runId)=>reminderCommand(life,args,runId&&runId!=='operator'?engine.getRun(runId):null);
  if(browser)browser.homeControl=(args,runId)=>homeCommand(life,args,runId&&runId!=='operator'?engine.getRun(runId):null);
  // Stall profiling runs only in the real desktop owner, never in isolated previews or tests.
  const stallProfiler=process.versions.electron&&!desktopPreview&&process.env.PROTEUS_STALL_PROFILER!=='0'?new MainThreadProfiler({home}).start():null;
  const performanceDiagnostics = new PerformanceDiagnostics({home,profiler:stallProfiler});
  const stateProjection = new StateProjectionClient();
  let stateDisplayFailure=null;
  engine.performanceDiagnostics = performanceDiagnostics;
  activity.performanceDiagnostics=performanceDiagnostics;attachments.performanceDiagnostics=performanceDiagnostics;
  for(const adapter of Object.values(adapters)){adapter.questionInputs=(id,requestId)=>engine.readQuestionAttachments(id,requestId);adapter.attachmentInputs=id=>engine.turnAttachments.get(id);}
  for (const [target, method, phase] of [[engine.schedules,'list','scheduler.list'],[context,'get','context.get'],[engine,'persist','run.persist']]) {
    const original = target[method];
    target[method] = function (...args) { return performanceDiagnostics.measureSync(phase, () => original.apply(this,args)); };
  }
  engine.permissions.migrateWorkspaces(context.config());
  context.permissionStore = engine.permissions;
  engine.workspaceContext = context;
  engine.workspaceFolderAccessChanged = () => { notify(); remote?.changed(); };
  const workspacePermissionDefaults = (id,config) => {
    const scope=id?context.executionScope(id,config):settings.get().workspace;
    return {...scope.approvals,workingRoots:[scope.cwd,...(scope.additionalDirectories||[])]};
  };
  engine.permissions.workspaceDefaults = workspacePermissionDefaults;
  engine.permissions.delegationSummaries=id=>engine.delegation.children(id).map(child=>engine.delegation.summary(child));
  const integrations=new IntegrationHealth(home,{engine,context,onChange:()=>{notify();remote?.changed();}});
  for(const adapter of Object.values(adapters)){adapter.integrations=integrations;adapter.onIdle=()=>queueMicrotask(()=>engine.drain());}
  engine.on('change',(run,change)=>{if(change?.stream&&!change.activity)return;try{integrations.capture(run);}catch(error){activity.log('warning','integrations.storage','Connection health could not be saved.',{error});}});
  const providerAuth = new ProviderAuthManager({adapters,settings,openExternal,activeTurn:providerId=>providerId==='claude'&&!!claude.metadata.quotaPending||[...engine.running.values(),...engine.backgroundRuns.values()].filter(Boolean).some(slot=>engine.getRun(slot.id).schedule.provider===providerId),onTerminal:providerId=>queueMicrotask(()=>{if(providerId==='claude'){usage.invalidate('claude',{drop:true});notify();}void engine.drain();})});
  engine.providerAuthHold=providerId=>providerAuth.isActive(providerId)||(providerId==='deepseek'&&deepSeekConnectionChanging)||(!adapters[providerId]?.sessions&&integrations.pending.has(providerId));
  const usage = new ProviderUsageCache(Object.fromEntries(Object.entries(adapters).filter(([id]) => ['copilot', 'codex', 'claude'].includes(id))));
  usage.setActive(false);
  const allowanceRunStatus=new Map();
  engine.on('change',(run,change)=>{
    if(!run?.id||change?.stream)return;
    if(run.deleted){allowanceRunStatus.delete(run.id);usage.setActive(engine.listRuns().some(item=>['queued','running'].includes(item.status)));return;}
    const prior=allowanceRunStatus.get(run.id);
    allowanceRunStatus.set(run.id,run.status);
    usage.setActive(engine.listRuns().some(item=>['queued','running'].includes(item.status)));
    if(prior&&prior!==run.status&&['completed','failed','cancelled','interrupted'].includes(run.status))usage.invalidate(run.schedule.provider);
  });
  engine.beforeRun = schedule => omi.assertRunnable(schedule);
  engine.beforeTurn = run => {
    captureScratchProject(engine,preview,run);
    preview?.assertAvailable(run.schedule.context);
    const old = run.schedule.context;
    if(old&&run.schedule.autoRefreshSources===true){
      const snapshot=context.refreshCapturedText(old);
      if(snapshot!==old){
        run.initialSchedule??=structuredClone(run.schedule);
        (run.contextHistory??=[]).push(old);
        run.schedule={...run.schedule,context:snapshot};
        const event=sourceRefreshEvent(snapshot,engine.now());
        engine.event(run,event.role,event.text,event.data);
      }
      return;
    }
    if (!old?.workspaceId || !old.followsWorkspace || !old.configurationRevision) return;
    const profile = context.executionScope(old.workspaceId);
    if(profile.deletedAt){run.schedule.context={...old,followsWorkspace:false};return;}
    if (old.configurationRevision === revision(profile)) return;
    const options = { workspaceId:old.workspaceId };
    for (const key of ['selectedIds','agentId','includeDefaults']) if (old.defaultOverrides?.[key] !== false) options[key] = old[key];
    const snapshot = context.capture(options);
    run.initialSchedule ??= structuredClone(run.schedule); run.contextHistory ??= []; run.contextHistory.push(old);
    run.schedule = {...run.schedule,context:snapshot,workspace:snapshot.workspace};
    engine.event(run,'system','Workspace configuration refreshed for this turn. Earlier conversation and configuration history were retained.');
    for (const warning of snapshot.warnings || []) engine.event(run, 'system', warning.message, { contextWarning: warning });
  };
  engine.executionLane = schedule => schedule.provider === 'local-process' && ['audio', 'library', 'semantic'].includes(schedule.integration?.job) ? `omi:${schedule.integration.job}` : null;
  engine.prepareSchedule = (schedule,trigger='scheduled') => {
    if(trigger!=='chat')schedule={...schedule,scheduleAccessBasePermissions:structuredClone(schedule.executionPermissions||null),executionPermissions:effectiveScheduleAccess(schedule),permissionScope:{kind:'schedule',id:schedule.id}};
    omi.assertEnabled(schedule);
    if (schedule.provider === 'local-process') return schedule;
    if (schedule.context && !schedule.contextSelection && !schedule.workspaceSources) return schedule;
    const resolved=resolveScheduleContext(schedule,context,engine.permissions),snapshot=resolved.context;
    return { ...schedule, context: snapshot, workspace: snapshot.workspace,...(resolved.executionPermissions?{executionPermissions:resolved.executionPermissions}:{}) };
  };
  const catalogs = Object.fromEntries(Object.entries(adapters).filter(([id, adapter]) => id !== 'local-process' && adapter.status).map(([id, adapter]) => [id, new ModelCatalog(() => adapter.status(), {reportConnection:id==='openrouter'||id==='deepseek'})]));
  const catalog = (desktopPreview ? catalogs.codex : catalogs.copilot) || new ModelCatalog(() => desktopPreview ? codex.status() : copilot.status());
  const providerStatuses = () => providerCatalogSummaries(catalogs);
  const manageProviderPicker = args => {
    const result = providerPickerPreferences(settings, args, Object.keys(catalogs));
    if(args.action==='set'){notify();remote.changed();}
    return result;
  };
  if(browser)browser.providerPickerPreferences=manageProviderPicker;
  const permissionPreviews = new Map();
  function permissionSchedule(schedule, catalog) {
    // A saved run's permissions belong to its captured context, even when its
    // originating schedule retained selections for future executions. Recapturing
    // here both mislabels that context and churns the preview cache on every poll.
    if (schedule.context && (schedule.ref?.runId || !schedule.contextSelection)) return schedule;
    catalog ??= context.get();
    const key = JSON.stringify([schedule, catalog.revision, catalog.refreshedAt]);
    if (!permissionPreviews.has(key)) {
      if (permissionPreviews.size > 100) permissionPreviews.clear();
      try { permissionPreviews.set(key, engine.prepareSchedule(schedule)); }
      catch { return null; } // Invalid context must not hide the UI needed to repair it.
    }
    return permissionPreviews.get(key);
  }
  // One action for a provider that rejected selected agents before starting:
  // drop exactly those agents from this chat's captured sources and resend the
  // original request. Other sources, workspace defaults and history are unchanged.
  function readChatAttachment(chatId, sha256){
    const run = engine.getRun(chatId), reference = run.events.flatMap(event => event.role === 'user' ? event.data?.attachments || [] : []).find(item => item.sha256 === sha256);
    if (!reference) throw new Error('Choose an attachment from this chat.');
    const file = attachments.historyFile(run.id, sha256);
    return { get bytes() { return file.bytes; }, size: file.size, path: file.path, readRange: file.readRange, verify: file.verify, name: String(reference.name || 'attachment'), mediaType: String(reference.mediaType || 'application/octet-stream'),...attachmentDates(reference) };
  }
  async function retryWithoutAgents(value){
    const run = engine.getRun(value.runId);
    if (run.status !== 'failed') throw new Error('This chat is no longer waiting on that failure.');
    const failure = [...run.events].reverse().find(event => event.data?.failure)?.data?.failure;
    if (failure?.kind !== 'incompatible-agents' || run.failureEventAt !== value.expectedFailureEventAt) throw new Error('This chat changed. Reopen it before retrying.');
    const removed = new Set(failure.agents.map(agent => agent.id)), old = run.schedule.context;
    await context.refreshAsync({ workspaceId: old?.workspaceId });
    const kept = (old?.entries || []).map(entry => entry.id).filter(id => !removed.has(id));
    const snapshot = context.capture({ workspaceId: old?.workspaceId, ...(old?.followsWorkspace ? {} : { workspace: old?.baseWorkspace || run.schedule.workspace }), selectedIds: kept, agentId: removed.has(old?.agentId) ? null : old?.agentId, includeDefaults: false });
    run.initialSchedule ??= structuredClone(run.schedule);
    run.contextHistory ??= []; if (old) run.contextHistory.push(old);
    run.schedule = { ...run.schedule, context: snapshot, workspace: snapshot.workspace };
    engine.event(run, 'system', `Turned off ${failure.agents.map(agent => agent.name).join(', ')} for this chat and sent the original request again.${failure.attachmentsOmitted ? ' Files attached to that message were not resent.' : ''}`, { contextRecovery: { removedAgents: failure.agents } });
    engine.resume(run.id, failure.retryPrompt || 'Retry the previous request.');
    return { ok: true, runId: run.id };
  }
  async function refreshNewChatContext(value, { paired = false } = {}) {
    const result = await refreshChatDraftContext(context, () => {
      const useProject = value.projectId || value.workspaceId || (!paired && desktopPreview);
      const project = useProject ? preview.projectFor(value) : null;
      const workspaceId = project?.workspaceId || value.workspaceId;
      const workspace = paired ? value.commandFolder && pairedStartingWorkspace(context, workspaceId, value.commandFolder) : value.workspace;
      return { ...chatContextOptions({ ...value, workspaceId, workspace }, context, settings.get().workspace), projectId: project?.id };
    });
    notify();
    remote.changed();
    return { ...result, catalog: integrations.decorateCatalog(result.catalog) };
  }
  async function buildChatSchedule(value,{attachmentOnly=false}={}){
    let requestedMcpServers=value.mcpServers;
    const defaults=settings.get();
    const updateCoordinator=value.purpose==='update',buildCoordinator=value.purpose==='build';
    if((updateCoordinator||value.chatType==='internet')&&(value.managedConnections?.length||value.managedConnectionWorkspaceId!==undefined))throw Error('Choose an ordinary workspace chat for managed connections.');
    if(updateCoordinator&&value.chatType==='internet')throw Error('Update coordinators require an ordinary unassigned chat.');
    if(updateCoordinator){
      requestedMcpServers={};
      const {updateCoordinatorConfiguration,updateCoordinatorPrompt}=await import('./services/updates/update-coordinator.js');
      value={...value,reasoningEffort:'',contextTier:'default',serviceTier:'',...await updateCoordinatorConfiguration(defaults,catalogs),workspaceId:null,projectId:null,includeDefaults:false,selectedIds:[],agentId:null,skillDirectories:[],mcpServers:{},workspace:defaults.workspace,prompt:updateCoordinatorPrompt(value.prompt||'Check and install the explicitly requested release after required validation.')};
    }
    if(buildCoordinator){
      if(!value.workspaceId&&!value.projectId)throw Error('Choose the designated builder’s existing source workspace or project.');
      if(value.chatType==='internet')throw Error('Build coordinators require an ordinary workspace chat.');
      const {updateCoordinatorConfiguration}=await import('./services/updates/update-coordinator.js');
      const override=value.provider||value.model?{...defaults.updateCoordinator,...Object.fromEntries(['provider','model','reasoningEffort','contextTier','serviceTier'].filter(key=>value[key]!==undefined).map(key=>[key,value[key]]))}:undefined;
      value={...value,reasoningEffort:'',contextTier:'default',serviceTier:'',...await updateCoordinatorConfiguration(defaults,catalogs,override),prompt:'You are the authorized source/build coordinator on this designated OS builder. Follow this project’s release and validation process. Reuse the exact published OS/architecture artifact when available; consumers do not rebuild. Preserve active work and data. Complete the requested OS changes, source/PR synchronization, native acceptance and authorized publication, then report immutable artifact/source identities. Installation is a separate destination update chat using its saved defaults; never replace the running app from this build chat. Ordinary project permissions and approvals remain in force.\n\nRequested work:\n'+(value.prompt||'')};
    }
    if(value.workspaceId){ const profile = context.scope(value.workspaceId); value = {...profile.defaults,...value}; }
    if(value.chatType==='internet'){
      requestedMcpServers={};
      const provider=value.provider,configured=defaults.internetSearches?.[provider];
      if(!configured?.model)throw new Error('Configure Internet Searches for this provider in Engine Room first.');
      const catalog=await catalogs[provider]?.get(),model=catalog?.models?.find(m=>m.id===configured.model);
      if(!model||catalog.stale||catalog.error)throw new Error('Internet Search defaults are unavailable. Refresh the provider in Engine Room.');
      validateModelOptions(configured,model);
      value={chatType:'internet',provider,...configured,workspaceId:value.workspaceId||context.get().defaultWorkspaceId,prompt:value.prompt,includeDefaults:true,selectedIds:[],skillDirectories:[],mcpServers:{}};
    }
    if(value.provider==='deepseek'&&!value.model&&defaults.provider!=='deepseek'){
      const deepSeekCatalog=await catalogs.deepseek?.get();
      if(!deepSeekCatalog?.available||!deepSeekCatalog.defaultModel)throw Error('Connect DeepSeek and refresh its models on the executing computer.');
      value={...value,model:deepSeekCatalog.defaultModel};
    }
    const snapshot=context.capture(chatContextOptions(value,context,defaults.workspace));
    if(updateCoordinator)Object.assign(snapshot,{workspaceId:null,workspaceName:null,workspace:structuredClone(defaults.workspace),baseWorkspace:structuredClone(defaults.workspace),includeDefaults:false,selectedIds:[],agentId:null,entries:[]});
    const managedConnections=validateManagedRequirements(value.managedConnections);
    if(value.managedConnectionWorkspaceId!==undefined&&!managedConnections.length)throw Error('Select named connections together with their workspace binding.');
    if(managedConnections.length){
      const provider=adapters[value.provider||defaults.provider];
      if(!provider?.supportsManagedConnections&&!provider?.metadata?.supportsManagedConnections)throw Error('The selected provider does not support managed connections.');
      managedWorkspace({context:snapshot,managedConnectionWorkspaceId:value.managedConnectionWorkspaceId});
    }
    const chatTitle=typeof value.name==='string'?value.name.trim():'';
    const schedule=validateSchedule({schemaVersion:1,id:`chat-${Date.now()}-${randomBytes(4).toString('hex')}`,name:chatTitle||'Workspace chat',chatType:value.chatType==='internet'?'internet':'user',chatTitleManual:!!chatTitle,...(buildCoordinator?{purpose:'build'}:{}),...(updateCoordinator?{purpose:'update',updateAuthorization:{tool:'proteus_update',scopeVersion:2,hostId:remote.info().hostId,grantedAt:new Date().toISOString()}}:{}),enabled:false,cron:'0 9 * * 1-5',timezone:value.timezone||defaults.timezone,provider:value.provider||defaults.provider,model:value.model||defaults.model,reasoningMode:value.reasoningMode,reasoningEffort:value.reasoningEffort??((value.model||defaults.model)===defaults.model&&(value.provider||defaults.provider)===defaults.provider?defaults.reasoningEffort:undefined),contextTier:value.contextTier??((value.model||defaults.model)===defaults.model&&(value.provider||defaults.provider)===defaults.provider?defaults.contextTier:undefined),serviceTier:value.serviceTier??((value.model||defaults.model)===defaults.model&&(value.provider||defaults.provider)===defaults.provider?defaults.serviceTier:undefined),workspace:snapshot.workspace,context:snapshot,skillDirectories:value.skillDirectories||defaults.skillDirectories,mcpServers:requestedMcpServers??(snapshot.includeDefaults===false?{}:value.mcpServers||defaults.mcpServers),...(managedConnections.length?{managedConnections,managedConnectionWorkspaceId:value.managedConnectionWorkspaceId||snapshot.workspaceId}:{}),editorContext:value.editorContext,misfire:'skip',prompt:attachmentOnly&&!value.prompt?.trim()?attachmentPrompt:value.prompt});
    if(attachmentOnly&&!value.prompt?.trim())schedule.prompt='';return schedule;
  }
  const token = randomBytes(32).toString('hex'); let origin; let remote; const schedulerErrors = []; const eventClients = new Set();
  // All windows share one assembled state per owner generation. Streaming text does
  // not advance it; any other change, mutation, schedule edit or 300 ms age refreshes it.
  let stateGeneration=0;const stateNeutralPosts=new Set(['/api/project-follow','/api/shared-draft','/api/preview','/api/context/preview','/api/workspace-files/list','/api/workspace-files/read','/api/attachments']);const packageVersion=readJSON(path.join(root,'package.json')).version;
  // Every non-stream change clears this cache, so the TTL only bounds staleness of
  // stream-only details (for example a running chat's last activity). Desktop windows
  // poll on staggered 15 s fallbacks; a 2 s TTL lets them share one ~65 ms synchronous
  // assembly instead of each rebuilding the full state on the Electron main thread.
  const stateCache=new StateResponseCache({ttlMs:2000,stamp:()=>JSON.stringify([stateGeneration,schedulerErrors.length,engine.schedules.list(),engine.permissions.get().revision])});
  // Windows refetch owner state after a change event. Bursts (especially streaming
  // text) are coalesced into one event per window frame budget, naming affected
  // chats; `stream:true` means only live transcripts changed, so a window that is not
  // showing one of those chats can skip its full state refresh.
  let notifyTimer=null,notifyRuns=new Set(),notifyStream=true,lastFullNotifyAt=0;
  const flushNotify=()=>{notifyTimer=null;const data=JSON.stringify({runs:[...notifyRuns].slice(0,50),stream:notifyStream});notifyRuns=new Set();if(!notifyStream){stateCache.clear();lastFullNotifyAt=Date.now();}notifyStream=true;for(const client of eventClients)client.write('event: change\ndata: '+data+'\n\n');};
  const notify=(run,change)=>{if(!change?.stream)stateGeneration++;for(const id of affectedChatIds(run))notifyRuns.add(id);notifyStream&&=change?.stream===true;if(!notifyTimer)notifyTimer=setTimeout(flushNotify,change?.stream?120:Math.max(40,1000-(Date.now()-lastFullNotifyAt)));};
  // Each non-stream notice makes every window rebuild owner state (~70 ms on the Electron
  // main thread, which also routes page input). Agent tool activity can produce several
  // per second; batch them so full refreshes run at most about once per second.
  engine.on('change', notify);
  engine.on('scheduler-error', error => { stateGeneration++;stateCache.clear();schedulerErrors.push(error); if (schedulerErrors.length > 20) schedulerErrors.shift(); try { atomicJSON(path.join(home, 'scheduler-errors.json'), schedulerErrors); } catch (failure) { schedulerErrors.at(-1).persistenceError = failure.code || 'IO_ERROR'; } });
  const server = http.createServer(async (req, res) => {
    // N11-23: frequent POSTs that read/preview or write data outside the displayed owner state
    // (follow positions, draft text, previews, file reads, attachment staging) must not invalidate
    // the state projection. Before, a large projection overlapping them failed with STATE_CHANGED
    // (503) and clients such as the iPhone retried full state loads.
    if(req.method!=='GET'&&req.method!=='HEAD'&&!stateNeutralPosts.has(String(req.url||'').split('?')[0])){stateGeneration++;res.once('finish',()=>{stateGeneration++;stateCache.clear();});}
    const json = (status, value) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(performanceDiagnostics.measureSync('http.serialize', () => JSON.stringify(withoutDeepSeekHistory(value)))); };
    try {
      if (req.headers.host !== new URL(origin).host) return json(403, { error: 'Invalid host.' });
      res.setHeader('Cache-Control', 'no-store'); res.setHeader('Referrer-Policy', 'no-referrer');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'nonce-"+styleNonce+"'; img-src 'self' data: blob: https: http:; connect-src 'self' https://api.dictionaryapi.dev https://api.giphy.com; frame-src 'self' data: blob:; frame-ancestors 'none'; object-src 'none'; base-uri 'none'");
      const url = new URL(req.url, origin);
      if (url.pathname === '/' && url.searchParams.get('token') === token) {
        res.setHeader('Set-Cookie', `proteus=${token}; HttpOnly; SameSite=Strict; Path=/`);
        res.writeHead(303, { Location: '/' }); res.end(); return;
      }
      const authorized = req.headers.authorization === `Bearer ${token}` || req.headers.cookie?.split('; ').includes(`proteus=${token}`);
      if (!authorized) return json(401, { error: 'Open the app using the local launch URL.' });
      if (req.method !== 'GET' && req.headers.origin && req.headers.origin !== origin) return json(403, { error: 'Cross-origin request rejected.' });
      if (req.method !== 'GET' && !req.headers['content-type']?.startsWith('application/json')) return json(415, { error: 'Send JSON.' });
      if (url.pathname === '/api/events' && req.method === 'GET') {
        res.writeHead(200, { 'Content-Type': 'text/event-stream', Connection: 'keep-alive' }); res.write(': connected\n\n');
        eventClients.add(res); req.on('close', () => eventClients.delete(res)); return;
      }
      if(url.pathname==='/api/shared-inference'){
        if(req.method==='GET')return json(200,service.sharedInference.info());
        if(req.method==='POST'){const value=await body(req);return json(200,value.action==='discover'?{...service.sharedInference.info(),available:await service.sharedInference.discover()}:await service.sharedInference.configure(value));}
      }
      if (url.pathname === '/api/remote' && req.method === 'GET') return json(200, remote.info());
      if(url.pathname==='/api/computer-access'){
        if(req.method==='GET')return json(200,service.computerAccess.get());
        if(req.method==='POST')return json(200,service.computerAccess.set(await body(req)));
      }
      if (url.pathname === '/api/project-follow' && req.method === 'POST') return json(200, service.projectFollow.handle(await body(req)));
      // Local authenticated diagnostics expose counters only, never command payloads or keys.
      if (url.pathname === '/api/performance/diagnostics' && req.method === 'GET') return json(200, { ...performanceDiagnostics.snapshot(), scheduler: engine.schedulerWorker?.diagnostics() || {status:'not-started'}, stateProjection: {...stateProjection.diagnostics(),lastDisplayFailure:stateDisplayFailure} });
      if (url.pathname === '/api/remote/diagnostics' && req.method === 'GET') return json(200, await remote.commandDiagnostics());
      if (url.pathname === '/api/remote' && req.method === 'POST') {
        const value = await body(req);
        if (value.action === 'configure') return json(200, await remote.configure(value));
        if (value.action === 'pair') return json(200, await remote.pairing(value.publicURL,{management:value.management===true,purpose:value.purpose}));
        if (value.action === 'device-status') return json(200, remote.deviceStatus(value.id));
        if (value.action === 'revoke') return json(200, remote.revoke(value.id));
        if (value.action === 'resource-access') return json(200, remote.setResourceAccess(value.id, value.enabled));
        if (value.action === 'browser-access') return json(200, remote.setBrowserAccess(value.id, value.enabled));
        if (value.action === 'project-tab-preview-access') return json(200, remote.setProjectTabPreviewAccess(value.id, value.enabled));
        if (value.action === 'update-review-access') return json(200,remote.setReleaseAccess(value.id,value.enabled,'updateReviewAccess'));
        if (value.action === 'managed-update-access') return json(200,remote.setReleaseAccess(value.id,value.enabled,'managedUpdateAccess'));
        if (value.action === 'release-access') return json(200, remote.setReleaseAccess(value.id,value.enabled));
        if (value.action === 'terminal-access') return json(200, remote.setTerminalAccess(value.id,value.enabled));
        if (value.action === 'workspace-file-access') return json(200, remote.setWorkspaceFileAccess(value.id,value.workspaceIds,value.writeWorkspaceIds));
        if (value.action === 'document-access') return json(200, remote.setDocumentAccess(value.id, value.enabled));
        if (value.action === 'scratchpad-access') return json(200, remote.setScratchpadAccess(value.id, value.enabled));
        if (value.action === 'document-review') return json(200, remote.reviewDocument(value.requestId,value.approved));
        throw new Error('Unknown remote action.');
      }
      if (url.pathname === '/api/content-tabs' && req.method === 'POST') { const value=await body(req); if(value.scope==='project'){const snapshot=preview.snapshot();preview.projectFor({projectId:value.id},snapshot);for(const op of value.operations||[])if(op.action==='open'&&op.tab?.type==='chat'&&preview.membership(engine.getRun(op.tab.chatId),snapshot.catalog).projectId!==value.id)throw new Error('This chat belongs to another project.');} if(value.scope==='chat')engine.getRun(value.id);if(value.scope==='workspace'){context.scope(value.id);for(const op of value.operations||[])if(op.action==='open'&&op.tab?.type==='chat'&&chatMembership(engine.getRun(op.tab.chatId)).workspaceId!==value.id)throw new Error('This chat belongs to another workspace.');} if(value.action==='document'){if(!service.contentTabDocument)throw new Error('Document is not available on this desktop.');return json(200,await service.contentTabDocument(value));} if(value.action==='get')return json(200,await service.contentTabs.getAsync(value.scope,value.id,{historyLimit:value.historyLimit})); if(value.action==='history')return json(200,await service.contentTabs.history(value)); if(value.action==='mutate')return json(200,await service.mutateContentTabs(value)); throw new Error('Unknown tab action.'); }
      if (url.pathname === '/api/app' && req.method === 'GET') {const result=await account.request();if(Array.isArray(result.history))void service.browserHistory.importAccount(account,{items:result.history,identity:result.identity}).catch(error=>activity.log('warning','browser.history-import',error.message));return json(200,result);}
      if (url.pathname === '/api/app' && req.method === 'POST') return json(200, await account.request(await body(req)));
      if (url.pathname === '/api/team/lists' && req.method === 'GET') return json(200, await account.lists());
      if (url.pathname === '/api/team/lists' && req.method === 'POST') return json(200, await account.team(await body(req)));
      if(url.pathname==='/api/browser-history'){const value=req.method==='GET'?{action:'query',...Object.fromEntries(url.searchParams)}:await body(req);const action=value.action||'query';if(!['suggest','query','record','delete','settings','sync','status'].includes(action))throw new Error('Unknown browser history action.');const result=action==='sync'?await service.peers?.syncHistory()||{synced:false}:action==='settings'?await browserHistorySettings(service,value):await service.browserHistory[action](value);return json(200,['query','suggest'].includes(action)?await historyWithSavedIcons(service,result,value):result);}
      if(url.pathname==='/api/updates/coordinator'&&req.method==='POST')return json(200,await (await import('./services/updates/update-session.js')).startUpdateSession(service,await body(req)));
      if(url.pathname==='/api/updates/recovery'&&req.method==='POST'){if(!service.updates)throw Error('Supervised desktop updates are unavailable.');return json(200,await service.updates.recovery(await body(req)));}
      if(url.pathname==='/api/updates'){if(!service.updates)return json(200,{identity:{packaged:false,capabilities:{prepare:false}},job:null});return json(200,await service.updates.handle(req.method==='GET'?{action:'status'}:await body(req)));}
      if(url.pathname==='/api/desktop-control/setup'&&req.method==='POST')return json(200,await startDesktopSetup(service,await body(req)));
      if(url.pathname==='/api/desktop-control'){if(!desktopControl)throw Error('Native desktop control is unavailable in this isolated preview.');return json(200,req.method==='GET'?desktopSetupStatus(service):await desktopControl.handle(await body(req)));}
      if(url.pathname==='/api/browser-profiles'){const result=await browserProfiles.handle(req.method==='GET'?{action:'list'}:await body(req));notify();return json(200,result);}
      if(url.pathname==='/api/attention'&&req.method==='GET')return json(200,{items:service.desktopAttention()});
      if (url.pathname === '/api/notifications' && req.method === 'GET') return json(200, activity.notifications());
      if (url.pathname === '/api/notifications' && req.method === 'POST') { const value=await body(req); if(value.action==='read'){const result=activity.read(value.id);notify();remote.changed();return json(200,result);}if(value.action==='preferences')return json(200,activity.preferences(value.preferences));throw new Error('Unknown notification action.'); }
      if (url.pathname === '/api/logs' && req.method === 'GET') return json(200, url.searchParams.has('id') ? await activity.logDetail(url.searchParams.get('id')) : await activity.logs(Object.fromEntries(url.searchParams)));
      if (url.pathname === '/api/logs' && req.method === 'POST') {const v=await body(req,256000);return json(200,activity.log(v.level,v.event,v.message,{details:v.details}));}
      if (url.pathname === '/api/home' && req.method === 'GET') {
        const root=new URL('../',import.meta.url);
        const read=name=>fs.readFileSync(new URL(name,root),'utf8').slice(0,200_000);
        const metadata=JSON.parse(read('package.json'));
        const supervised=service.updates?.identity().capabilities.prepare===true;
        return json(200,{version:metadata.version,releaseDate:metadata.releaseDate||null,releaseName:metadata.releaseName||null,buildRevision:metadata.buildRevision||'source',readme:read('README.md'),changelog:read('CHANGELOG.md'),update:{available:false,supported:supervised,message:supervised?'Test and stage an exact packaged candidate in Engine Room → Updates.':'Supervised updates require an installed helper-capable desktop package.'}});
      }
      if (url.pathname === '/api/resources' && req.method === 'GET') return json(200, service.resources ? await service.resources.list() : {supported:false,processes:[],tabs:[],observedAt:new Date().toISOString()});
      if (url.pathname === '/api/resources' && req.method === 'POST') {if(!service.resources)throw new Error('Resource controls require the desktop app.');return json(200,await service.resources.action(await body(req)));}
      if(url.pathname==='/api/attention/clear'&&req.method==='POST')return json(200,await service.attentionStore.clearAll(await body(req)));
      if (url.pathname === '/api/chat-attention' && req.method === 'POST') {const value=await body(req,16000);if(value.action!=='review'||typeof value.id!=='string')throw new Error('Choose a chat failure to review.');return json(200,engine.reviewFailure(value.id,value.expectedFailureEventAt));}
      if(url.pathname.startsWith('/api/desktop-preview')||url.pathname.startsWith('/api/workspace-projects')) {
        if(url.pathname.startsWith('/api/desktop-preview')&&!desktopPreview)return json(404,{error:'Desktop preview is disabled.'});
        const projectPath=url.pathname.replace('/api/workspace-projects','/api/desktop-preview');
        if(projectPath==='/api/desktop-preview'&&req.method==='GET')return json(200,preview.get(engine));
        if(projectPath==='/api/desktop-preview/projects'&&req.method==='POST'){const value=await body(req);preview.projects(value,engine);await preview.reconcileContentTabs(service.contentTabs,engine);if(['delete','move-project'].includes(value.action))await (service.reconcileWorkspaceProjects||service.reconcilePreviewProjects)?.();notify();remote.changed();return json(200,preview.get(engine));}
        if(projectPath==='/api/desktop-preview/sources'&&req.method==='POST'){const result=await preview.sources(await body(req),engine);notify();remote.changed();return json(200,result);}
        return json(404,{error:'Unknown project operation.'});
      }
      if(url.pathname==='/api/terminal-agent'&&req.method==='POST'){if(!service.terminalAgent)throw Error('Terminal agent access requires the host desktop.');return json(200,await service.terminalAgent(await body(req,128000),'operator'));}
      if(url.pathname==='/api/tabs/manage'&&req.method==='POST')return json(200,await service.tabManagement.handle(await body(req,64000)));
      if(url.pathname==='/api/schedule-control'&&req.method==='POST')return json(200,await service.scheduleControl.handle(await body(req,64000),'operator'));
      if(url.pathname==='/api/chat-control'&&req.method==='POST')return json(200,await service.chatControl.handle(await body(req,64000),'operator'));
      if(url.pathname==='/api/chat-workspace'&&req.method==='POST'){
        const value=await body(req,16000);
        if(preview&&value.projectId){const result=preview.projects({...value,chatId:value.id,action:'move-chat'},engine);await preview.reconcileContentTabs(service.contentTabs,engine);notify();remote.changed();return json(200,result);}
        const result=await service.tabManagement.handle({action:'move-chat',chatId:value.id,workspaceId:value.workspaceId,expectedUpdatedAt:value.expectedUpdatedAt});notify();remote.changed();return json(200,result);
      }
      if (url.pathname === '/api/chat-lifecycle' && req.method === 'POST') {
        const value=await body(req,16000);
        if(!['archive','unarchive','delete','promote'].includes(value.action)||typeof value.id!=='string')throw new Error('Choose a chat and archive, unarchive or delete action.');
        const hostId=value.hostId||remote.info().hostId;
        if(hostId===remote.info().hostId&&value.action==='promote')return json(200,engine.promoteChat(value.id,value.expectedUpdatedAt));
        if(hostId===remote.info().hostId)return json(200,engine.lifecycle(value.id,value.action,{expectedUpdatedAt:value.expectedUpdatedAt,expectedArchivedAt:value.expectedArchivedAt}));
        if(!service.peers)throw new Error('The paired computer is unavailable.');
        const result=await service.peers.request(hostId,value.action==='promote'?'chat.promote':value.action==='delete'?'chat.delete':'chat.archive',{id:value.id,...(value.action==='delete'?{}:{archived:value.action==='archive'}),expectedUpdatedAt:value.expectedUpdatedAt,expectedArchivedAt:value.expectedArchivedAt});
        service.peers.reconcileChat(hostId,result);
        return json(200,result);
      }
      if (url.pathname === '/api/chats/index' && req.method === 'GET') {
        const info=remote.info(),lastSyncAt=new Date().toISOString();
        const includeArchived=url.searchParams.get('includeArchived')==='1',projectCatalog=preview?.read();
        const normalize=value=>String(value??'').toLowerCase().normalize('NFKD').replace(/\p{Diacritic}/gu,'');
        const words=normalize((url.searchParams.get('query')||'').slice(0,160)).trim().split(/\s+/).filter(Boolean);
        const matches=fields=>{const values=fields.map(normalize);return words.every(word=>values.some(value=>value.includes(word)));};
        const runs=engine.visibleRuns(includeArchived);
        const local=(words.length?runs.filter(run=>{
          const membership={...chatMembership(run),...(preview?preview.membership(run,projectCatalog):{})};
          return matches([run.title,membership.workspaceName,membership.projectName,run.schedule?.provider,run.schedule?.model,run.schedule?.name,run.archivedAt?'Archived':'']);
        }):runs).slice(0,1000).map(r=>({id:r.id,chatId:r.id,hostId:info.hostId,local:true,title:r.title,titleRevision:r.titleRevision,trigger:r.trigger,chatType:r.chatType,provider:r.schedule.provider,model:r.schedule.model,reasoningEffort:r.schedule.reasoningEffort,serviceTier:r.schedule.serviceTier,status:r.status,createdAt:r.createdAt,updatedAt:r.updatedAt,lastActivityAt:chatActivityAt(r),operation:operationTiming(r),archivedAt:r.archivedAt||null,archived:!!r.archivedAt,unansweredQuestionCount:(r.userQuestions||[]).filter(q=>q.status==='pending').length,attentionRequired:needsAttention(r),failureEventAt:['failed','interrupted'].includes(r.status)?r.failureEventAt||r.updatedAt:null,failureReviewedAt:r.failureReviewedAt||null,...chatMembership(r),...(preview?preview.membership(r,projectCatalog):{}),scheduleName:r.trigger==='chat'?'':r.schedule.name,destinationName:info.label}));
        const peer=service.peers?await service.peers.index({force:url.searchParams.get('force')==='1'}):{items:[],hosts:[],partial:false};
        const items=[...local,...peer.items.filter(item=>(includeArchived||!item.archivedAt)&&(!words.length||matches([item.title,item.workspaceName,item.projectName,item.provider,item.model,item.scheduleName,item.destinationName,item.archivedAt?'Archived':'',item.cached?'Offline':''])))].sort((a,b)=>String(b.updatedAt).localeCompare(String(a.updatedAt))||a.hostId.localeCompare(b.hostId)||a.chatId.localeCompare(b.chatId));
        return json(200,{items,hosts:[{id:info.hostId,name:info.label,online:true,lastSyncAt},...peer.hosts],partial:peer.partial});
      }
      if (url.pathname === '/api/chat-view') {
        const run=engine.getRun(url.searchParams.get('id'));
        const before=url.searchParams.has('beforeEvent')?Number(url.searchParams.get('beforeEvent')):undefined;
        const body=performanceDiagnostics.measureSync('http.chat-view.assemble',()=>{const view={...remoteRun(run,0,engine.permissions,before),...(preview?preview.membership(run):{}),schedule:run.schedule,storage:storagePaths(home,run)};return before===undefined?chatDelta(run,view,url.searchParams.get('cursor')):view;});
        return json(200,body);
      }
      if (url.pathname === '/api/state') {
        let body;
        try { body=await stateCache.get(url.search,()=>{
        let projection;
        const state=performanceDiagnostics.measureSync('http.state.assemble', () => {
        const projectSnapshot=preview.snapshot(),workspaceProjects=preview.get(engine,projectSnapshot),contextCatalog=integrations.decorateCatalog(context.get());
        const runs=engine.listRuns(),schedules=engine.schedules.list();
        const displaySchedules=[
          {...settings.get(),name:'Default workspace',ref:{defaults:true}},
          ...schedules.filter(schedule=>!schedule.error).map(schedule=>({...schedule,ref:{scheduleId:schedule.id}})),
          ...runs.map(run=>({...run.schedule,ref:{runId:run.id}}))
        ].map(schedule=>permissionSchedule(schedule,contextCatalog)).filter(Boolean).map(permissionDisplaySchedule);
        const displayRuns=runs.map(run=>({id:run.id,schedule:permissionDisplaySchedule(run.schedule),chatPermission:run.chatPermission,chatPermissionRevision:run.chatPermissionRevision,providerHome:run.providerHome||(['copilot','claude'].includes(run.schedule.provider)?engine.providers[run.schedule.provider]?.dataDirectory?.():undefined)}));
        const workspaceIds=new Set([...displaySchedules,...displayRuns.map(run=>run.schedule)].map(schedule=>schedule.context?.workspaceId));
        projection={runs:displayRuns,schedules:displaySchedules,defaults:[...workspaceIds].map(id=>[id,workspacePermissionDefaults(id,projectSnapshot.config)]),preserveInheritedDefaults:engine.permissions.preserveInheritedDefaults};
        return {
        hostName:remote.info().label,hostId:remote.info().hostId,computerAccess:service.computerAccess.get(),
        workspaceProjects,
        ...(desktopPreview?{desktopPreview:{...workspaceProjects,designDemo:!!designReminders,remoteDesktopViewer:previewRemoteDesktop}}:{}),
        attention:service.desktopAttention(),updates:service.updates?.status()||null,
        schedules, runs: runs.map(run => url.searchParams.has('summaries') ? {...runSummary(run),...workspaceProjects.memberships[run.id],trigger:run.trigger,usage:run.usage,schedule:{id:run.schedule.id,name:run.schedule.name,provider:run.schedule.provider,model:run.schedule.model,workspace:run.schedule.workspace}} : ({ ...withoutDeepSeekHistory(run), ...workspaceProjects.memberships[run.id], storage: storagePaths(home, run) })), providerSteeringMediaTypes:Object.fromEntries(Object.entries(engine.providers).map(([id,provider])=>[id,provider.acceptedSteeringMediaTypes||[]])),providerSteering:Object.fromEntries(Object.entries(engine.providers).map(([id,provider])=>[id,typeof provider.steer==='function'])),providerStatus: catalog.value, providerStatuses: providerStatuses(),questionAttachmentMediaTypes:Object.fromEntries(Object.keys(adapters).map(id=>[id,questionAttachmentMediaTypes.filter(type=>adapters[id]?.acceptedMediaTypes?.includes(type))])),attachmentMediaTypes:Object.fromEntries(Object.keys(adapters).map(id=>[id,adapters[id]?.acceptedMediaTypes||[]])),mcpStatusProviders:Object.keys(adapters).filter(id=>typeof adapters[id]?.mcpStatus==='function'),mcpLoginProviders:['copilot','codex','claude'].filter(id=>typeof adapters[id]?.mcpLogin==='function'),
        permissions: engine.permissions.get(),
        home, life: designReminders?{enabled:true,configured:true,ready:true,identity:designReminders.identity,capabilities:[],synthetic:true}:life.get(), settings: settings.get(), context: contextCatalog, standup: standup.get(), browserAvailable: !!browser, schedulerErrors, recoveryErrors: engine.recoveryErrors || [], ...hostPlatformMetadata(), version: packageVersion,
        scheduler: { running: true, background, message: background ? 'The desktop host keeps running when its window is closed. Quit Proteus stops execution. The computer must be awake.' : 'Schedules run while this host process is running.' }
      };
        });
        // postMessage clones before yielding. Only the worker resolves display
        // paths, hashes permission contexts and serializes the complete response.
        return performanceDiagnostics.measure('http.state.project',()=>performanceDiagnostics.measureSync('http.state.transfer',()=>stateProjection.serialize({...projection,state})));
        }); }
        catch(error) {
          const codes=['STATE_PROJECTION_FAILED','STATE_WORKER_UNAVAILABLE','STATE_PROJECTION_BUSY','STATE_PROJECTION_TIMEOUT','STATE_WORKER_ERROR','STATE_WORKER_EXIT','STATE_CACHE_BUSY'];
          const code=codes.includes(error.code)?error.code:'STATE_ASSEMBLY_FAILED';
          stateDisplayFailure={code,at:new Date().toISOString(),activeProjections:stateProjection.pending.size,activeSnapshots:stateCache.active.size};
          activity.log('warning','state.display-failed','State display projection failed.',stateDisplayFailure);
          return json(503,{error:'State display is temporarily unavailable. Retry the refresh.',code,retryAfterMs:1000});
        }
        res.writeHead(200,{'Content-Type':'application/json'});res.end(body);return;
      }
      if (url.pathname === '/api/mnemosyne' && req.method === 'GET') return json(200, await service.mnemosyne.snapshot());
      if (url.pathname === '/api/mnemosyne/control' && req.method === 'POST') return json(200, await service.mnemosyne.control(await body(req)));
      if (url.pathname === '/api/mnemosyne/logs' && req.method === 'GET') return json(200, service.mnemosyne.logs(url.searchParams.get('job'),url.searchParams.get('stream')||'out'));
      if (['/api/omi','/api/transcription'].includes(url.pathname) && req.method === 'GET') return json(200, { ...await omi.status(), schedules: engine.schedules.list().filter(isOmiSchedule) });
      if (['/api/omi/settings','/api/transcription/settings'].includes(url.pathname) && req.method === 'POST') {
        const value = await body(req); const saved = await omi.saveSettings(value.settings, value.expectedRevision); notify(); return json(200, saved);
      }
      if (['/api/omi/prepare','/api/transcription/prepare'].includes(url.pathname) && req.method === 'POST') {
        const value = await body(req); const schedules = omi.prepareSchedules(engine.schedules, value.expectedRevision, value.area); notify(); return json(200, { schedules });
      }
      if (['/api/omi/logs','/api/transcription/logs'].includes(url.pathname) && req.method === 'GET') return json(200, omi.logs(url.searchParams.get('job'), url.searchParams.get('stream') || 'out', url.searchParams.get('limit') || 50));
      if (url.pathname === '/api/life' && req.method === 'POST') {
        const value = await body(req); const saved = await life.save(value.settings || value, value.expectedRevision); notify(); return json(200, saved);
      }
      if(url.pathname==='/api/life/ask'&&req.method==='GET')return json(200,service.lifeAskHost.view());
      if(url.pathname==='/api/life/workspace'&&req.method==='GET')return json(200,service.lifeAskHost.workspace());
      if(url.pathname==='/api/life/home'&&req.method==='POST'){
        const value=await body(req),home=life.homeAssistant;
        if(value.action==='view')return json(200,await home.view({refresh:value.refresh===true}));
        if(value.action==='configure')return json(200,await home.configure(value));
        if(value.action==='disconnect')return json(200,await home.disconnect(value));
        if(value.action==='execute')return json(200,await home.execute(value));
        throw Error('Unknown Home Assistant operation.');
      }
      if(url.pathname==='/api/life/reminders-agent'&&req.method==='POST')return json(200,await reminderCommand(life,await body(req),null));
      if(url.pathname==='/api/life/home-agent'&&req.method==='POST')return json(200,await homeCommand(life,await body(req),null));
      if(designReminders&&req.method==='POST'&&['/api/life/data','/api/life/action'].includes(url.pathname)){
       const args=await body(req);
       if(url.pathname==='/api/life/data')return json(200,args.section==='reminders'?designReminders.read(args.query):{identity:designReminders.identity,data:{},counts:{},nutrition:{}});
       if(!args.action?.startsWith('reminders.'))throw Error('Only synthetic Reminders actions are available in this demo.');
       return json(200,designReminders.write(args.action.slice(10),args.input,args.idempotencyKey));
      }
      if(url.pathname==='/api/scratchpad/settings'&&req.method==='GET')return json(200,scratchpad.settings());
      if(url.pathname==='/api/scratchpad/settings'&&req.method==='POST')return json(200,await scratchpad.configure(await body(req)));
      if(url.pathname==='/api/scratchpad/migrate-paths'&&req.method==='POST')return json(200,await scratchpad.migratePaths(await body(req)));
      if(url.pathname==='/api/scratchpad'&&req.method==='POST')return json(200,await scratchpad.handle(await body(req,PASTED_ASSET_REQUEST_LIMIT)));
      if(url.pathname==='/api/life/document-reference'&&req.method==='POST'){const value=await body(req);return json(200,service.lifeAskHost.documentReference(value.documentId,value.accountId,context.config().workspaces.map(w=>w.id)));}
      if(url.pathname==='/api/life/workspace'&&req.method==='POST'){const value=await body(req);if(value.action==='ensure')return json(200,service.lifeAskHost.ensureLifeProject(value.kind));if(value.action==='set-folder')return json(200,service.lifeAskHost.setWorkspaceFolder(value.folder));throw Error('Unknown Life workspace action.');}
      if(url.pathname==='/api/life/ask'&&req.method==='POST'){const value=await body(req);return json(200,await service.lifeAskHost.save(value.settings,value.expectedRevision));}
      if (['/api/life/backup-verify','/api/life/setup-plan','/api/life/setup-apply'].includes(url.pathname)) return json(410, {error:'Life now connects through the website API. Sign in from Setup; database administration is not available here.'});
      if (url.pathname === '/api/life/data' && req.method === 'POST') { const value = await body(req); return json(200, await life.data(value.section, value.query || {})); }
      if (url.pathname === '/api/life/instant-messages' && req.method === 'POST') { const value=await body(req);return json(200,await life.instantMessages(value.command,value.input||{},value.identity)); }
      if (url.pathname === '/api/life/remote-desktop' && req.method === 'POST') {
        if (!service.getRemoteDesktopSettings) return json(404,{error:'Remote Desktop settings belong to the owning desktop.'});
        return json(200,await (await service.getRemoteDesktopSettings()).handle(await body(req)));
      }
      if (url.pathname === '/api/life/action' && req.method === 'POST') {
        const value=await body(req,30*1024*1024),input=value.input||{};
        if(['reminders.import.preview','reminders.import.apply'].includes(value.action)){
          const local={context:{workspaces:context.config().workspaces},workspaceProjects:preview.read()};
          const peers=(service.peers?.list()||[]).filter(peer=>!peer.paused&&peer.status==='online').flatMap(peer=>{
            try{return [service.peers.workspaceState(peer.hostId)];}catch{return [];}
          });
          const workspaces=new Set(),projects=new Map();
          for(const owner of [local,...peers]){
            const available=new Set((owner.context?.workspaces||[]).map(row=>row.id));
            for(const id of available)workspaces.add(id);
            for(const row of owner.workspaceProjects?.projects||[])if(available.has(row.workspaceId)&&!projects.has(row.id))projects.set(row.id,{id:row.id,workspaceId:row.workspaceId});
          }
          input.routing={workspaces:[...workspaces].sort(),projects:[...projects.values()].sort((a,b)=>a.id.localeCompare(b.id))};
        }
        const result=await life.action(value.action,input,value.idempotencyKey,value.identity);notify();return json(200,result);
      }
      if (url.pathname === '/api/life/evidence' && req.method === 'POST') { const value=await body(req); return json(200, await life.evidence(value.attachmentId, value.identity)); }
      if(url.pathname==='/api/workspace-explorer/pdf'&&req.method==='GET'){
        const bytes=workspaceExplorer.pdf(Object.fromEntries(url.searchParams));res.setHeader('Content-Security-Policy',"default-src 'none'; frame-ancestors 'self'; object-src 'self'");res.writeHead(200,{'Content-Type':'application/pdf','Content-Length':bytes.length,'Cache-Control':'no-store'});return res.end(bytes);
      }
      if (url.pathname.startsWith('/api/workspace-explorer/') && req.method === 'POST') {
        const action=url.pathname.split('/').at(-1),value=await body(req,['paste','import-image'].includes(action)?PASTED_ASSET_REQUEST_LIMIT:undefined);
        if(!['roots','browse','preview','read-copy','mutate','resolve-link','save','paste','import-image'].includes(action))throw Error('Unknown file browser action.');
        const controller=new AbortController();res.once('close',()=>controller.abort());
        return json(200,await workspaceExplorer[{'resolve-link':'resolveLink','import-image':'importImage','read-copy':'readCopy',preview:'documentPreview'}[action]||action](value,{signal:controller.signal}));
      }
      if (url.pathname === '/api/workspace-files/roots' && req.method === 'GET') return json(200, workspaceFiles.roots());
      if (url.pathname === '/api/workspace-files/list' && req.method === 'POST') return json(200, workspaceFiles.list(await body(req)));
      if (url.pathname === '/api/workspace-files/folder' && req.method === 'POST') return json(200, workspaceFiles.createFolder(await body(req)));
      if (url.pathname === '/api/workspace-files/read' && req.method === 'POST') return json(200, workspaceFiles.read(await body(req)));
      if (url.pathname === '/api/workspace-files/create' && req.method === 'POST') return json(200, workspaceFiles.createMarkdown(await body(req)));
      if (url.pathname === '/api/navigation-preferences' && req.method === 'POST') {
        return json(200, navigationPreferences(settings, await body(req,4096)));
      }
      if (url.pathname === '/api/provider-picker' && req.method === 'POST') {
        return json(200, manageProviderPicker(await body(req,16384)));
      }
      if (url.pathname === '/api/settings' && req.method === 'POST') {
        const value = await body(req); const old = settings.get();
        if(value.settings?.updateCoordinator&&JSON.stringify(value.settings.updateCoordinator)!==JSON.stringify(old.updateCoordinator))await (await import('./services/updates/update-coordinator.js')).updateCoordinatorConfiguration(value.settings,catalogs);
        for(const [provider,options] of Object.entries(value.settings?.internetSearches||{})){
          if(JSON.stringify(old.internetSearches?.[provider])===JSON.stringify(options))continue;
          const metadata=await catalogs[provider]?.get(),model=metadata?.models?.find(m=>m.id===options.model);
          if(!model||metadata.stale||metadata.error)throw new Error('Refresh the '+provider+' model catalog before saving its Internet Search defaults.');
          validateModelOptions(options,model);
        }
        const saved = settings.save(value.settings, value.expectedRevision);
        if(JSON.stringify(old.preferences?.computerOrder)!==JSON.stringify(saved.preferences?.computerOrder)){notify();remote.changed();}
        if(JSON.stringify(old.preferences?.providerPicker)!==JSON.stringify(saved.preferences?.providerPicker)){notify();remote.changed();}
        engine.historyCache.configure(saved.resources);
        if (JSON.stringify(old.workspace) !== JSON.stringify(saved.workspace)) {
          const config = context.config();
          context.mutate(config => Object.assign(config.workspaces.find(w => w.id === config.defaultWorkspaceId), saved.workspace), config.revision);
        }
        return json(200, saved);
      }
      if (url.pathname === '/api/context' && req.method === 'GET') return json(200, integrations.decorateCatalog(context.get(url.searchParams.get('workspaceId') || undefined)));
      if (url.pathname === '/api/context/preview' && req.method === 'POST') { const value = await body(req); return json(200, contextPlan(context.get(value.workspaceId), value)); }
      if (url.pathname === '/api/context/refresh' && req.method === 'POST') { const value = await body(req); const result = await context.refreshAsync({workspaceId:value.workspaceId,root:value.root}); notify(); return json(200,result); }
      if (url.pathname === '/api/chat/context/refresh' && req.method === 'POST') return json(200,await refreshNewChatContext(await body(req)));
      if (url.pathname === '/api/context' && req.method === 'POST') {
        const value = await body(req);
        if(value.action==='reorder-workspaces'){const result=context.reorderWorkspaces(value.ids,value.expectedRevision);notify();remote.changed();return json(200,result);}
        if (value.action === 'favorite') { const result = context.favorite(value.id, value.enabled, value.expectedRevision, value.workspaceId); notify(); return json(200, result); }
        if (value.action === 'import-workspace') { const result = context.importConfiguration(value,value.expectedRevision); context.scanPending = false; await context.refreshAsync({workspaceId:result.copiedWorkspaceId}); notify(); return json(200,{...context.get(result.copiedWorkspaceId),copiedWorkspaceId:result.copiedWorkspaceId}); }
        if (value.action === 'copy-workspace') { const result = context.copyWorkspace(value.workspaceId, value.name, value.expectedRevision); engine.permissions.copyWorkspace(value.workspaceId, result.copiedWorkspaceId); if(context.scanPending){context.scanPending=false;await context.refreshAsync();} notify(); return json(200, {...context.get(result.copiedWorkspaceId),copiedWorkspaceId:result.copiedWorkspaceId}); }
        if (value.action === 'save-workspace') {
          let removedApprovalFolders = [];
          if(value.configuration?.approvals){
            const selected = context.scope(value.workspaceId), incoming = value.configuration.approvals;
            if (Array.isArray(incoming.folders)) removedApprovalFolders = selected.approvals.folders.filter(folder=>!incoming.folders.some(next=>next.path===folder.path)).map(folder=>folder.path);
            const approvals = {...selected.approvals,...incoming};
            value.configuration.approvals = approvals;
          }
          const result = context.mutate(config => { const profile = context.scope(value.workspaceId,config); const allowed = ['name','cwd','additionalDirectories','libraryFolders','universalFolders','documents','modes','favorites','workspaceFiles','defaults','discovery','approvals']; for (const key of allowed) if (Object.hasOwn(value.configuration || {},key)) profile[key] = structuredClone(value.configuration[key]); }, value.expectedRevision);
          if (value.configuration?.approvals) engine.permissions.configureWorkspace(value.workspaceId,context.scope(value.workspaceId).approvals,{replaceFolders:value.replaceApprovalFolders===true,replaceRules:value.replaceApprovalRules===true,removedFolders:removedApprovalFolders});
          if (context.scanPending) { context.scanPending = false; await context.refreshAsync({workspaceId:value.workspaceId}); }
          engine.recheckPermissions(); notify(); return json(200, { ...context.get(value.workspaceId), revision: result.revision });
        }
        if (value.action === 'import') { context.importWorkspace(value.file,value.expectedRevision);if(context.scanPending){context.scanPending=false;await context.refreshAsync();}notify();return json(200,context.get(value.workspaceId)); }
        const result = context.mutate(config => {
          const scoped = context.scope(value.workspaceId, config);
          if (value.action === 'mode') {
            if (!context.get(value.workspaceId).entries.some(entry => entry.id === value.id)) throw new Error('Context entry no longer exists.');
            scoped.modes[value.id] = value.mode;
            if (value.mode === 'universal' && !preview) scoped.libraryFolders = [...new Set([...scoped.libraryFolders, ...context.get(value.workspaceId).entries.find(entry => entry.id === value.id).roots])];
          } else if (value.action === 'add-folders') {
            if (value.library) scoped.libraryFolders.push(...value.folders);
            else {
              const profile = config.workspaces.find(w => w.id === value.workspaceId);
              if (!profile) throw new Error('Workspace not found.');
              profile.additionalDirectories.push(...value.folders);
            }
          } else if (value.action === 'universal-folder') {
            scoped.universalFolders = scoped.universalFolders.filter(folder => folder !== value.folder);
            if (value.enabled) scoped.universalFolders.push(value.folder);
          } else if (value.action === 'remove-folder') {
            const profile = config.workspaces.find(w => w.id === value.workspaceId);
            if (value.library) { scoped.libraryFolders = scoped.libraryFolders.filter(root => root !== value.folder); scoped.universalFolders = scoped.universalFolders.filter(root => root !== value.folder); }
            else if (!profile || profile.cwd === value.folder) throw new Error('Choose another command folder before removing it.');
            else profile.additionalDirectories = profile.additionalDirectories.filter(root => root !== value.folder);
          } else if (value.action === 'document') scoped.documents.push({ path: value.file, kind: value.kind });
          else if (value.action === 'workspace') {
            if (value.create) config.workspaces.push({ id: 'workspace-' + Date.now().toString(36), name: value.name, cwd: value.cwd, additionalDirectories: [] });
            else {
              const profile = config.workspaces.find(w => w.id === value.workspaceId);
              if (!profile) throw new Error('Workspace not found.');
              Object.assign(profile, { name: value.name, cwd: value.cwd, additionalDirectories: [...new Set([profile.cwd, ...profile.additionalDirectories])].filter(root => root !== value.cwd) });
              if (value.makeDefault) config.defaultWorkspaceId = profile.id;
            }
          } else throw new Error('Unknown context action.');
        }, value.expectedRevision);
        const defaultProfile = result.workspaces.find(profile => profile.id === result.defaultWorkspaceId);
        const currentSettings = settings.get();
        settings.save({ ...currentSettings, workspace: { cwd: defaultProfile.cwd, additionalDirectories: defaultProfile.additionalDirectories } }, currentSettings.revision);
        if (context.scanPending) { context.scanPending = false; await context.refreshAsync({workspaceId:value.workspaceId}); }
        notify(); return json(200, context.get(value.workspaceId));
      }
      if (url.pathname === '/api/standup' && req.method === 'POST') {
        const value = await body(req);
        return json(200, value.action === 'present' ? standup.present(value.current) : value.action === 'generate' ? standup.generate(value.expectedRevision) : standup.save(value.settings, value.expectedRevision));
      }
      if (url.pathname === '/api/run-context' && req.method === 'POST') {
        const value = await body(req); const run = engine.getRun(value.runId);
        if(value.action==='set-auto-refresh'){
          if(typeof value.enabled!=='boolean')throw Error('Choose whether to refresh sources automatically.');
          if(!run.schedule.context||['queued','running','awaiting_input'].includes(run.status)||engine.running.has(run.id))throw Error('Choose an idle chat with captured sources.');
          if(value.expectedUpdatedAt!==run.updatedAt)throw Error('Chat changed. Reload Chat Details before saving.');
          if(run.schedule.autoRefreshSources!==value.enabled){
            run.schedule={...run.schedule,autoRefreshSources:value.enabled};
            engine.event(run,'system',value.enabled?'Automatic source refresh enabled for future turns.':'Automatic source refresh disabled for future turns.');
          }
          return json(200,{ok:true,enabled:value.enabled});
        }
        await refreshRunSources({engine,context},run,{selection:value,apply(snapshot,old){
          run.initialSchedule ??= structuredClone(run.schedule);
          run.contextHistory ??= []; if (old) run.contextHistory.push(old);
          for (const event of run.events) if (event.role === 'assistant' && !event.agentName) event.agentName = agentName(run);
          run.schedule = { ...run.schedule, context: snapshot, workspace: snapshot.workspace };
          engine.event(run, 'system', 'Workspace context refreshed for the next turn. Existing conversation history is retained.');
        }});
        return json(200, { ok: true });
      }
      // One action for a provider that rejected selected agents before starting:
      // drop exactly those agents from this chat's captured sources and resend the
      // original request. Other sources, workspace defaults and history are unchanged.
      // Raw bytes only for files a message in this chat actually references. Served
      // as octet-stream so HTML/SVG can never execute at the app origin; the client
      // decides what is safe to preview.
      if (url.pathname === '/api/chat-attachment' && req.method === 'GET') {
        const file = readChatAttachment(url.searchParams.get('chatId'), url.searchParams.get('sha256'));
        res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'private, no-store', 'Content-Disposition': 'attachment', 'X-Proteus-Media-Type': file.mediaType, ...(file.createdAt?{'X-Proteus-File-Created':file.createdAt}:{}),...(file.modifiedAt?{'X-Proteus-File-Modified':file.modifiedAt}:{}), 'X-Proteus-File-Name': encodeURIComponent(file.name) });
        // Stream from disk: saved attachments have no size cap. The digest is checked first.
        file.verify();res.setHeader('Content-Length',String(file.size));fs.createReadStream(file.path).on('error',()=>res.destroy()).pipe(res); return;
      }
      if (url.pathname === '/api/chat-recovery/without-agents' && req.method === 'POST') return json(200, await retryWithoutAgents(await body(req)));
      if (url.pathname === '/api/export' && req.method === 'POST') {
        const value = await body(req); return json(200, exportTranscript(home, engine.getRun(value.runId), value.format));
      }
      if (url.pathname === '/api/permissions' && req.method === 'POST') {
        const value = await body(req);
        if (['grant-chat-folder','revoke-chat-folder'].includes(value.action)) {
          const permissionContext = engine.setChatFolder(value.runId,value.folder,value.access,value.action==='revoke-chat-folder',value.expectedContextId,value.expectedChatRevision);
          return json(200,{permissionContext,permissionRevision:engine.permissions.get().revision});
        }
        if (value.action === 'revoke-chat-rule') {
          const permissionContext = engine.revokeChatRule(value.runId, value.ruleId, value.expectedContextId, value.expectedChatRevision, value.expectedRequestId);
          return json(200, { permissionContext, permissionRevision: engine.permissions.get().revision });
        }
        if (value.action === 'set-chat-read-only') {
          const permissionContext = engine.setChatReadOnly(value.runId, value.enabled, value.expectedContextId, value.expectedChatRevision, value.expectedRequestId);
          return json(200, { permissionContext, permissionRevision: engine.permissions.get().revision });
        }
        if (value.action === 'set-chat-mode') {
          const context = engine.setChatPermission(value.runId, value.mode, value.expectedContextId, value.expectedChatRevision, value.expectedRequestId);
          return json(200, { permissionContext: context, permissionRevision: engine.permissions.get().revision });
        }
        if (typeof value.expectedRevision !== 'string') throw new Error('Reload permissions before saving.');
        if (value.action === 'revoke') engine.permissions.revoke(value.id, value.expectedRevision);
        else if (value.action === 'set-mode') {
          const schedule = value.runId ? engine.getRun(value.runId).schedule : value.scheduleId ? engine.prepareSchedule(engine.schedules.get(value.scheduleId)) : value.defaults === true ? engine.prepareSchedule(settings.get()) : null;
          if (!schedule) throw new Error('Choose a saved run, schedule, or default workspace.');
          if (engine.permissions.describe(schedule).id !== value.expectedContextId) throw new Error('Workspace configuration changed. Review its folders and integrations before authorizing.');
          engine.permissions.setMode(schedule, value.mode, value.expectedRevision);
        } else throw new Error('Unknown permission action.');
        engine.recheckPermissions(); return json(200, engine.permissions.get());
      }
      if (url.pathname === '/api/preview' && req.method === 'POST') { const value = await body(req); return json(200, { nextRuns: nextRuns(value.cron, value.timezone) }); }
      if(url.pathname==='/api/schedule-selection'&&req.method==='POST'){const value=await body(req);try{const current=engine.schedules.get(value.scheduleId);if(value.action!=='clear-owner-override')throw Error('Choose a provider override action.');const next=clearOwnerSelection(current);await service.scheduleControl.preflight(next);const saved=engine.schedules.save(next,value.expectedRevision);engine.emit('change');return json(200,{...saved,revision:revision(saved)});}catch(error){activity.scheduleError({scheduleId:value.scheduleId,action:'clear-provider-override',code:error.code});throw error;}}
      if(url.pathname==='/api/schedule-capabilities'&&req.method==='POST'){
        const schedule=await body(req),result=resolveExecutionCapabilities(schedule);
        if(result.supported&&schedule.executionPermissions?.sandboxedCommands)result.runtime=await qualifyScopedCommandRuntime();
        return json(200,result);
      }
      if(url.pathname==='/api/schedule-access/preflight'&&req.method==='POST'){
        const {scheduleId,expectedRevision}=await body(req,4000),schedule=engine.schedules.get(scheduleId);
        if(revision(schedule)!==expectedRevision)throw Error('The schedule changed. Refresh before checking tools.');
        const resolved=inspectSchedule(service,{...schedule,accessOverlay:undefined});
        const registry=service.managedConnections?.registry;
        const managed=(schedule.managedConnections||[]).map(({name})=>{
          try{return {name,binding:registry.capture({ownerId:registry.ownerId,workspaceId:resolved.managedConnectionWorkspaceId,names:[name]})[0]};}
          catch{return {name};}
        });
        const review=reviewFutureScheduleAccess(schedule,{revision:expectedRevision,sourcePins:resolved.sources,mcpNames:resolved.mcpServerNames,managed});
        return json(200,{sources:resolved.sources.map(({name,kind,missing})=>({name,kind,missing:!!missing})),mcpServerNames:resolved.mcpServerNames,connections:review.connections,mode:resolved.effectivePermissions.mode,needsReview:review.rows.some(row=>row.state!=='eligible')});
      }
      if(url.pathname==='/api/schedule-access/revoke'&&req.method==='POST'){const value=await body(req);try{const current=engine.schedules.get(value.scheduleId);const saved=engine.schedules.save(revokeScheduleAccess(current,value.grantId),value.expectedRevision);engine.recheckPermissions();engine.emit('change');return json(200,{...saved,revision:revision(saved)});}catch(error){activity.scheduleError({scheduleId:value.scheduleId,action:'revoke-access',code:error.code});throw error;}}
      if (url.pathname === '/api/schedule-access/review' && req.method === 'POST') {
        return json(200,engine.scheduleAccessReview(await body(req,4000)));
      }
      if (url.pathname === '/api/schedule-access/future' && req.method === 'POST') {
        const value=await body(req,24000),current=engine.schedules.get(value.scheduleId),expected=revision(current);
        if(value.expectedRevision!==expected)throw Error('The schedule changed. Open a fresh review.');
        const review=futureScheduleAccessReview(service,current);
        if(value.action==='view')return json(200,review);
        const saved=saveFutureScheduleAccess(engine,current,review,value);
        return json(200,{...saved,revision:revision(saved)});
      }
      if (url.pathname === '/api/schedules' && req.method === 'GET' && url.searchParams.has('id')) {
        const schedule=engine.schedules.get(url.searchParams.get('id'));
        return json(200,{...schedule,revision:revision(schedule)});
      }
      if (url.pathname === '/api/schedules' && req.method === 'POST') {
        const { schedule:requested, expectedRevision } = await body(req);
        let schedule=requested;
        try {
        try{const current=engine.schedules.get(schedule?.id);schedule=ownerSelectionUpdate(current,schedule);}catch(error){if(error.code!=='ENOENT')throw error;}
        validateSchedule(schedule);
        if(schedule.contextSelection||schedule.workspaceSources||schedule.executionPermissions)resolveScheduleContext(schedule,context,engine.permissions);
        if(schedule.ownerSelectionOverride){const metadata=await catalogs[schedule.provider]?.get(true),model=metadata?.models?.find(row=>row.id===schedule.model);if(!metadata?.available||metadata.stale||!model)throw Error('Refresh the destination provider catalog and choose its model before saving.');validateModelOptions(schedule,model);}
        if(schedule.executionPermissions?.sandboxedCommands&&schedule.provider!=='codex')await qualifyScopedCommandRuntime();
        const saved=engine.schedules.save(schedule, expectedRevision);
        return json(200, {...saved,revision:revision(saved)});
        } catch(error) {
          if(/^[a-z0-9][a-z0-9-]{0,79}$/.test(schedule?.id||''))activity.scheduleError({scheduleId:schedule.id,action:'save',code:error.code});
          throw error;
        }
      }
      if (url.pathname === '/api/schedules/delete' && req.method === 'POST') {
        return json(200, engine.deleteSchedule(await body(req, 4000)));
      }
      if (url.pathname === '/api/import' && req.method === 'POST') {
        const { schedules } = await body(req); if (!Array.isArray(schedules)) throw new Error('Expected an array of schedules.');
        const existing = new Set(engine.schedules.list().map(s => s.id)); const seen = new Set();
        for (const schedule of schedules) {
          validateSchedule(schedule); if (existing.has(schedule.id) || seen.has(schedule.id)) throw new Error(`Schedule already exists: ${schedule.id}`); seen.add(schedule.id);
        }
        for (const schedule of schedules) engine.schedules.save({ ...schedule, enabled: false });
        return json(200, { imported: schedules.length, enabled: false });
      }
      if(url.pathname==='/api/subagents'&&req.method==='GET'){const run=engine.getRun(url.searchParams.get('id')),agentId=url.searchParams.get('agentId'),before=url.searchParams.has('before')?Number(url.searchParams.get('before')):undefined;return json(200,run.subagents?.some(row=>row.id===agentId)?subagentPage(run,agentId,before):engine.delegation.page(run.id,agentId,before));}
      if(url.pathname==='/api/shared-draft'&&req.method==='POST'){const value=await body(req);if(!['get','save'].includes(value.action))throw Error('Choose a draft action.');return json(200,value.action==='save'?await service.sharedDrafts.save(value):service.sharedDrafts.get(value));}
      if (url.pathname === '/api/run' && req.method === 'POST') return json(200, engine.runSchedule(await body(req)));
      if (url.pathname === '/api/chat-title' && req.method === 'POST') {
        const value = await body(req);
        return json(200, engine.renameChat(value.id, value.title, value.expectedTitleRevision));
      }
      if(url.pathname==='/api/attachments'&&req.method==='POST'){
        const value=await body(req),deviceId='local-desktop',providerId=value.id?engine.getRun(value.id).schedule.provider:value.providerId;
        if(value.action==='begin'){
          if(value.providerId!==providerId||!adapters[providerId]?.acceptedMediaTypes)throw new Error(`${providerId} cannot receive ${value.mediaType} attachments.`);
          if(!value.id&&!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value.draftId||''))throw new Error('Choose a valid chat draft.');
          return json(200,await attachments.begin({chatId:value.id||'draft:'+value.draftId,deviceId,messageId:value.messageId,providerId,name:value.name,mediaType:value.mediaType,size:value.size,sha256:value.sha256,...attachmentDates(value)}));
        }
        if(value.action==='chunk')return json(200,await attachments.chunk({uploadId:value.uploadId,deviceId,index:value.index,dataBase64:value.dataBase64}));
        if(value.action==='finish')return json(200,await attachments.finish({uploadId:value.uploadId,deviceId}));
        if(value.action==='authorize')return json(200,await remote.attachmentConsents.authorize({...(value.id?{chatId:value.id}:{draftId:value.draftId}),deviceId,messageId:value.messageId,providerId,attachments:value.attachments,acceptedMediaTypes:adapters[providerId]?.acceptedMediaTypes||[]}));
        throw new Error('Unknown attachment action.');
      }
      if (url.pathname === '/api/chat' && req.method === 'POST') {
        let value = await body(req);value={...value,inputOrigin:localInputOrigin(value.inputOrigin,service)};
        const run = await withChatStartBoundary(beginCreate => service.startSharedSetup(value, async () => {
        const project=value.purpose==='update'?null:preview?.projectFor(value);if(project&&(desktopPreview||value.projectId||value.workspaceId))value={...value,workspaceId:project.workspaceId};
        if(value.fileReferences&&value.purpose)throw Error('Start an ordinary user chat to share workspace references.');
        const fileReferences=prepareFileReferences(workspaceExplorer,value.fileReferences);
        if(fileReferences.length&&!value.prompt?.trim())value={...value,prompt:'Review the attached workspace references.'};
        const files=Array.isArray(value.attachments)?value.attachments:[],schedule=await buildChatSchedule(value,{attachmentOnly:files.length>0});
        if(!files.length){beginCreate();const run=engine.createRun(schedule,'chat',null,{inputOrigin:value.inputOrigin,setupId:value.setupId,fileReferences});if(project)preview.associate(run,project,engine);return run;}
        if(files.length>chatAttachmentLimits.maxBatchFiles||!value.consentId||!value.draftId||!value.messageId||value.providerId!==schedule.provider)throw new Error('Review the exact files and named provider before sending.');
        await remote.attachmentConsents.verify({consentId:value.consentId,draftId:value.draftId,messageId:value.messageId,providerId:schedule.provider,deviceId:'local-desktop',attachmentIds:files});
        beginCreate();
        const run=engine.createRun(schedule,'chat',null,{deferStart:true,attachmentOnly:!schedule.prompt.trim(),inputOrigin:value.inputOrigin,setupId:value.setupId,fileReferences});if(project)preview.associate(run,project,engine);let prepared;
        try{prepared=await remote.attachmentConsents.prepareSend({consentId:value.consentId,draftId:value.draftId,chatId:run.id,messageId:value.messageId,providerId:schedule.provider,deviceId:'local-desktop',attachmentIds:files});engine.startDeferredRun(run.id,{proofId:prepared.proofId,attachmentIds:files,messageId:value.messageId});return run;}
        catch(error){if(prepared)await remote.attachmentConsents.releaseProof(prepared.proofId).catch(()=>{});engine.discardDeferredRun(run.id);throw error;}
        }));return json(200,run);
      }
      const match = url.pathname.match(/^\/api\/runs\/([a-f0-9-]+)\/(clear-question|answer-question|reply|resume|cancel|send|edit-queued|remove-queued|steer-queued|recover|file-reference)$/);
      if (match && req.method === 'POST') {
        let value = await body(req); const [, id, action] = match;value={...value,inputOrigin:localInputOrigin(value.inputOrigin,service)};
        if(action==='file-reference')return json(200,previewChatReference(workspaceExplorer,engine.getRun(id),value.referenceId));
        if(action==='clear-question')return json(200,clearQuestionFromQueue(engine,id,value.questionId));
        if (action === 'answer-question') return json(200,await answerQuestionWithAttachments(engine,id,value,'local-desktop'));
        if (action === 'reply') return json(200, await replyWithAttachments(engine,id,value,'local-desktop'));
        if (action === 'send' && typeof value.prompt === 'string' && /^\/mcp\s+auth(?:\s|$)/i.test(value.prompt.trim())) {
          const run = engine.getRun(id); const provider = engine.providers[run.schedule.provider];
          if (!provider?.mcpLogin) throw new Error('This provider does not support MCP sign-in through Proteus. Sign in on the owning computer, then refresh connections.');
          if (!openExternal) throw new Error('Use MCP connections in chat details to open the sign-in link.');
          if ([...engine.running.values()].some(slot=>slot.id!==id&&engine.getRun(slot.id).schedule.provider===run.schedule.provider)&&!provider.sessions) throw new Error('Wait for this provider’s active chats before signing in.');
          const name = value.prompt.trim().replace(/^\/mcp\s+auth\s*/i, '').trim();
          if (!name) throw new Error('Use /mcp auth <server>, or Manage connections in chat details.');
          if (run.events.some(e => e.data?.delivery?.id === value.messageId && value.messageId)) return json(200, run);
          const configured = Object.keys(provider.selectedMcp(run));
          const named = run.schedule.context?.entries.filter(e => e.kind === 'mcp' && e.name.toLowerCase() === name.toLowerCase()).map(e => e.runtimeName).filter(Boolean) || [];
          const matches = configured.filter(key => key.toLowerCase() === name.toLowerCase() || named.includes(key));
          if (matches.length !== 1) throw new Error('Choose an exact server from MCP connections: ' + configured.join(', '));
          engine.event(run, 'user', value.prompt, {delivery:{id:value.messageId,state:'delivered'}});
          try { const result = await provider.mcpLogin(run, matches[0]);
            if (result.authorizationUrl) await openExternal(result.authorizationUrl);
            engine.event(run,'system',result.authorizationUrl ? 'MCP sign-in opened in the host browser. Finish signing in, refresh MCP connections, then continue or steer this chat to retry.' : 'MCP connection restored. Continue or steer this chat to retry.');
          } catch(error) { engine.event(run,'system','MCP sign-in failed: '+error.message); throw error; }
          return json(200, run);
        }
        if(action==='recover'){
          if(value.action==='retry-without-agents')return json(200,await retryWithoutAgents({runId:id,expectedFailureEventAt:value.expectedFailureEventAt}));
          if(value.modelOptions){const run=engine.getRun(id),options=chatModelOptions(value.modelOptions);if(value.action!=='continue')throw Error('Choose Continue chat to change model settings.');if(run.schedule.provider!=='rehearsal'){const catalog=await catalogs[run.schedule.provider]?.get(),model=catalog?.models?.find(item=>item.id===options.model);if(!model)throw Error('Selected model is unavailable. Refresh models and choose an available model.');validateModelOptions(options,model);}value.modelOptions=options;}
          return json(200,await engine.recovery.command(id,value));
        }
        if (action === 'send') {
          try {
          const run = engine.getRun(id);
          if (value.modelOptions && value.mode !== 'steer') {
            const options = chatModelOptions(value.modelOptions);
            if (run.schedule.provider !== 'rehearsal') {
              const catalog = await catalogs[run.schedule.provider]?.get();
              const model = catalog?.models?.find(m => m.id === options.model);
              if (!model) throw new Error('Selected model is unavailable. Refresh models and choose an available model.');
              validateModelOptions(options, model);
            }
          }
          if(value.messageId&&run.events.some(event=>event.data?.delivery?.id===value.messageId))return json(200,run);
          const fileReferences=prepareFileReferences(workspaceExplorer,value.fileReferences);
          const files=Array.isArray(value.attachments)?value.attachments:[];
          if(files.length){
            if(files.length>chatAttachmentLimits.maxBatchFiles||!value.messageId||!value.consentId||value.providerId!==run.schedule.provider)throw new Error('Review the exact files and named provider before sending.');
            const prepared=await remote.attachmentConsents.prepareSend({consentId:value.consentId,chatId:run.id,messageId:value.messageId,providerId:run.schedule.provider,deviceId:'local-desktop',attachmentIds:files});
            try{return json(200,await sendHumanMessage(value.draftRevision,id,value.prompt,value.mode||'queue',value.messageId,value.modelOptions,{proofId:prepared.proofId,attachmentIds:files},undefined,value.inputOrigin,fileReferences));}
            catch(error){await remote.attachmentConsents.releaseProof(prepared.proofId).catch(()=>{});throw error;}
          }
          return json(200, await sendHumanMessage(value.draftRevision,id, value.prompt, value.mode, value.messageId, value.modelOptions,undefined,undefined,value.inputOrigin,fileReferences));
          }catch(error){
            const recorded=engine.getRun(id).events.some(event=>event.data?.delivery?.id===value.messageId);
            return json(400,{error:error.message,code:recorded?'SEND_UNCONFIRMED':'SEND_REJECTED'});
          }
        }
        if (action === 'edit-queued') return json(200,engine.editQueued(id,value.messageId,value.prompt,value.expectedPrompt));
        if (action === 'steer-queued') return json(200,await engine.steerQueued(id,value.messageId));
        if (action === 'remove-queued') return json(200, engine.removeQueued(id, value.messageId));
        if (action === 'resume') {
          if(value.modelOptions){
            const run=engine.getRun(id),options=chatModelOptions(value.modelOptions);
            if(run.schedule.provider!=='rehearsal'){
              const catalog=await catalogs[run.schedule.provider]?.get(),model=catalog?.models?.find(item=>item.id===options.model);
              if(!model)throw new Error('Selected model is unavailable. Refresh models and choose an available model.');
              validateModelOptions(options,model);
            }
            return json(200,await sendHumanMessage(value.draftRevision,id,value.prompt,'queue',value.messageId,options,undefined,undefined,value.inputOrigin));
          }
          // Modern remote clients include an idempotent delivery ID even when
          // resuming an ended turn. Preserve it and let the owner choose queue/start.
          if(value.messageId)return json(200,await sendHumanMessage(value.draftRevision,id,value.prompt,value.mode||'queue',value.messageId,undefined,undefined,undefined,value.inputOrigin));
          return json(200, engine.resume(id, value.prompt,{inputOrigin:value.inputOrigin}));
        }
        engine.cancel(id); return json(200, { ok: true });
      }
      if(url.pathname==='/api/managed-connections'){
        if(req.method==='GET')return json(200,service.managedConnections.snapshot());
        if(req.method==='POST')return json(200,await service.managedConnections.action(await body(req)));
      }
      if (url.pathname === '/api/integrations') {
        if(req.method==='GET')return json(200,integrations.snapshot());
        const value=await body(req);
        if(value.action==='favorite'){const workspace=context.config().workspaces.find(row=>context.get(row.id).entries.some(entry=>entry.id===value.id));if(!workspace)throw Error('This source is no longer in the source library.');context.favorite(value.id,value.enabled,value.expectedRevision,workspace.id);notify();return json(200,integrations.snapshot());}
        if(value.action==='refresh-sources'){await context.refreshAsync({});notify();return json(200,integrations.snapshot());}
        if(value.action==='save')return json(200,await integrations.save(value.id,value.profile,value.expectedRevision));
        if(['check','recover'].includes(value.action))return json(200,await integrations.check(value.id,{recover:value.action==='recover'}));
        throw new Error('Unknown integration action.');
      }
      if (url.pathname === '/api/mcp' && req.method === 'POST') {
        const value = await body(req); const run = engine.getRun(value.runId);
        const provider = engine.providers[run.schedule.provider];
        if (!provider?.mcpStatus) throw new Error('This provider does not report selected MCP connection status through Proteus.');

        if(integrations.pending.has(run.schedule.provider))throw new Error('A connection check is already in progress for this provider.');
        return await integrations.withProvider(run.schedule.provider,async()=>{
        if (value.action === 'login') {
          if(typeof provider.mcpLogin!=='function')throw new Error('This provider does not support MCP sign-in through Proteus. Sign in on the owning computer, then refresh connections.');
          const result = await provider.mcpLogin(run, value.server);
          if (result.authorizationUrl && value.openOnMac) {
            if (!openExternal) throw new Error('Open Proteus on the host computer to finish browser sign-in.');
            await openExternal(result.authorizationUrl); return json(200, {server:result.server,status:result.status,openedOnMac:true});
          }
          return json(200, result);
        }
        if (value.action !== 'status') throw new Error('Unknown MCP connection action.');
        const result=await provider.mcpStatus(run);integrations.observe(run,result.servers);return json(200,result);
        });
      }
      if (url.pathname === '/api/usage' && req.method === 'POST') return json(200, await usage.get((await body(req)).force === true));
      if (url.pathname === '/api/provider' && req.method === 'POST') { const value = await body(req); const selectedCatalog = value.provider ? catalogs[value.provider] : catalog; if (!selectedCatalog) throw new Error('Provider catalog is unavailable.'); const result = await selectedCatalog.get(value.force !== false); if(desktopPreview&&selectedCatalog===catalogs.codex)preview.initializeProviderDefaults(settings,result); notify(); remote.changed(); return json(200, result); }
      if (url.pathname === '/api/openrouter/connection' && req.method === 'POST') {
        if (adapters.openrouter!==openrouter) return json(404,{error:'OpenRouter is unavailable on this owner.'});
        if (openrouter.sessions.size) throw Error('Wait for OpenRouter work to finish before changing its connection.');
        await openRouterCredentials.configure(await body(req,4096));
        await catalogs.openrouter.pending;
        const result=await catalogs.openrouter.get(true);
        notify();remote.changed();return json(200,result);
      }
      if (url.pathname === '/api/deepseek/connection' && req.method === 'POST') {
        if (adapters.deepseek!==deepseek) return json(404,{error:'DeepSeek is unavailable on this owner.'});
        const value=await body(req,4096);
        if (deepSeekConnectionChanging) throw Error('DeepSeek connection setup is already in progress.');
        if (deepseek.sessions.size) throw Error('Wait for DeepSeek work to finish before changing its connection.');
        deepSeekConnectionChanging=true;
        try {
          await deepSeekCredentials.configure(value);
          await catalogs.deepseek.pending;
          const result=await catalogs.deepseek.get(true);
          notify();remote.changed();return json(200,result);
        } finally {
          deepSeekConnectionChanging=false;
          queueMicrotask(()=>engine.drain());
        }
      }
      if (url.pathname === '/api/provider-auth' && req.method === 'POST') {
        const value=await body(req);
        if(value.providerId==='claude'&&value.action==='setup-status')return json(200,await claudeSetupToken.credentialStatus());
        if(value.providerId==='claude'&&value.action==='status'&&claudeSetupToken.status().mode==='setup-token'){
          const status=await catalogs.claude.get();
          return json(200,{providerId:'claude',state:status.available&&!status.error?'connected':'failed'});
        }
        if(value.providerId==='claude'&&value.action==='setup-select'){
          const checkIdle=()=>{if(providerAuth.isActive('claude')||claude.sessions.size||claude.metadata.quotaPending||[...engine.running.values(),...engine.backgroundRuns.values()].some(slot=>slot&&engine.getRun(slot.id).schedule.provider==='claude'))throw Error('Wait for active Claude work to finish before changing authentication.');};
          checkIdle();
          await catalogs.claude.pending;
          checkIdle();
          if(value.mode==='setup-token'){
            const setupTokenProbe=await claudeSetupToken.probeEnvironment(claude.options.command||claudeExecutable());
            checkIdle();
            const verified=await claude.status({setupTokenProbe});
            if(!verified.available||verified.error)throw Error('Claude could not verify the saved setup token. The selected sign-in remains active.');
          }
          checkIdle();
          const saved=claudeSetupToken.select(value.mode);
          usage.invalidate('claude',{drop:true});
          const status=await catalogs.claude.get(true);notify();
          return json(200,{...saved,connection:{providerId:'claude',state:status.available&&!status.error?'connected':status.authenticationRequired?'idle':'failed'},error:status.authenticationRequired?null:status.error||null});
        }
        if(value.providerId==='claude'&&value.action==='status')return json(200,providerAuth.status('claude',catalogs.claude?.value));
        if(value.providerId==='claude'&&['start','install-runtime'].includes(value.action)&&claudeSetupToken.status().mode==='setup-token')throw Error('Replace the separate Claude setup token in Keychain or switch to Claude Code sign-in.');
        return json(200,await providerAuth.handle(value));
      }
      if (url.pathname === '/api/chat-image' && req.method === 'POST') {
        const value = await body(req);
        return json(200, readChatImage(engine.getRun(value.id), value.source));
      }
      if (url.pathname === '/api/markdown' && req.method === 'POST') {
        const { file, image, workspaceId } = await body(req);
        const roots = [...context.roots(), ...context.config().documents.map(doc => path.dirname(doc.path)), settings.get().workspace.cwd, ...settings.get().workspace.additionalDirectories, ...engine.schedules.list().filter(s => !s.error).flatMap(s => [s.workspace.cwd, ...s.workspace.additionalDirectories])];
        if (typeof file !== 'string' || !/\.(md|markdown|base|pdf|txt|json|js|ts|py|swift|css|html|sh|c|cpp|rs|go|png|jpe?g|gif|webp)$/i.test(file) || !isWithin(file, roots)) throw new Error('Choose a Markdown file inside a configured workspace.');
        const document=readFilePreview(file,roots);
        if(!image&&mayContainBases(file,document.content)){
          let binding;
          try{binding=workspaceExplorer.reference({workspaceId:workspaceId||context.config().defaultWorkspaceId,file});}catch{/* Keep single-document rendering when no file root is available. */}
          if(binding)return json(200,{...await workspaceExplorer.documentPreview(binding),workspaceId:binding.workspaceId});
        }
        return json(200, image ? readImage({ source: image, texts: [document.content], cwd: path.dirname(file), roots }) : document);
      }
      if (req.method === 'GET' && assets[url.pathname]) {
        const [file, type] = assets[url.pathname]; res.writeHead(200, { 'Content-Type': type });const content=fs.readFileSync(path.join(root, 'public', file));res.end(type==='text/html'?content.toString().replace('<head>','<head><meta name="proteus-style-nonce" content="'+styleNonce+'">'):content);return;
      }
      json(404, { error: 'Not found.' });
    } catch (error) {
      activity.log('warning','api.failed','An application request failed validation or could not be completed.',{error});
      // Native renderer synchronization needs the same typed navigation outcome
      // as remote clients. Do not serialize arbitrary exception details/paths.
      const navigationCode=req.url?.split('?')[0]==='/api/content-tabs'&&['NAVIGATION_CONFLICT','NAVIGATION_OPERATION_CONFLICT','NAVIGATION_TAB_CLOSED','HISTORY_PAGE_REQUIRED'].includes(error.code)?error.code:undefined;
      const lifeSaveRejected=req.url?.split('?')[0]==='/api/life/action'&&[404,409,422].includes(error.status);
      const scratchRejected=req.url?.split('?')[0]==='/api/scratchpad'&&error.code==='SCRATCH_REJECTED';
      const startError=req.url?.split('?')[0]==='/api/chat'?chatStartError(error):{};
      json(400,{error:error.message,...(navigationCode?{code:navigationCode}:lifeSaveRejected?{code:'LIFE_SAVE_REJECTED'}:scratchRejected?{code:'SCRATCH_REJECTED'}:startError)});
    }
  });
  try { await new Promise((resolve, reject) => { server.once('error', reject); server.listen(port, '127.0.0.1', resolve); }); }
  catch (error) { unlock(); throw error; }
  origin = `http://127.0.0.1:${server.address().port}`;
  atomicJSON(path.join(home, 'connection.json'), { origin, token, pid: process.pid });
  const timer = timers ? setInterval(() => { void performanceDiagnostics.measure('scheduler.tick', () => engine.tick()).catch(error => engine.emit('scheduler-error', { error: error.message, at: new Date().toISOString() })); }, 1000) : null;
  const service = { readChatAttachment, mnemosyne:new MnemosyneOperations({omi,engine}), desktopControl,workspaceProjects:preview, designDemo:!!designReminders, desktopPreview:desktopPreview?preview:null, performanceDiagnostics, notify, desktopAttention:()=>[...(service.browserAttention?.()||[]),...remote.documents.list().filter(item=>!item.approvedAt).map(item=>({expiresAt:item.expiresAt,id:'document:'+item.requestId,kind:'document',title:item.deviceName+' requests '+item.title,requestId:item.requestId,path:item.path,at:new Date(Date.parse(item.expiresAt)-600000).toISOString()})),...service.attention()], attention:()=>[...integrations.consumers().filter(item=>['needs-auth','failed'].includes(item.connection)).map(item=>({id:'integration:'+item.id,kind:'connection',title:(item.profile.label||item.server)+' needs attention',section:'integrations',at:item.checkedAt})),...activity.notifications().items.filter(item=>!item.readAt&&!item.resolvedAt).map(activityAttentionItem)], browserProfiles, integrations, engine, settings, context, standup, omi, life, account, activity, workspaceFiles, workspaceExplorer, attachments, buildChatSchedule, usage, catalog, catalogs, origin, token, home, url: `${origin}/?token=${token}`, async close() {
    await service.lifeAskHost?.close();
    await service.remoteDesktopAgent?.stop({remember:false}).catch(()=>{});
    clearInterval(managedTimer);lifeOptions.powerMonitor?.removeListener?.('resume',managedWake);await service.managedConnections?.close();
    await stateProjection.close();await service.updates?.close();await service.scheduleControl?.close();await service.chatControl?.close();await desktopControl?.close();
    activity.log('info','app.stopping','Proteus is shutting down.');clearInterval(integrationTimer);await integrations.close(); if(activityTimer)clearInterval(activityTimer); if (timer) clearInterval(timer); if (catalogTimer) clearInterval(catalogTimer); await Promise.all(Object.values(catalogs).map(c => c.pending)); await providerAuth.close(); await service.sharedInference.close(); await remote.close(); let engineCloseError; try { await engine.close(); } catch (error) { engineCloseError=error; } await attachments.close(); await copilot.close(); await codex.close(); await claude.close(); await life.close?.(); await service.browserHistory?.close(); await service.sharedDrafts?.close(); let activityCloseError; try { await activity.close(); } catch (error) { activityCloseError=error; }
    for (const client of eventClients) client.end(); eventClients.clear();
    await new Promise(resolve => {
      server.close(resolve);
      // Stop accepting first, then drain sockets: incomplete requests can prevent the close callback.
      server.closeAllConnections();
    });
    await scratchpad.close();stallProfiler?.close();await performanceDiagnostics.close();
    fs.rmSync(path.join(home, 'connection.json'), { force: true }); unlock();
    if (engineCloseError) throw engineCloseError;
    if (activityCloseError) throw activityCloseError;
  } };
  service.claudeSetupToken=claudeSetupToken;
  service.attentionStore=new AttentionStore(service);
  service.scratchpad=scratchpad;
  const rawAttention=service.attention,rawDesktopAttention=service.desktopAttention;
  service.attention=()=>service.attentionStore.visible(rawAttention());
  service.desktopAttention=()=>service.attentionStore.visible(rawDesktopAttention());
  service.computerAccess=computerAccess;computerAccess.on('change',()=>{service.notify();service.remote?.changed();});
  if(browser&&(!desktopPreview||previewRemoteDesktop)&&lifeOptions.client==='desktop')service.getRemoteDesktopSettings=async()=>{
    if(!service.remoteDesktopSettings){
      const {RemoteDesktopSettings}=await import('./services/life/remote-desktop.js');
      service.remoteDesktopSettings??=new RemoteDesktopSettings({life,home,storage:lifeOptions.managedSafeStorage??lifeOptions.safeStorage,installation:()=>service.remote?.identity(),agent:previewRemoteDesktop?null:service.remoteDesktopAgent,viewerOnly:previewRemoteDesktop});
    }
    return service.remoteDesktopSettings;
  };
  service.browserHistory=new BrowserHistory(home,{hostId:()=>service.remote?.identity().hostId});
  service.contentTabs=new ContentTabs(home,{history:service.browserHistory,profiles:()=>browserProfiles.list().items,onChange:result=>{const metadata={scope:result.scope,id:result.id,revision:result.revision};for(const client of eventClients)client.write('event: content-tabs\ndata: '+JSON.stringify(metadata)+'\n\n');notify();remote?.broadcast('tabs',metadata,result.scope==='chat'?result.id:undefined);}});
  service.startSharedSetup=sharedSetupStarts(service);
  service.refreshNewChatContext=refreshNewChatContext;
  service.sharedDrafts=new SharedDrafts(home,{validate:value=>{
    if(value.kind==='reply'){engine.getRun(value.id);return;}
    if(!['workspace','project'].includes(value.scope)||!service.contentTabs.get(value.scope,value.scopeId).tabs.some(tab=>tab.id===value.id&&tab.setup))throw Error('This setup tab is no longer open in its project.');
  },changed:metadata=>remote?.broadcast('draft-text',metadata)});
  service.projectFollow = new ProjectFollow({
    validationStamp: () => fileStamp([context.file,preview.file]),
    validate: value => { if(value.scope==='project')preview.projectFor({projectId:value.id},preview.snapshot());else context.scope(value.id); },
    lookup: (value,id) => service.contentTabs.member(value.scope,value.id,id),
    changed: value => {
      const packet='event: project-follow\ndata: '+JSON.stringify(value)+'\n\n';
      for(const client of eventClients)if(!client.destroyed){if(client.writableLength>262144)client.destroy();else client.write(packet);}
      remote?.broadcastFollow(value);
    }
  });
  await preview.reconcileContentTabs(service.contentTabs,engine);
  service.tabManagement=new TabManagement(service);
  service.mutateContentTabs=async value=>{
    const prior=service.contentTabs.get(value.scope,value.id),result=await service.contentTabs.mutateAsync(value);
    const closing=(value.operations||[]).filter(op=>op.action==='close').map(op=>prior.tabs.find(tab=>tab.id===op.id)).filter(Boolean);
    for(const tab of closing)if(!service.contentTabs.list().some(current=>current.id===tab.id))await service.tabRuntime?.({action:'close',tab,source:{scope:value.scope,id:value.id}});
    return result;
  };
  service.previews=new ChatPreviews(service);
  sharedInference=service.sharedInference=new SharedInference(service);
  // Ask is opt-in and captures its Life account/host; changing accounts never retargets it.
  service.lifeAsk=new LifeAskStore(home,{identity:()=>life.api.identity(),hostId:()=>remote?.identity().hostId,hostName:()=>remote?.identity().label||'',enabled:()=>service.lifeAskHost?.enabled()===true,onAdmitted:()=>service.lifeAskHost?.wake()});
  remote = service.remote = new RemoteHost(service); activity.attach(engine,()=>remote.identity().hostId,()=>remote.identity().label); activity.log('info','app.started','Proteus started.');
  await remote.start(); relayAccountSession = life.api.identity()?.sessionId || null;
  service.lifeAskHost=new LifeAskHost(service,{timers});
  service.managedConnections=new ManagedConnectionOwner(service,{storage:lifeOptions.managedSafeStorage??lifeOptions.safeStorage,openExternal});
  integrations.managed=service.managedConnections;for(const adapter of Object.values(adapters))adapter.managedConnections=service.managedConnections.manager;
  const managedWake=()=>void service.managedConnections.tick(),managedTimer=timers?setInterval(managedWake,30000):null;
  lifeOptions.powerMonitor?.on?.('resume',managedWake);
  service.chatControl=new ChatControl(service);
  service.scheduleControl=new ScheduleControl(service);
  for(const adapter of Object.values(adapters))adapter.chatControl=service.chatControl;
  const integrationTimer=timers?setInterval(()=>void integrations.tick(),300000):null;
  const activityTimer = timers ? setInterval(()=>void activity.flush(),60000) : null;
  if(desktopPreview&&catalogs.codex)preview.initializeProviderDefaults(settings,await catalogs.codex.get());
  const refreshCatalog = () => Promise.allSettled(Object.values(catalogs).map(c => c.get())).then(() => { if(desktopPreview)preview.initializeProviderDefaults(settings,catalogs.codex?.value); notify(); remote.changed(); });
  const catalogTimer = timers ? setInterval(refreshCatalog, 60_000) : null;
  if (timers) { performanceDiagnostics.start(); void refreshCatalog(); }
  if (life.get().enabled && life.get().configured) void life.refresh().then(notify).catch(() => notify());
  service.claudeSetupTask=()=>claudeSetupToken.setupTask(claude.options.command||claudeExecutable());
  // The Remote Desktop companion exists only on an owning desktop and starts
  // only if the owner left it enabled with an installed, enrolled agent.
  if(browser&&!desktopPreview&&lifeOptions.client==='desktop'&&timers){
    const {RemoteDesktopAgent}=await import('./services/life/remote-desktop-agent.js');
    service.remoteDesktopAgent=new RemoteDesktopAgent(home);
    service.remoteDesktopAgent.resume();
  }
  return service;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const app = await startServer({ port: Number(process.env.PORT || 4317) });
  console.log(`Proteus: ${app.url}\nData: ${app.home}`);
  for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, async () => { await app.close(); process.exit(0); });
}
import {ChatPreviews} from './services/chats/chat-previews.js';
import {SharedDrafts} from './services/chats/shared-drafts.js';
import {sharedSetupStarts} from './services/chats/shared-setup.js';
