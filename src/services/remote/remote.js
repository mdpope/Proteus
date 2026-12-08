import {releaseStream} from '../../../relay/transport.mjs';
import {ReleaseTransfers,transferRoot} from '../updates/release-transfer.js';
import {journalMethod} from './command-journal-policy.js';
import {desktopSetupStatus,startDesktopSetup} from "./desktop-setup.js";
import {recaptureCreate} from '../chats/recapture-create.js';
import {chatStartError, chatStartReceipt, pairedStartingWorkspace, rejectedChatStartCode, staleChatContextCode, withChatStartBoundary} from '../chats/new-chat-context.js';
import {publishChatStreams,setChatWatch,clearChatWatch} from './chat-streams.js';
import {RemoteStateStream} from './state-stream.js';
import {RemoteOutbound} from './remote-outbound.js';
import {providerCatalogSummaries} from '../../models/model-catalog.js';
import {validateAgentSendModelOptions} from '../chats/send-model-options.js';
import {clearQuestionFromQueue} from '../chats/user-questions.js';
import {inputOrigin} from '../chats/input-origin.js';
import {attachmentDates} from '../chats/attachment-dates.js';
import {portableWebsiteNotification} from '../telemetry/website-notification.js';
import {activeTimeProviders} from '../../../public/features/chats/chat-recovery-state.js';
import {subagentSummaries,subagentPage} from '../chats/subagents.js';
import {affectedChatIds} from '../chats/delegation.js';
import {replyWithAttachments,answerQuestionWithAttachments,questionAttachmentMediaTypes} from '../chats/question-attachments.js';
import {countRunningChats} from '../../../public/services/remote/computer-identity.js';
import {chatPage} from '../chats/chat-control.js';
import { chatDelta, withoutDeepSeekHistory } from '../chats/chat-deltas.js';
import fs from 'node:fs';
import {needsAttention} from '../../../public/features/chats/attention-state.js';
import {updateObservation} from '../updates/update-observation.js';
import {startUpdateSession} from '../updates/update-session.js';
import { toolPresentation } from '../../../public/features/chats/tool-presentation.js';
import { agentName } from '../../../public/features/chats/agent-name.js';
import os from 'node:os';
import path from 'node:path';
import { randomUUID, createHash } from 'node:crypto';
import { WebSocket } from 'ws';
import QRCode from 'qrcode';
import { atomicJSON, readJSON } from '../../shared/files.js';
import { revision } from '../scheduling/schedules.js';
import { seal, unseal, secret } from './remote-crypto.js';
import { startRelay } from '../../../relay/server.js';
import {RelayAccess, usesAccountRelay} from './relay-access.js';
import { ChatDocumentApprovals } from '../chats/chat-documents.js';
import { ChatAttachmentConsents } from '../chats/chat-attachment-consent.js';
import {prepareFileReferences,previewChatReference,projectedFileReferenceEvent} from '../chats/file-references.js';
import { chatAttachmentLimits } from '../chats/chat-attachments.js';
import { RemoteCommandJournal } from './remote-command-journal.js';
import { browserHistorySettings,historyWithSavedIcons } from '../browser/browser-history.js';
import { hostPlatformMetadata } from '../../shared/host-platform.js';

const timedSync = (diagnostics, name, fn) => diagnostics ? diagnostics.measureSync(name, fn) : fn();
import {chatMembership} from '../../../public/features/chats/chat-membership.js';
const timed = (diagnostics, name, fn) => diagnostics ? diagnostics.measure(name, fn) : fn();
const pick = (value, keys) => Object.fromEntries(keys.filter(key => value?.[key] !== undefined).map(key => [key, value[key]]));
const scheduleKeys = ['id', 'name', 'enabled', 'cron', 'timezone', 'provider', 'model', 'reasoningMode', 'reasoningEffort', 'contextTier', 'serviceTier', 'workspace', 'misfire', 'prompt', 'revision', 'nextRuns', 'error', 'source', 'autoRefreshSources', 'contextSelection', 'integration', 'notifications'];
const runContext = run => ({...run.context,...run.schedule?.context});
const runWorkspace = run => chatMembership(run);
import {chatActivityAt} from '../chats/run-activity.js';
import {operationTiming} from '../chats/run-timing.js';
import {LIFE_ASK_SCOPE} from '../life/life-ask.js';
// `hello` is accepted only from scoped Life Ask devices, as an alias of life.ask.capabilities.
const LIFE_ASK_METHODS=new Set(['hello','life.ask.capabilities','life.ask.admit','life.ask.status','life.ask.revoke-self']);
export {chatActivityAt} from '../chats/run-activity.js';
// The tool signature is the owner's private stall detector and changes constantly.
const summaryProgress=progress=>{if(!progress)return undefined;const {toolSignature,...rest}=progress;return rest;};
export const runSummary = r => ({lastActivityAt:chatActivityAt(r),operation:operationTiming(r),...pick(r,['id','title','titleKind','titleRevision','trigger','chatType','status','queueReason','createdAt','updatedAt','failureReviewedAt']),...(r.progress?{progress:summaryProgress(r.progress)}:{}),archivedAt:r.archivedAt||null,archived:!!r.archivedAt,failureEventAt:['failed','interrupted'].includes(r.status)?r.failureEventAt||r.updatedAt:null,unansweredQuestionCount:(r.userQuestions||[]).filter(q=>q.status==='pending').length,attentionRequired:needsAttention(r),provider:r.schedule.provider,model:r.schedule.model,reasoningEffort:r.schedule.reasoningEffort,serviceTier:r.schedule.serviceTier,...runWorkspace(r),scheduleName:r.trigger==='chat'?'':r.schedule.name});
const entryKeys = ['id', 'name', 'description', 'kind', 'path', 'sources', 'roots', 'mode', 'scope', 'warnings', 'unsupportedAgentFields', 'error', 'missing', 'characters', 'transport', 'integrationStatus'];
const remoteEntry = entry => ({ ...pick(entry, entryKeys), ...(entry.agent ? { userInvocable: entry.agent.userInvocable } : {}) });
function remoteDraftCatalog(catalog) {
  const profile = catalog.workspaces.find(workspace => workspace.id === catalog.workspaceId);
  const workspaces = [pick(profile, ['id', 'name', 'cwd', 'additionalDirectories', 'accessOnlyWorkingFolders', 'libraryFolders', 'universalFolders', 'defaults', 'modes', 'favorites'])];
  const entries = catalog.entries.map(entry => ({
    ...pick(entry, ['id', 'kind', 'name', 'description', 'path', 'roots', 'scope', 'mode', 'defaultMode', 'missing', 'hash', 'characters', 'unsupportedAgentFields', 'transport', 'integrationStatus']),
    ...(entry.agent ? { userInvocable: entry.agent.userInvocable, agent: pick(entry.agent, ['userInvocable']) } : {}),
  }));
  return { ...pick(catalog, ['workspaceId', 'defaultWorkspaceId', 'revision', 'refreshedAt', 'favorites', 'modes', 'libraryFolders', 'universalFolders']), workspaces, entries };
}
const remoteProjects = service => { const value=service.workspaceProjects.get(service.engine);return {...value,sourceEntries:value.sourceEntries.map(remoteEntry)}; };
const mutationMethods = new Set(['terminal.create','desktop.setup.start','files.open','files.mutate','files.save','files.paste',"draft.text.save",'inference.start','inference.cancel','computer.access.update','chat.retry-without-agents','mnemosyne.control','projects.update','sources.update','browser.live.instruct','browser.history.record','browser.history.delete','browser.history.settings','tabs.mutate','tabs.manage','workspace.delete','chat.recapture','chat.start', 'chat.clear-question', 'chat.answer-question', 'chat.reply', 'chat.resume', 'chat.recover', 'chat.cancel', 'chat.send', 'chat.steer-queued','chat.edit-queued','chat.remove-queued', 'chat.review', 'chat.archive', 'chat.move', 'chat.delete', 'chat.rename', 'chat.promote', 'chat.documents.request', 'chat.attachments.begin', 'chat.attachments.chunk', 'chat.attachments.finish', 'chat.attachments.authorize', 'schedule.run', 'schedule.save', 'schedule.delete','schedule.access.review', 'context.update', 'context.refresh', 'context.mode', 'context.favorite', 'context.addFolders', 'chat.context', 'chat.permissions', 'mcp.login','integrations.check','integrations.recover', 'notifications.read','notifications.open', 'attention.clear', 'resources.action', 'connection.revoke']);
const canonical = value => Array.isArray(value) ? value.map(canonical) : value && typeof value === 'object' ? Object.fromEntries(Object.keys(value).sort().map(key => [key, canonical(value[key])])) : value;
const measuredReplies=new Set(['sync','tabs.get','tabs.history','projects.get','context.get','chat.get','provider.status','notifications.list']);
const replyKind=method=>'reply:'+(measuredReplies.has(method)?method:'other');
export const ownerChatControls = (run,engine) => ({steering:typeof engine.providers[run.schedule.provider]?.steer==='function',recovery:!!engine.recovery,...(engine.recovery?{scheduledRecovery:true,activeTimeContinuationProviders:activeTimeProviders}:{}),...(engine.allowance?{allowanceContinuation:true}:{}),steeringMediaTypes:engine.providers[run.schedule.provider]?.acceptedSteeringMediaTypes||[]});
// Fusion attribution for the visible history window plus the latest turn. Each
// turn is bounded metadata (no draft/critic content); older pages bring their own.
export function fusionTurnsFor(run,events){
  const turns=Array.isArray(run.fusionTurns)?run.fusionTurns:[],ids=new Set(events.map(event=>event.data?.fusion?.fusionId).filter(Boolean));
  return turns.filter((turn,index)=>ids.has(turn.fusionId)||index===turns.length-1);
}
function remoteEventWindow(events,end) {
  const rows=[];let bytes=0,start=end;
  while(start>0&&rows.length<100){
    const e=events[start-1];
    const row=e.data?.tool?{...e,data:{...e.data,tool:{...e.data.tool,presentation:toolPresentation(e.data.tool)}}}:projectedFileReferenceEvent(e);
    const size=Buffer.byteLength(JSON.stringify(row));
    // A large original message stays reachable as a page of its own.
    if(rows.length&&bytes+size>160*1024)break;
    rows.push(row);bytes+=size;start--;
  }
  return {start,events:rows.reverse()};
}
export function remoteRun(run, offset = 0, permissions, beforeEvent, chatControls) {
  const events=run.events;
  const end = Number.isSafeInteger(beforeEvent) && beforeEvent >= 0 ? Math.min(events.length, beforeEvent) : Math.max(0, events.length - offset); const page=remoteEventWindow(events,end),start=page.start;
  const capturedContext=runContext(run), permissionSnapshot=permissions?.snapshot?.();
  return { fusion:run.fusion,fusionTurns:fusionTurnsFor(run,page.events),fusionSelection:run.fusionSelection,fusionAvailability:run.fusionAvailability,attentionRequired:needsAttention(run),subagents:[...subagentSummaries(run),...(permissions?.delegationSummaries?.(run.id)||[])],...runWorkspace(run),lastActivityAt:chatActivityAt(run),observedAt:new Date().toISOString(), ...(chatControls?{chatControls}:{}), ...(permissions ? { permissionContext: permissions.describeRun?.(run,permissionSnapshot) || permissions.describe(run.schedule,permissionSnapshot), permissionRevision: (permissionSnapshot?.value || permissions.get()).revision } : {}), agentName: agentName(run), scheduleId:run.schedule.id,...(run.scheduleTest?{scheduleTest:pick(run.scheduleTest,['receiptId','operationId','scheduleRevision','futureScheduleRevision','settingsScope','retryOf'])}:{}), ...pick(run, ['questionQueueCleared','userQuestions','progress','appCapabilities','turns','timingPartial','id', 'title', 'titleKind', 'titleRevision', 'trigger', 'chatType', 'status', 'queueReason', 'createdAt', 'updatedAt', 'failureReviewedAt', 'pending', 'usage', 'openRouterCost', 'deepSeekCost', 'contextUsage', 'providerSessionId', 'nativeSessionPath', 'automaticApprovals', 'modelCapabilities', 'nextModelOptions', 'modelHistory','capacityRetry','allowanceContinuation','allowanceStatus','activeTimeContinuation']),archivedAt:run.archivedAt||null,archived:!!run.archivedAt,queuedMessages:(run.queuedMessages||[]).map(message=>({...pick(message,['id','prompt','at','modelOptions','editedAt']),hasAttachments:!!message.attachmentDispatch,canSteer:!events.some(event=>event.data?.delivery?.id===message.id&&event.data.fileReferences?.length)&&!!chatControls?.steering&&(!message.attachmentDispatch||!!events.find(e=>e.data?.delivery?.id===message.id)?.data?.attachments?.length&&events.find(e=>e.data?.delivery?.id===message.id).data.attachments.every(file=>chatControls.steeringMediaTypes?.includes(file.mediaType)))})),failureEventAt:['failed','interrupted'].includes(run.status)?run.failureEventAt||run.updatedAt:null,unansweredQuestionCount:(run.userQuestions||[]).filter(q=>q.status==='pending').length,attentionRequired:(run.userQuestions||[]).some(q=>q.status==='pending')||run.status==='awaiting_input'||(!run.archivedAt&&['failed','interrupted'].includes(run.status)&&!run.failureReviewedAt),
    events: page.events, eventStart: start, eventCount: events.length, earlier: start, schedule: pick(run.schedule, scheduleKeys),
    context: { ...pick(capturedContext, ['workspaceId', 'workspaceName', 'selectedIds', 'agentId', 'includeDefaults', 'baseWorkspace', 'sourceWorkspaces', 'capturedAt']), entries: (capturedContext.entries || []).map(remoteEntry) }, liveMessages: structuredClone(run.liveMessages || {}) };
}
// Explicit projection: native clients receive allowance metadata, never adapter internals.
export function remoteUsage(value) {
  const providers = {};
  for (const id of ['copilot', 'codex', 'claude']) {
    const entry = value?.providers?.[id]; if (!entry) continue;
    providers[id] = { ...pick(entry, ['provider', 'available', 'checkedAt', 'observedAt', 'stale']),
      source: {copilot:'GitHub Copilot account allowance',codex:'Codex account allowance',claude:'Claude account allowance'}[id],
      error: entry.error ? 'Account usage could not be refreshed on this computer. Check its provider connection.' : null,
      windows: (entry.windows || []).slice(0, 20).map(window => pick(window, ['id', 'label', 'remainingPercent', 'unlimited', 'resetAt', 'reportedResetAt', 'resetSource', 'windowDurationMins', 'resetNote', 'billingNote', 'expired'])) };
  }
  return {providers};
}
export function remoteState(service) {
  return timedSync(service.performanceDiagnostics, 'remote.state', () => {
  const context = timedSync(service.performanceDiagnostics,'remote.state.context',()=>service.integrations?service.integrations.decorateCatalog(service.context.get()):service.context.get()); const defaults = service.settings.get();
  const runs = timedSync(service.performanceDiagnostics,'remote.state.runs',()=>service.engine.listRuns());
  const visibleRuns = runs.filter(run=>!run.archivedAt);
  const workspaceProjects=service.workspaceProjects?remoteProjects(service):null;
  const schedules = timedSync(service.performanceDiagnostics,'remote.state.schedules',()=>service.engine.schedules.list().map(s => pick(s, scheduleKeys)));
  const state = { attention:timedSync(service.performanceDiagnostics,'remote.state.attention',()=>service.attention?.()||[]),hostName: service.remote?.config.label || os.hostname(), ...hostPlatformMetadata(),
    ...(defaults.preferences?.computerOrder&&service.remote?.config.hostId?{computerOrder:[service.remote.config.hostId,...defaults.preferences.computerOrder]}:{}),
    ...(defaults.preferences?.providerPicker?{providerPicker:defaults.preferences.providerPicker}:{}),
    appearance: {showProviderUsage:defaults.appearance?.showProviderUsage!==false,providerUsageCollapsed:defaults.appearance?.providerUsageCollapsed===true},
    ...(defaults.appearance?.showProviderUsage!==false?{providerUsage:remoteUsage({providers:service.usage?.providers})}:{}), schedules,
    ...(workspaceProjects?{workspaceProjects}:{}),
    runs: visibleRuns.slice(0, 100).map(run=>({...runSummary(run),...workspaceProjects?.memberships[run.id]})), runCount: visibleRuns.length, runCountIncludingArchived: runs.length,
    runningChatCount: countRunningChats(visibleRuns),
    attentionCount: visibleRuns.filter(needsAttention).length,
    context: { ...pick(context, ['revision', 'refreshedAt', 'rootStatus', 'defaultWorkspaceId', 'workspaces', 'universalFolders', 'libraryFolders', 'documents','modes','favorites', 'errors']), entries: context.entries.map(remoteEntry) },
    defaults: pick(defaults, ['provider', 'model', 'reasoningMode', 'reasoningEffort', 'contextTier', 'serviceTier', 'timezone', 'internetSearches']), providerStatus: service.catalog?.value || null, providerStatuses: providerCatalogSummaries(service.catalogs || {}),questionAttachmentMediaTypes:Object.fromEntries(Object.keys(service.engine.providers).map(id=>[id,questionAttachmentMediaTypes.filter(type=>service.engine.providers[id]?.acceptedMediaTypes?.includes(type))])),attachmentMediaTypes:Object.fromEntries(Object.keys(service.engine.providers).map(id=>[id,service.engine.providers[id]?.acceptedMediaTypes||[]])),mcpStatusProviders:Object.keys(service.engine.providers).filter(id=>typeof service.engine.providers[id]?.mcpStatus==='function'),mcpLoginProviders:Object.keys(service.engine.providers).filter(id=>typeof service.engine.providers[id]?.mcpLogin==='function'),capabilities:[...(service.lifeAskHost?["life.ask.view.v1"]:[]),...(service.mnemosyne?['mnemosyne.operations.v1','mnemosyne.control.v1']:[]),...(service.sharedInference?['inference.shared.v1']:[]),...(service.computerAccess?['computer.access.v1']:[]),...(service.projectFollow?['tabs.follow.v1']:[]),...(service.workspaceExplorer?['workspace.files.v1','workspace.files.v2','workspace.files.tabs.v1','chat.file-references.v1']:[]),'schedule.access-profile.v1','chat.subagents.v1','chat.agent-control.v1','remote.diagnostics.v1','chat.recapture.v1',...(service.refreshNewChatContext?['chat.context.refresh.v1']:[]),'chat.send-model-options.v1',...(service.managedConnections?['chat.managed-connections.v1']:[]),'chat.build-coordinator.v1','chat.update-coordinator.v1','chat.update-release.v1','attention.ack.v1','chat.pages.v1','chat.watch.v1','chat.delta.v1','draft.text.v1','host.platform.v1',...(service.workspaceProjects?['projects.v1','projects.move.v1','source-library.v1']:[]),'chat.paths.v1','context.auto-refresh.v1','chat.export.v1','chat.previews.v1','content-tabs.v1','chat.index.v1','chat.queue-edit.v1','integrations.health.v1','chat.review.v1','chat.lifecycle.v1','schedule.delete.v1','schedule.access.review.v1','chat.rename.v1','chat.retry-without-agents.v1','chat.attachments.view.v1','chat.internet.v1','workspaces.v1',...(service.engine.permissions?.preserveInheritedDefaults?['chat.permissions.shared.v1']:[]),'chat.permissions.folders.v1','chat.permissions.chat.v1','chat.permissions.pending.v1','chat.documents.v1','chat.attachments.v1','chat.question-attachments.v1','chat.questions.clear.v1','notifications.v1',...(service.openWebsiteNotification?['website.notifications.v1']:[]),'authenticated-revocation.v1','connection-self-revoke.v1',...(service.browserHistory?['browser.history.v1','browser.navigation.v1']:[]),...(service.liveBrowser?['browser.live.v1']:[]),...(service.projectTabThumbnail?['tabs.project-previews.v1']:[]),...(service.resources?['resources.v1']:[])],protocol: 1 };
  service.performanceDiagnostics?.stateShape?.(state);return state;
  });
}
function validateRelayURL(value) {
  const url = new URL(value);
  const local = /^(localhost|127\.0\.0\.1|\[::1\]|10\.[\d.]+|192\.168\.[\d.]+|172\.(1[6-9]|2\d|3[01])\.[\d.]+)$/.test(url.hostname) || url.hostname.endsWith('.local');
  if (!['ws:', 'wss:'].includes(url.protocol) || (url.protocol === 'ws:' && !local) || url.username || url.password || url.search || url.hash || url.pathname !== '/') throw new Error('Use wss:// for an external relay, or ws:// with a local network address.');
  return url.origin;
}
export class RemoteHost {
  constructor(service) {
    this.service = service; this.file = path.join(service.home, 'remote.json');
    this.config = readJSON(this.file, { version: 1, enabled: false, mode: 'local', port: 4318, hostId: randomUUID(), relayToken: secret(), devices: [] });
    // History operation receipts use this owner even while remote access is off.
    // Persist first-run identity without enabling a listener or pairing a device.
    if(!fs.existsSync(this.file))this.save();
    this.peers = new Map(); this.journal = []; this.epoch = randomUUID(); this.sequence = 0; this.stateStream = new RemoteStateStream(this); this.closed = false; this.status = 'disabled'; this.inflight = new Map();this.documents=new ChatDocumentApprovals({documentSource:(chatId,documentId)=>service.contentTabs.documentSource(chatId,documentId),currentRoots:run=>{const catalog=service.context.get(),id=run.schedule?.context?.workspaceId;const workspace=id?catalog.workspaces.find(item=>item.id===id):null;return workspace?[workspace.cwd,...(workspace.additionalDirectories||[]),...(workspace.universalFolders||[])]:[];}});this.attachmentConsents=new ChatAttachmentConsents(service.attachments);service.engine.attachmentConsents=this.attachmentConsents;
    this.commandJournal = new RemoteCommandJournal(service.home);
    this.runVersions=new Map();this.streamRuns=new Set();
    // Streaming text matters only to devices watching that chat, and then at a
    // readable cadence rather than per token. Other changes publish after 150 ms.
    this.changed = (run,change) => {
      const affected=affectedChatIds(run),watched=new Set();
      if(affected.length)for(const peer of this.peers.values())if(peer.device&&affected.includes(peer.runId))watched.add(peer.runId);
      for(const id of watched){
        this.runVersions.set(id,(this.runVersions.get(id)||0)+1);
        if(change?.stream)this.streamRuns.add(id);
      }
      if(change?.stream&&!watched.size)return;
      // Streamed transcript text changes only the watched chat page. Rebuilding the full
      // owner state (~1.6 MB, ~140 ms synchronous on the Electron main thread) for every
      // stream batch starved embedded browser input. Non-stream changes and the 5 s scan
      // still publish the complete state.
      if(!change?.stream)this.stateDirty=true;
      // Long watched chats cost tens of milliseconds per page assembly; space stream
      // publishes so they occupy at most ~12% of the main thread (400 ms to 2 s apart).
      const streamInterval=Math.min(2000,Math.max(400,(this.streamPublishCost||0)*8));
      if (!this.changeTimer) this.changeTimer = setTimeout(() => { this.changeTimer = null; this.lastPublishAt=Date.now(); const streamOnly=!this.stateDirty,started=performance.now(); this.publish({streamOnly}); if(streamOnly)this.streamPublishCost=performance.now()-started; }, change?.stream?Math.max(150,streamInterval-(Date.now()-(this.lastPublishAt||0))):Math.max(150,1000-(Date.now()-(this.lastFullPublishAt||0))));
    };
    service.engine.on('change', this.changed);
    this.historyChanged=()=>this.broadcast('browser.history.changed',{});service.browserHistory?.on('changed',this.historyChanged);
    this.lifecycleChanged = result => { if (result.deleted) { for (const peer of this.peers.values()) if (peer.runId === result.id) peer.runId = null; this.documents.revokeChat?.(result.id); service.contentTabs?.removeChat(result.id); this.attachmentConsents.revokeChat(result.id); void service.attachments?.revokeChat?.(result.id); } this.broadcast('chat.lifecycle', result); this.changed(); };
    service.engine.on('lifecycle', this.lifecycleChanged);
    // Also detect editor/AI changes to plain files; no filesystem secrets leave the projection.
    // Engine changes publish on their own. Assembling state costs about 70 ms on the main
    // process, so this fallback also carries batched progress at a slower pace.
    this.scan = setInterval(() => { if (this.config.enabled && [...this.peers.values()].some(p => p.device)) this.publish(); }, 5000);
  }
  save() { atomicJSON(this.file, this.config); fs.chmodSync(this.file, 0o600); }
  // Hot paths (browser navigation history, chat control, input origin) need only the
  // stable identity. info() also scans network interfaces and reads access settings, which
  // is too costly to repeat on the Electron main thread for every navigation or request.
  identity() { return { hostId: this.config.hostId, label: this.config.label || os.hostname() }; }
  addresses() {
    const now = Date.now();
    if (this.addressCache && now - this.addressCache.at < 5000 && this.addressCache.port === this.config.port) return [...this.addressCache.value];
    const value = Object.values(os.networkInterfaces()).flat().filter(i => i.family === 'IPv4' && !i.internal && /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(i.address)).map(i => `ws://${i.address}:${this.config.port}`);
    this.addressCache = { at: now, port: this.config.port, value }; return [...value];
  }
  info() { return { enabled: this.config.enabled, mode: this.config.mode, status: this.status, error: this.error || null, hostId: this.config.hostId, label: this.config.label || os.hostname(), ...hostPlatformMetadata(),...(this.service.computerAccess?{computerAccess:this.service.computerAccess.get()}:{}),
    relayURL: this.config.relayURL || '', publicURL: this.config.publicURL || '', addresses: this.addresses(), port: this.config.port,
    workspaces:this.service.context.config().workspaces.map(w=>({id:w.id,name:w.name})),devices: this.config.devices.map(d => ({ id: d.id, name: d.name, pairedAt: d.pairedAt, scope: d.scope||null, resourceAccess: d.resourceAccess === true, documentAccess:d.documentAccess===true,scratchpadAccess:d.scratchpadAccess===true,workspaceFileAccess:d.workspaceFileAccess||[],workspaceFileWriteAccess:d.workspaceFileWriteAccess||[],browserAccess:d.browserAccess===true,projectTabPreviewAccess:d.projectTabPreviewAccess===true,terminalAccess:d.terminalAccess===true,releaseAccess:d.releaseAccess===true,updateReviewAccess:d.updateReviewAccess===true,managedUpdateAccess:d.managedUpdateAccess===true, online: [...this.peers.values()].some(p => p.device?.id === d.id) })),documentRequests:this.documents.list() }; }
  deviceStatus(id){const checkedAt=new Date().toISOString(),device=this.info().devices.find(device=>device.id===id);if(!device)throw new Error('Unknown paired device.');return {device:{...device,checkedAt},checkedAt};}
  async configure(value) {
    if (typeof value.enabled !== 'boolean') throw new Error('Choose whether remote access is enabled.');
    if (!['local', 'external'].includes(value.mode || this.config.mode)) throw new Error('Choose local or external relay.');
    const next = { ...this.config, enabled: value.enabled, mode: value.mode || this.config.mode };
    if (value.label !== undefined) { if (typeof value.label !== 'string' || !value.label.trim() || value.label.trim().length > 80 || /[\x00-\x1f]/.test(value.label)) throw new Error('Enter a computer name between 1 and 80 characters.'); next.label = value.label.trim(); }
    if (value.port !== undefined) { if (!Number.isInteger(value.port) || value.port < 1024 || value.port > 65535) throw new Error('Choose a port between 1024 and 65535.'); next.port = value.port; }
    if (next.mode === 'external') {
      next.relayURL = validateRelayURL(value.relayURL || next.relayURL);
      next.publicURL = validateRelayURL(value.publicURL || next.publicURL || next.relayURL);
      if (value.relayToken) { if (!/^[a-f0-9]{64}$/.test(value.relayToken)) throw new Error('Relay token must be 64 hex characters.'); next.relayToken = value.relayToken; }
    }
    await this.stop(); this.config = next; this.error = null; this.save(); if (next.enabled) await this.start(); return this.info();
  }
  async start() {
    if (!this.config.enabled || this.closed) return;
    try {
      if (this.config.mode === 'local') this.relay = await startRelay({ port: this.config.port, bind: '0.0.0.0', token: this.config.relayToken, localNetwork: true });
      void this.connect();
    } catch (error) { this.status = 'error'; this.error = error.message; }
  }
  async connect() {
    if (!this.config.enabled || this.closed || this.socket || this.relayAttempt) return;
    const attempt = this.relayAttempt = {};
    this.status = 'connecting';
    this.outbound?.stop();this.relayClientDisconnect=false;this.releaseAdmission=null;
    const base = this.config.mode === 'local' ? `ws://127.0.0.1:${this.config.port}` : this.config.relayURL;
    const options = { headers: { Authorization: `Bearer ${this.config.relayToken}` }, maxPayload: 8_000_000, handshakeTimeout: 8000 };
    let ws;
    try {
      let protocols;
      if (usesAccountRelay(base)) {
        this.relayAccess = new RelayAccess(this.service.life?.api.relayGrant.bind(this.service.life.api), {relay:base,role:'host',host:this.config.hostId});
        protocols = await this.relayAccess.protocols();
      }
      if (this.relayAttempt !== attempt) return;
      ws = this.socket = new WebSocket(`${base}/socket?role=host&host=${this.config.hostId}`, protocols, options);
      this.relayAttempt = null;
    } catch (error) {
      if (this.relayAttempt !== attempt) return;
      this.relayAttempt = null;
      this.relayAccess?.stop();
      this.status = 'offline';this.error = error.message;
      if (!error.sessionInvalid) this.retryRelay();
      this.service.notify?.();
      return;
    }
    ws.on('open', () => { if (this.socket !== ws) return;this.status='online';this.error=null;clearTimeout(this.stableConnectionTimer);this.stableConnectionTimer=setTimeout(()=>{this.reconnectAttempt=0;},30000);this.stableConnectionTimer.unref?.();const since=this.config.offlineSince;if(since){const elapsed=Math.max(0,Math.floor((Date.now()-Date.parse(since))/1000));this.service.activity?.add('device.reconnected',{hostId:this.config.hostId,offlineSeconds:elapsed});delete this.config.offlineSince;this.save();}this.service.activity?.log('info','transport.online','Connected to the relay.',{hostId:this.config.hostId}); });
    ws.on('error', error => { if (this.socket === ws) this.error = /Unexpected server response: (401|403)\b/.test(error.message) ? 'The relay rejected this computer’s registration. Check its relay registration token or whether this computer is already connected elsewhere. To connect to another computer, use that computer’s pairing code; incoming access here is not required.' : error.message; });
    ws.on('close', (code) => {
      this.service.performanceDiagnostics?.transport({closeCode:code});
      if (this.socket !== ws) return;
      this.socket = null;
      this.relayAccess?.stop();
      if(code===4003)this.error ||= 'Private relay account authorization ended. Sign in and reconnect.';
      this.outbound?.stop();
      for(const id of this.peers.keys()){this.service.projectFollow?.removeActor(id);this.service.sharedInference?.jobs.disconnect(id);}this.peers.clear(); this.status = 'offline';this.config.offlineSince ||= new Date().toISOString();this.save();this.service.activity?.log('warning','transport.offline','Connection to the relay was interrupted.',{hostId:this.config.hostId,closeCode:code,remoteTransport:this.service.performanceDiagnostics?.snapshot().remoteTransport});
      clearTimeout(this.stableConnectionTimer);
      this.retryRelay();
    });
    ws.on('message', bytes => {
      this.service.performanceDiagnostics?.transport({direction:'receive',bytes:bytes.length});
      try {
        const message = JSON.parse(bytes);
        if (message.type === 'relay.account') {
          this.relayAccess?.maintain(ws,error=>{this.error=error.message;ws.close(4003);});
          return;
        }
        if(message.type==='relay.ready'){this.releaseAdmission=message.capabilities?.includes(releaseStream.capability)&&/^[a-f0-9]{64}$/.test(message.releaseAdmission||'') ? message.releaseAdmission : null;this.relayClientDisconnect=message.capabilities?.includes('client.disconnect.v1')===true;return;}
        if (message.type === 'connect') {
          const peer = { id: message.clientId, challenge: secret(), incoming: 0, outgoing: 0, joined: Date.now() };
          this.peers.set(peer.id, peer); this.raw(peer, { type: 'challenge', challenge: peer.challenge });
        } else if (message.type === 'disconnect') {this.outbound?.remove(message.clientId);this.service.projectFollow?.removeActor(message.clientId);this.service.sharedInference?.jobs.disconnect(message.clientId);this.peers.delete(message.clientId);}
        else { const peer = this.peers.get(message.clientId); if (peer) void this.receive(peer, message.packet).catch(() => { this.service.projectFollow?.removeActor(peer.id);this.peers.delete(peer.id); this.raw(peer, { type: 'rejected' }); }); }
      } catch { /* Reject malformed routing frames without taking the host down. */ }
    });
  }
  retryRelay() {
    if (this.closed || !this.config.enabled) return;
    const delay=Math.min(30000,1000*2**Math.min(this.reconnectAttempt||0,5))*(.75+Math.random()*.5);
    this.reconnectAttempt=(this.reconnectAttempt||0)+1;this.reconnect = setTimeout(() => void this.connect(), delay);
  }
  async accountChanged() {
    if (this.closed || !this.config.enabled || this.config.mode !== 'external' || !usesAccountRelay(this.config.relayURL)) return;
    await this.stop(); await this.start();
  }
  raw(peer, packet, kind='other') {
    if(this.peers&&this.peers.get(peer.id)!==peer&&packet.type!=='rejected')return;
    if(this.socket?.readyState!==WebSocket.OPEN)return;
    const payload=JSON.stringify({clientId:peer.id,packet});
    if(!this.outbound||this.outbound.socket!==this.socket) {
      this.outbound?.stop();
      this.outbound=new RemoteOutbound(this.socket,{
        reject:target=>{this.service.projectFollow?.removeActor(target.id);this.service.sharedInference?.jobs.disconnect(target.id);this.peers?.delete(target.id);if(!this.relayClientDisconnect||!this.outbound.control(JSON.stringify({type:'client.disconnect',clientId:target.id})))this.socket.close(1013,'Transport congestion; relay upgrade required for client isolation.');},
        sent:(size,buffered,kind)=>this.service.performanceDiagnostics?.transport({direction:'send',bytes:size,buffered,kind}),
        congested:buffered=>this.service.performanceDiagnostics?.transport({congested:true,buffered}),
      });
    }
    return this.outbound.enqueue(peer,payload,kind);
  }
  send(peer, value, method) { if(peer.device?.scope===LIFE_ASK_SCOPE&&value?.type!=='result'&&value?.type!=='revoked')return false; const seq=++peer.outgoing,box=timedSync(this.service.performanceDiagnostics,'remote.send.encrypt',()=>seal(peer.device.key,value,`${peer.prefix}:host:${seq}`));return timedSync(this.service.performanceDiagnostics,'remote.send.transport',()=>this.raw(peer,{type:'data',seq,box},value.type==='event'?value.event:value.type==='result'?replyKind(method):'other')); }
  async pairing(publicURL,{management=false,purpose}={}) {
    if (this.status !== 'online') throw new Error('Enable remote access and wait for the relay to connect.');
    // Life Ask (docs/life-ask.md): a host-created, single-use Mnemosyne invitation bound to this
    // owner's Life account. The resulting device may call only the Life Ask methods.
    if(purpose!==undefined&&purpose!=='life-ask')throw new Error('Unsupported pairing purpose.');
    const lifeAsk=purpose==='life-ask'?this.service.lifeAsk?.capabilities():null;
    if(purpose==='life-ask'&&(!lifeAsk||!lifeAsk.accountID))throw new Error('Sign in to Life on this computer before pairing Mnemosyne.');
    if(purpose==='life-ask'&&management)throw new Error('A Mnemosyne pairing cannot manage this computer.');
    const relay = validateRelayURL(publicURL || (this.config.mode === 'external' ? this.config.publicURL : this.addresses()[0] || `ws://127.0.0.1:${this.config.port}`));
    const expiresAt = new Date(Date.now() + 5 * 60_000).toISOString();
    this.invite = { key: secret(), expiresAt,resourceAccess:management===true,...(lifeAsk?{purpose,accountID:lifeAsk.accountID}:{}) };
    const capsule = { version: 1, relay, label: this.config.label || os.hostname(), hostId: this.config.hostId, key: this.invite.key, expiresAt,...(lifeAsk?{purpose}:{}) };
    const code = `proteus://pair?data=${Buffer.from(JSON.stringify(capsule)).toString('base64url')}`;
    return { code, browserURL: `https://proteus.example/remote#pair=${Buffer.from(JSON.stringify(capsule)).toString('base64url')}`, expiresAt, qr: await QRCode.toDataURL(code, { margin: 2, width: 360, errorCorrectionLevel: 'M' }) };
  }
  revoke(id) {
    this.service.sharedInference?.jobs.revoke(id);
    this.documents.revokeDevice(id);
    this.attachmentConsents.revokeDevice(id);
    void this.service.attachments.revokeDevice(id);
    this.config.devices = this.config.devices.filter(d => d.id !== id); this.save();
    for (const peer of this.peers.values()) if (peer.device?.id === id) { this.send(peer,{type:'revoked',deviceId:id});this.raw(peer, { type: 'revoked' }); this.service.projectFollow?.removeActor(peer.id);this.peers.delete(peer.id); }
    return this.info();
  }
  setResourceAccess(id, enabled) {
    if (typeof enabled !== 'boolean') throw new Error('Choose whether resource access is enabled.');
    if (!this.config.devices.some(device => device.id === id)) throw new Error('Paired device not found.');
    const previous = this.config.devices;
    this.config.devices = previous.map(device => device.id === id ? { ...device, resourceAccess: enabled } : device);
    try { this.save(); } catch (error) { this.config.devices = previous; throw error; }
    return this.info();
  }
  setBrowserAccess(id, enabled) {
    if(typeof enabled!=='boolean'||!this.config.devices.some(device=>device.id===id))throw new Error('Choose a paired device and browser viewing permission.');
    const previous=this.config.devices;this.config.devices=previous.map(device=>device.id===id?{...device,browserAccess:enabled}:device);
    try{this.save();}catch(error){this.config.devices=previous;throw error;}
    if(!enabled){this.service.liveBrowser?.clear();for(const peer of this.peers.values())peer.browserLookups?.clear();}
    return this.info();
  }
  setProjectTabPreviewAccess(id,enabled){
    if(typeof enabled!=='boolean'||!this.config.devices.some(device=>device.id===id&&!device.scope))throw Error('Choose an ordinary paired device and its project tab preview access.');
    const previous=this.config.devices;
    this.config.devices=previous.map(device=>device.id===id?{...device,projectTabPreviewAccess:enabled}:device);
    try{this.save();}catch(error){this.config.devices=previous;throw error;}
    return this.info();
  }
  projectTabPreviewsAllowed(peer){
    return !this.closed&&!!this.service.projectTabThumbnail&&this.config.devices.some(device=>device.id===peer.device?.id&&!device.scope&&device.projectTabPreviewAccess===true);
  }
  releaseTransfers(){
    return this.transferStore??=new ReleaseTransfers(transferRoot(this.service.home));
  }
  setReleaseAccess(id,enabled,field='releaseAccess'){
    if(!['releaseAccess','updateReviewAccess','managedUpdateAccess'].includes(field))throw Error('Choose a known release permission.');
    if(typeof enabled!=='boolean'||!this.config.devices.some(device=>device.id===id&&!device.scope))throw Error('Choose an ordinary paired device for release transfers.');
    const previous=this.config.devices;
    this.config.devices=previous.map(device=>device.id===id?{...device,[field]:enabled}:device);
    try{this.save();}catch(error){this.config.devices=previous;throw error;}
    if(field==='releaseAccess'&&!enabled)this.transferStore?.cancelBulk(id);
    return this.info();
  }
  setTerminalAccess(id,enabled){
    if(!this.service.remoteTerminal)throw Error('Terminal sharing is available on the owning Proteus desktop.');
    if(typeof enabled!=='boolean'||!this.config.devices.some(device=>device.id===id&&!device.scope))throw Error('Choose a paired device and its terminal access.');
    const previous=this.config.devices;
    this.config.devices=previous.map(device=>device.id===id?{...device,terminalAccess:enabled}:device);
    try{this.save();}catch(error){this.config.devices=previous;throw error;}
    return this.info();
  }
  requireBrowserAccess(peer) {
    if(this.config.devices.find(device=>device.id===peer.device?.id)?.browserAccess!==true)throw new Error('Enable View live chat browsers for this device in Connections on the computer.');
    if(!this.service.liveBrowser)throw new Error('This host does not support live browser viewing.');
  }
  setDocumentAccess(id,enabled){
    if(typeof enabled!=='boolean')throw new Error('Choose whether document viewing is enabled.');
    if(!this.config.devices.some(device=>device.id===id))throw new Error('Paired device not found.');
    const previous=this.config.devices;this.config.devices=previous.map(device=>device.id===id?{...device,documentAccess:enabled}:device);
    try{this.save();}catch(error){this.config.devices=previous;throw error;}
    if(!enabled)this.documents.revokeDevice(id);
    return this.info();
  }
  setScratchpadAccess(id,enabled){
    if(typeof enabled!=='boolean'||!this.config.devices.some(device=>device.id===id&&!device.scope))throw Error('Choose an ordinary paired device for Scratchpad sharing.');
    const previous=this.config.devices;this.config.devices=previous.map(device=>device.id===id?{...device,scratchpadAccess:enabled}:device);
    try{this.save();}catch(error){this.config.devices=previous;throw error;}
    return this.info();
  }
  setWorkspaceFileAccess(id,workspaceIds,writeIds){
    if(!Array.isArray(workspaceIds)||workspaceIds.length>100||new Set(workspaceIds).size!==workspaceIds.length)throw Error('Choose explicit workspaces for file viewing.');
    const known=this.service.context.config().workspaces;
    if(workspaceIds.some(id=>!known.some(w=>w.id===id)))throw Error('Choose existing workspaces.');
    if(!this.config.devices.some(d=>d.id===id))throw Error('Paired device not found.');
    if(writeIds!==undefined&&(!Array.isArray(writeIds)||writeIds.some(w=>!workspaceIds.includes(w))))throw Error('File editing requires explicit file viewing for the same workspace.');
    const previous=this.config.devices;this.config.devices=previous.map(d=>d.id===id?{...d,workspaceFileAccess:[...workspaceIds],workspaceFileWriteAccess:writeIds===undefined?(d.workspaceFileWriteAccess||[]).filter(w=>workspaceIds.includes(w)):[...new Set(writeIds)]}:d);
    try{this.save();}catch(error){this.config.devices=previous;throw error;}return this.info();
  }
  requireWorkspaceFiles(peer,workspaceId){
    if(!this.config.devices.find(d=>d.id===peer.device?.id)?.workspaceFileAccess?.includes(workspaceId))throw Error('Workspace file viewing is not enabled for this device and workspace on the owning computer.');
  }
  requireDocumentAccess(peer){const device=this.config.devices.find(device=>device.id===peer.device?.id);if(device?.documentAccess!==true)throw new Error('View chat documents is not enabled for this device on the computer.');}
  workspaceForFileScope(scope,id){
    if(scope==='workspace'){this.service.context.scope(id);return id;}
    if(scope==='project'){const snapshot=this.service.workspaceProjects.snapshot();return this.service.workspaceProjects.projectFor({projectId:id},snapshot).workspaceId;}
    throw Error('Workspace files must open in a workspace or project.');
  }
  workspaceFileReference(peer,tab,scope,id){
    if(tab?.type!=='document')return null;
    try{
      const file=this.service.contentTabs.documentSource(id,tab.documentId,scope);
      const grants=this.config.devices.find(device=>device.id===peer.device?.id)?.workspaceFileAccess||[];
      // Placement is not file authority. A moved viewer still needs an explicit
      // grant whose current configured roots contain its original source file.
      for(const workspaceId of grants){try{this.requireWorkspaceFiles(peer,workspaceId);return {...this.service.workspaceExplorer.reference({workspaceId,file}),title:tab.title,mediaType:tab.mediaType};}catch{}}
      return null;
    }catch{return null;}
  }
  fileTabProjection(peer,result){
    const canDocuments=this.config.devices.find(device=>device.id===peer.device?.id)?.documentAccess===true;
    return {...result,tabs:(result.tabs||[]).flatMap(tab=>{
      if(tab.type!=='document')return [tab];
      const {workspaceFile:prior,...plain}=tab,reference=this.workspaceFileReference(peer,tab,result.scope,result.id);
      return reference?[{...plain,workspaceFile:reference}]:canDocuments?[plain]:[];
    })};
  }
  reviewDocument(requestId,approved){return this.documents.review(requestId,approved,this.service.engine);}
  requireResourceAccess(peer) {
    // A connected peer may hold an older device object after a local permission change.
    const device = this.config.devices.find(device => device.id === peer.device?.id);
    if (device?.resourceAccess !== true) throw new Error('Resource access is not enabled for this device. Enable it on the host in Engine Room → Connections.');
  }
  async receive(peer, packet) {
    if (!peer.device) {
      if (Date.now() - peer.joined > 60_000) throw new Error('Authentication expired.');
      if (packet.type === 'pair') {
        if (!this.invite || Date.parse(this.invite.expiresAt) < Date.now()) throw new Error('Pairing expired.');
        const invite = this.invite; const request = unseal(invite.key, packet.box, `${peer.challenge}:pair`);
        if (typeof request.name !== 'string' || !request.name.trim() || request.name.length > 80 || this.config.devices.length >= 20) throw new Error('Invalid device.');
        const scoped=invite.purpose==='life-ask';
        if(scoped&&request.purpose!=='life-ask')throw new Error('This invitation is only for Mnemosyne Life Ask.');
        if(!scoped&&request.purpose!==undefined)throw new Error('This invitation is not for a scoped device.');
        const device = { id: randomUUID(), key: secret(), name: request.name.trim(), pairedAt: new Date().toISOString(), resourceAccess: invite.resourceAccess===true,documentAccess:false,...(scoped?{scope:LIFE_ASK_SCOPE,accountID:invite.accountID}:{}) };
        this.invite = null; this.config.devices.push(device); this.save();this.service.activity?.add('device.added',{hostId:this.config.hostId,deviceId:device.id});
        this.raw(peer, { type: 'paired', box: seal(invite.key, scoped?{...device,hostID:this.config.hostId}:device, `${peer.challenge}:paired`) }); return;
      }
      if (packet.type !== 'auth') throw new Error('Pair or authenticate first.');
      const device = this.config.devices.find(d => d.id === packet.deviceId); if (!device) throw new Error('Unknown device.');
      const value = unseal(device.key, packet.box, `${peer.challenge}:auth`);
      if (!/^[a-f0-9]{64}$/.test(value.nonce || '')) throw new Error('Invalid nonce.');
      peer.device = device; peer.prefix = `${peer.challenge}:${value.nonce}`;
      this.raw(peer, { type: 'ready', box: seal(device.key, { protocol: 1 }, `${peer.prefix}:ready`) }); return;
    }
    if (!this.config.devices.some(d => d.id === peer.device.id) || packet.type !== 'data' || packet.seq !== peer.incoming + 1) throw new Error('Invalid sequence.');
    const message = unseal(peer.device.key, packet.box, `${peer.prefix}:client:${packet.seq}`); peer.incoming = packet.seq;
    if (typeof message.id !== 'string' || !/^[a-f0-9-]{36}$/i.test(message.id)) throw new Error('Invalid request ID.');
    try { const result = await this.command(peer, message); if (this.peers.get(peer.id) === peer) this.send(peer, { type: 'result', id: message.id, result }, message.method); }
    catch (error) { if (this.peers.get(peer.id) === peer) this.send(peer, { type: 'result', id: message.id, error: error.message, ...(error.code === 'JOURNAL_BUSY' ? {code:error.code,details:error.details} : error.code==='SCRATCH_REJECTED'&&message.method==='scratchpad.command'?{code:error.code}:message.method==='chat.start'?chatStartError(error):{}) }, message.method); }
  }
  requireCommandGrants(peer, method, args) {
    if (!this.config.devices.some(device => device.id === peer.device?.id)) throw new Error('Unknown paired device.');
    // Host-enforced Life Ask scope: checked before any other grant, dispatch or journal claim.
    if(peer.device.scope===LIFE_ASK_SCOPE){if(!LIFE_ASK_METHODS.has(method))throw new Error('This device is limited to Life Ask.');return;}
    if(LIFE_ASK_METHODS.has(method))throw new Error('Life Ask requires a Mnemosyne pairing.');
    if(method==='updates.navigation'&&!this.config.devices.some(device=>device.id===peer.device.id&&!device.scope&&device.updateReviewAccess===true))throw Error('Enable review of signed update conflicts for this controller in Connections on the owning desktop.');
    if(method==='updates.managed'&&!this.config.devices.some(device=>device.id===peer.device.id&&!device.scope&&device.managedUpdateAccess===true))throw Error('Enable managed updates for this controller in Connections on the owning desktop.');
    if(method==='release.artifact'&&!this.config.devices.some(device=>device.id===peer.device.id&&!device.scope&&device.releaseAccess===true))throw Error('Enable release package transfers for this pairing in the owner’s Connections settings.');
    if(method.startsWith('scratchpad.')&&this.config.devices.find(device=>device.id===peer.device?.id)?.scratchpadAccess!==true)throw Error('Enable Read and edit Scratchpad for this device in Connections on the owning computer.');
    if(method.startsWith('files.'))this.requireWorkspaceFiles(peer,args.workspaceId);
    if((['files.mutate','files.save','files.paste'].includes(method))&&!this.config.devices.find(device=>device.id===peer.device?.id)?.workspaceFileWriteAccess?.includes(args.workspaceId))throw Error('File editing is not enabled for this device and workspace in Connections.');
    if(method.startsWith('inference.')&&method!=='inference.catalog'){if(!this.service.sharedInference)throw Error('Shared inference is unavailable.');this.service.sharedInference.authorize(peer.device.id,args.providerId);}
    if (method === 'resources.list' || method === 'resources.action') this.requireResourceAccess(peer);
    if(method==='computer.access.update'||method.startsWith('desktop.setup.'))this.requireResourceAccess(peer);
    if (method.startsWith('browser.live.')) this.requireBrowserAccess(peer);
    if(method.startsWith('terminal.')){
      if(this.closed||!this.service.remoteTerminal)throw Error('The owning desktop is unavailable for terminal access.');
      const device=this.config.devices.find(device=>device.id===peer.device?.id);
      if(device?.terminalAccess!==true||device.scope)throw Error('Enable Use terminal sessions for this device in Computer Connections on the owning computer.');
    }
    if(method==='tabs.mutate'&&this.config.devices.find(device=>device.id===peer.device?.id)?.documentAccess!==true){
      const operations=args.operations||[];
      if(operations.some(op=>op.tab?.type==='document'))this.requireDocumentAccess(peer); // New files use the checked files.open boundary.
      const ids=operations.flatMap(op=>[op.id,...(Array.isArray(op.ids)?op.ids:[])]).filter(id=>String(id||'').startsWith('document:'));
      if(ids.length){
        if(!this.service.contentTabs)this.requireDocumentAccess(peer);
        const current=this.service.contentTabs.get(args.scope,args.id).tabs;
        for(const id of ids)if(!this.workspaceFileReference(peer,current.find(tab=>tab.id===id),args.scope,args.id))this.requireDocumentAccess(peer);
      }
    }
  }
  async lifeAskCommand(peer,method,args){
    const store=this.service.lifeAsk;if(!store)throw new Error('Life Ask is unavailable on this computer.');
    if(method==='life.ask.revoke-self'){const id=peer.device.id;setImmediate(()=>this.revoke(id));return {revoked:true};} // Reply first; revocation closes this peer.
    if(method==='life.ask.capabilities'||method==='hello')return store.capabilities();
    const current=store.binding().accountID,stale=!current||peer.device.accountID!==current;
    if(method==='life.ask.status'){if(stale)throw new Error('stale-pairing: this Mnemosyne pairing belongs to a different Life account.');return store.status(args.requestIds);}
    if(stale)return {...store.reject(args,'stale-pairing',Date.now())};
    return store.admit(args,{source:'relay',deviceId:peer.device.id});
  }
  async commandDiagnostics() { return { ...await this.commandJournal.diagnostics(), activeCommands: this.inflight.size, methods: { ...this.commandCounts } }; }
  async command(peer, message) {
    const { method, args = {} } = message;
    this.requireCommandGrants(peer, method, args);
    if(method==='inference.start'&&message.id!==args.id)throw Error('Inference start identity must match its durable command identity.');
    if (!mutationMethods.has(method)) return this.execute(peer, method, args);
    if (this.closed) throw new Error('Remote host is closing.');
    this.commandCounts ??= {}; this.commandCounts[method] = (this.commandCounts[method] || 0) + 1;
    const finish = result => {
      if (method !== 'connection.revoke') this.requireCommandGrants(peer, method, args);
      if (method === 'tabs.mutate'||method==='files.open') return this.fileTabProjection(peer,result);
      return result;
    };
    const key = `${peer.device.id}:${message.id}`; const digest = createHash('sha256').update(JSON.stringify(canonical([method, args]))).digest('hex');
    const active = this.inflight.get(key);
    if (active) {
      if (active.digest !== digest) throw new Error('Request ID was already used for another command.');
      return finish(await active.task);
    }
    if (this.inflight.size >= 32) throw new Error('Remote commands are busy. Retry shortly.');
    // Install the task before asynchronous lookup/claim so concurrent retries coalesce.
    const task = Promise.resolve().then(async () => {
      let claimed;
      try { claimed = await this.commandJournal.claim(key, digest, message.issuedAt, journalMethod(method,args)); }
      catch(error) {
        if(error.code==='JOURNAL_BUSY'){
          const d=error.details||{},name=this.config.label||os.hostname();
          error.details={...d,hostId:this.config.hostId,hostName:name};
          const retry = method === 'tabs.mutate' ? ' Background tab sync will retry with backoff.' : '';
          error.message=`Remote command history is busy on ${name}: ${d.limitingCounter==='bytes'?`${d.bytes} / ${d.maxBytes} bytes`:`${d.records} / ${d.maxRecords} receipts`}; ${d.pending} unresolved. Next completed receipt expiry: ${d.nextExpiryAt||'none; unresolved actions require review'}.${retry} Recent and uncertain actions remain protected.`;
        }
        throw error;
      }
      const {previous}=claimed;
      this.requireCommandGrants(peer, method, args);
      if (previous) {
        if (previous.error) {
          const error = new Error(previous.error);
          if (method === 'chat.start') {
            const receipt = chatStartReceipt(previous);
            if (receipt.status === 'context-stale') Object.assign(error, { code: staleChatContextCode, details: { sourceId: receipt.sourceId, sourceName: receipt.sourceName } });
            if (receipt.status === 'rejected') error.code = rejectedChatStartCode;
          }
          throw error;
        }
        if (previous.pending) throw new Error('The previous command outcome is uncertain. Refresh before trying a new action.');
        if (method === 'tabs.mutate'||method==='files.open') return this.fileTabProjection(peer,previous.result);
        return previous.result;
      }
      if (this.closed) throw new Error('Remote host is closing; the command outcome is uncertain. Refresh before trying a new action.');
      let result, executionError, executionFailed = false;
      try { result = await this.execute(peer, method, args); } catch (error) { executionError = error; executionFailed = true; }
      try {
        const feedback = executionFailed && method === 'chat.start' ? chatStartError(executionError) : {};
        const failure = { error: executionError?.message || String(executionError), ...(method === 'chat.start' ? { errorCode: feedback.code || null, errorDetails: feedback.details } : {}) };
        await this.commandJournal.complete(key, digest, executionFailed ? failure : { result });
      } catch (error) {
        this.service.activity?.log('error', 'remote.command-journal', 'A remote command receipt could not be saved. Its outcome is uncertain.');
        throw new Error('The command outcome is uncertain because its receipt could not be saved. Refresh before trying a new action.', { cause: error });
      }
      if (executionFailed) throw executionError;
      return result;
    }).finally(() => { this.inflight.delete(key); this.changed(); });
    this.inflight.set(key, { digest, task }); return finish(await task);
  }

  async api(route, value) {
    const response = await fetch(this.service.origin + route, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${this.service.token}` }, body: JSON.stringify(value), signal: AbortSignal.timeout(60_000) });
    const data = await response.json();
    if (!response.ok) {
      const error = new Error(data.error || 'Host request failed.');
      if (route === '/api/chat') Object.assign(error, chatStartError(data));
      throw error;
    }
    return data;
  }

  async chatStartStatus(peer, requestId) {
    if (!/^[a-f0-9-]{36}$/i.test(requestId || '')) throw new Error('Choose the original Send request ID.');
    const receipt = await this.commandJournal.lookup(`${peer.device.id}:${requestId}`, 'chat.start');
    this.requireCommandGrants(peer, 'chat.start.status', {});
    return chatStartReceipt(receipt);
  }
  async execute(peer, method, args) {
    if(method==='tabs.project-previews'){
      if(!this.projectTabPreviewsAllowed(peer))return {allowed:false,items:[]};
      const {id,tabIds}=args;
      if(typeof id!=='string'||!id||!Array.isArray(tabIds)||tabIds.length<1||tabIds.length>8||
        tabIds.some(tabId=>typeof tabId!=='string'||!(/^[a-zA-Z0-9_:.\-]{1,256}$/).test(tabId)))throw Error('Choose a project and up to eight of its tabs.');
      if(peer.projectTabPreviewsBusy)return {allowed:true,busy:true,items:[]};
      peer.projectTabPreviewsBusy=true;
      try{
        this.service.workspaceProjects.projectFor({projectId:id});
        const descriptors=await this.service.contentTabs.browserPreviewDescriptors(id,new Set(tabIds));
        const items=(await Promise.all(descriptors.map(tab=>this.service.projectTabThumbnail(tab)))).filter(Boolean);
        if(!this.projectTabPreviewsAllowed(peer))return {allowed:false,items:[]};
        // A hidden, removed, or newly navigated tab can change while the cache is reading.
        const current=await this.service.contentTabs.browserPreviewDescriptors(id,new Set(items.map(item=>item.id)));
        if(!this.projectTabPreviewsAllowed(peer))return {allowed:false,items:[]};
        this.service.workspaceProjects.projectFor({projectId:id});
        return {allowed:true,items:items.filter(item=>current.some(tab=>tab.id===item.id&&tab.profileId===item.profileId&&tab.url===item.url))};
      }finally{peer.projectTabPreviewsBusy=false;}
    }
    if(method==='updates.managed'){
      const managed=this.service.updates?.managed;
      if(!managed)throw Error('This desktop does not support managed updates. Use an update coordinator chat.');
      return managed.owner(args.action,args,peer.device.id);
    }
    if(method==='updates.navigation'){
      const supervisor=this.service.updates,job=supervisor?.job();
      const run=job?.runId&&this.service.engine.getRun(job.runId);
      if(!job||job.id!==args.id||run?.schedule.updateSession?.controllerDeviceId!==peer.device.id||!['review-navigation','retry-navigation','decide-navigation','decision-receipt'].includes(args.action))throw Error('This pairing did not initiate the selected signed update.');
      const {updateNavigationReview}=await import('../updates/navigation-review.js');
      return updateNavigationReview(supervisor,args,null,{deviceId:peer.device.id,authorize:()=>this.requireCommandGrants(peer,method,args)});
    }
    if (method === 'release.artifact') {
      const control = this.socket;
      const grant = () => {
        this.requireCommandGrants(peer, method, args);
        if (this.peers.get(peer.id) !== peer || this.socket !== control || control?.readyState !== WebSocket.OPEN)
          throw Error('The paired release connection closed.');
      };
      if (args.action === 'open-bulk') {
        if (!this.releaseAdmission) throw Error('This relay does not advertise dedicated release transfers.');
        return this.releaseTransfers().openBulk(peer.device.id, args, {
          hostId: this.config.hostId, client: peer.id, registration: this.releaseAdmission,
          relay: this.config.mode === 'local' ? 'ws://127.0.0.1:' + this.config.port : this.config.relayURL
        }, grant);
      }
      const result = await this.releaseTransfers().command(peer.device.id, args, grant);
      return args.action === 'status' && this.releaseAdmission ? { ...result, transport: releaseStream.capability } : result;
    }
    if(method.startsWith('terminal.'))return this.service.remoteTerminal(method.slice('terminal.'.length),args,()=>this.requireCommandGrants(peer,method,args));
    if(LIFE_ASK_METHODS.has(method))return this.lifeAskCommand(peer,method,args);
    if(method==='life.ask.view')return this.service.lifeAskHost.view();
    if(method==='life.home.view'){if(!args.accountId)throw Error('Choose the current Life account.');this.service.life.homeAssistant.identity(args.accountId);return this.service.life.homeAssistant.view({refresh:args.refresh===true});}
    if(method==='life.home.execute')return this.service.life.homeAssistant.execute(args);
    if(method==='scratchpad.command'){
      const result=await this.service.scratchpad.handle(args,{remote:true});
      this.requireCommandGrants(peer,method,args);return result;
    }
    if(method==='life.ask.document'){
      const grants=this.config.devices.find(d=>d.id===peer.device?.id)?.workspaceFileAccess||[];
      const reference=this.service.lifeAskHost.documentReference(args.documentId,args.accountId,grants);
      this.requireWorkspaceFiles(peer,reference.workspaceId);return reference;
    }
    if(method==='remote.diagnostics')return this.commandDiagnostics();
    if(method.startsWith('desktop.setup.')){
      this.requireResourceAccess(peer);
      if(args.agentControl)throw Error('Guided desktop setup must be started from the human interface.');
      if(method==='desktop.setup.status')return desktopSetupStatus(this.service);
      if(method==='desktop.setup.start'){const run=await startDesktopSetup(this.service,args,{authorize:()=>this.requireResourceAccess(peer)});return {id:run.id,hostId:this.config.hostId,backend:run.backend,existing:run.existing===true};}
      throw Error('Unsupported desktop setup action.');
    }
    if(!args.agentControl&&['chat.start','chat.send','chat.reply','chat.answer-question','chat.resume'].includes(method))args={...args,inputOrigin:inputOrigin(args.inputOrigin,{hostId:this.config.hostId,deviceId:peer.device.id,client:args.inputOrigin?.client==='mobile'?'mobile':args.inputOrigin?.client==='website'?'website':'remote-desktop'})};
    if(method.startsWith('inference.')){if(!this.service.sharedInference)throw Error('Shared inference is unavailable.');return this.service.sharedInference.handle(peer,method,args);}
    const engine = this.service.engine;
    if(method==='computer.access.get')return this.service.computerAccess.get();
    if(method==='computer.access.update'){this.requireResourceAccess(peer);return this.service.computerAccess.set(args);}
    if(method.startsWith('browser.history.')){
      const history=this.service.browserHistory;if(!history)throw new Error('Browser history is unavailable on this computer.');
      const action=method.slice('browser.history.'.length);
      if(action==='suggest')return historyWithSavedIcons(this.service,await history.suggest(args),args);
      if(action==='query')return historyWithSavedIcons(this.service,await history.query(args),args);
      if(action==='record')return history.record(args);
      if(action==='delete')return history.delete(args);
      if(action==='status')return history.status();
      if(action==='sync')return history.sync(args);
      if(action==='settings'){
        return browserHistorySettings(this.service,args);
      }
      throw new Error('Unsupported history command.');
    }
    if(method.startsWith('browser.live.')){
      this.requireBrowserAccess(peer);engine.getRun(args.id);
      const live=this.service.liveBrowser;
      if(method==='browser.live.list')return {tabs:live.list(args.id)};
      if(method==='browser.live.frame'){const frame=await live.frame(args.id,args.tabId);this.requireBrowserAccess(peer);peer.liveFrames??=new Set();peer.liveFrames.add(frame.id);while(peer.liveFrames.size>40)peer.liveFrames.delete(peer.liveFrames.values().next().value);const {key,at,...result}=frame;return result;}
      if(method==='browser.live.lookup'){
        if(!peer.liveFrames?.has(args.frameId))throw Error('View this browser frame before using Lookup.');
        const hit=await live.lookup(args.id,args.frameId,args.point);this.requireBrowserAccess(peer);
        if(!hit)return null;
        const lookupId=randomUUID();peer.browserLookups??=new Map();
        peer.browserLookups.set(lookupId,{chatId:args.id,frameId:args.frameId,text:hit.text,expires:Date.now()+30_000});
        while(peer.browserLookups.size>12)peer.browserLookups.delete(peer.browserLookups.keys().next().value);
        return {lookupId,text:hit.text};
      }
      if(method==='browser.live.search'){
        const hit=peer.browserLookups?.get(args.lookupId);
        if(!hit||hit.chatId!==args.id||Date.now()>hit.expires)throw Error('The browser lookup expired. Open it again.');
        peer.browserLookups.delete(args.lookupId);
        return live.search(hit.chatId,hit.frameId,hit.text);
      }
      if(method==='browser.live.instruct'){
        if(!peer.liveFrames?.has(args.frameId))throw new Error('View this browser frame before referring to it.');
        if(typeof args.text!=='string'||!args.text.trim()||args.text.length>100000)throw new Error('Enter an instruction.');
        const prompt=args.text+live.reference(args.id,args.frameId,args.point);this.requireBrowserAccess(peer);
        if(args.mode==='answer'){const run=engine.getRun(args.id);if(run.pending?.type!=='question')throw new Error('There is no pending question to answer.');await this.api(`/api/runs/${args.id}/reply`,{requestId:args.requestId,answer:prompt});}
        else {if(!['queue','steer'].includes(args.mode))throw new Error('Choose Queue, Steer or Answer.');await this.api(`/api/runs/${args.id}/send`,{prompt,mode:args.mode,messageId:args.messageId});}
        return {runId:args.id};
      }
      throw new Error('Unsupported live browser command.');
    }

    if (method === 'sync') {
      return timed(this.service.performanceDiagnostics, 'remote.sync', () => {
      const index = this.journal.findIndex(event => event.cursor === args.cursor);
      if (index >= 0) for (const event of this.journal.slice(index + 1)) if (event.event !== 'state' && !(event.event === 'run' && (peer.summaryOnly || peer.deltaOnly)) && !(event.event === 'run.changed' && !peer.summaryOnly) && (!event.runId || event.runId === peer.runId)) this.send(peer, event);
      const state=this.stateStream.sync(peer,args,remoteState(this.service));
      return { ...state, ownerObservedAt:new Date().toISOString(), cursor: `${this.epoch}:${this.sequence}` };
      });
    }
    if (method === 'runs.page') return chatPage(this.service,args);
    if (method === 'runs.list') { const offset = Math.max(0, Math.floor(Number(args.offset) || 0)),projectCatalog=this.service.workspaceProjects?.read(); return engine.visibleRuns(args.includeArchived===true).slice(offset, offset + 100).map(run=>({...runSummary(run),...this.service.workspaceProjects?.membership(run,projectCatalog)})); }
    if(method==='connection.revoke'){if(args.deviceId&&args.deviceId!==peer.device.id)throw new Error('Only this connection can be revoked here.');this.revoke(peer.device.id);return {ok:true};}
    if(method==='attention.snapshot')return this.service.attentionStore.snapshot();
    if(method==='attention.clear')return this.service.attentionStore.clearLocal(args.snapshot);
    if(method==='notifications.list'){const result=this.service.activity?.notifications()||{items:[],preferences:{}};return {...result,items:result.items.filter(item=>item.type!=='website.notification'||result.preferences.forwardWebsiteNotifications===true).map(item=>item.type==='website.notification'?portableWebsiteNotification(item):item)};}
    if(method==='notifications.open'){if(!this.service.openWebsiteNotification)throw Error('Website notification activation is unavailable on this host.');return this.service.openWebsiteNotification(args.id);}
    if(method==='notifications.read'){const result=this.service.activity.read(args.id);this.service.notify();this.changed();return result;}
    if(method==='logs.list')return this.service.activity?.logs(args)||{items:[]};
    if(method==='logs.get')return this.service.activity.logDetail(args.id);
    if (method === 'resources.list' || method === 'resources.action') {
      this.requireResourceAccess(peer);
      if (method === 'resources.action' && !this.service.resources) throw new Error('Resource controls are unavailable.');
      const result = this.service.resources ? await (method === 'resources.list' ? this.service.resources.list() : this.service.resources.action(args)) : {supported:false,processes:[],tabs:[],observedAt:new Date().toISOString()};
      this.requireResourceAccess(peer);
      return result;
    }
    if(method==='workspace.delete'){this.requireResourceAccess(peer);return this.service.tabManagement.handle({action:'delete-workspace',...args});}
    if(method==='tabs.list'||method==='tabs.manage'){if(method==='tabs.manage')this.requireResourceAccess(peer);const result=await this.service.tabManagement.handle(method==='tabs.list'?{...args,action:'list'}:args);return result;}
    if(method==='tabs.follow'){
      if((args.state?.tabId?.startsWith('document:')||args.state?.childTabId?.startsWith('document:')))this.requireDocumentAccess(peer);
      const result=this.service.projectFollow.handle(args,peer.id,peer.device.id);
      if((result.state?.tabId?.startsWith('document:')||result.state?.childTabId?.startsWith('document:'))&&!this.config.devices.find(device=>device.id===peer.device.id)?.documentAccess)return {...result,state:null};
      return result;
    }
    if(method==='tabs.get'||method==='tabs.mutate'||method==='tabs.history'){
      if(args.scope==='project'){const snapshot=this.service.workspaceProjects.snapshot();this.service.workspaceProjects.projectFor({projectId:args.id},snapshot);for(const op of args.operations||[])if(op.action==='open'&&op.tab?.type==='chat'&&this.service.workspaceProjects.membership(engine.getRun(op.tab.chatId),snapshot.catalog).projectId!==args.id)throw new Error('This chat belongs to another project.');}
      if(args.scope==='chat')engine.getRun(args.id);
      if(args.scope==='workspace'){this.service.context.scope(args.id);for(const op of args.operations||[])if(op.action==='open'&&op.tab?.type==='chat'&&chatMembership(engine.getRun(op.tab.chatId)).workspaceId!==args.id)throw new Error('This chat belongs to another workspace.');}
      if(method==='tabs.history')return this.service.contentTabs.history(args);
      const canDocuments=this.config.devices.find(device=>device.id===peer.device.id)?.documentAccess===true;
      let result;
      if(method==='tabs.mutate'){
        let value=args;
        // A browser-only client reorders its visible subset while hidden document slots stay local to the host.
        if(!canDocuments&&Array.isArray(args.operations)){
          let projected=this.service.contentTabs.get(args.scope,args.id).tabs;
          const operations=args.operations.map(operation=>{
            if(operation.action==='open'){const existing=projected.findIndex(tab=>tab.id===operation.tab?.id);if(existing<0)projected.push(operation.tab);else projected[existing]=operation.tab;}
            else if(operation.action==='close')projected=projected.filter(tab=>tab.id!==operation.id);
            else if(operation.action==='reorder'){
              const visible=projected.filter(tab=>tab.type!=='document'||this.workspaceFileReference(peer,tab,args.scope,args.id));
              if(!Array.isArray(operation.ids)||new Set(operation.ids).size!==visible.length||operation.ids.length!==visible.length||operation.ids.some(id=>!visible.some(tab=>tab.id===id)))throw new Error('Reorder must contain each visible browser tab exactly once.');
              const ordered=operation.ids.map(id=>visible.find(tab=>tab.id===id));let index=0;projected=projected.map(tab=>visible.some(row=>row.id===tab.id)?ordered[index++]:tab);
              return {...operation,ids:projected.map(tab=>tab.id)};
            }
            return operation;
          });value={...args,operations};
        }
        if((value.operations||[]).some(op=>op.action==='close'&&this.service.contentTabs.get(value.scope,value.id).tabs.some(tab=>tab.id===op.id&&tab.type==='terminal')))this.requireResourceAccess(peer);
        // Mutation replies use the same paged history contract as tabs.get. Persist the
        // exact bounded reply for retries instead of duplicating full navigation histories.
        result=await this.service.mutateContentTabs({...value,historyLimit:Number.isSafeInteger(args.historyLimit)?Math.max(1,Math.min(200,args.historyLimit)):32});
      }else result=await this.service.contentTabs.getAsync(args.scope,args.id,{historyLimit:args.historyLimit??32});
      return this.fileTabProjection(peer,result);
    }
    if (method === 'chat.watch') { if(args.watch!=='none'||typeof args.id!=='string')throw Error('Choose a chat to stop watching.');return {cleared:clearChatWatch(peer,args.id,args.watchToken)}; }
    if (method === 'chat.get') { const run = engine.getRun(args.id); if(args.agentId)return run.subagents?.some(row=>row.id===args.agentId)?subagentPage(run,args.agentId,args.beforeEvent):engine.delegation.page(run.id,args.agentId,args.beforeEvent); if(args.watchToken!==undefined&&(typeof args.watchToken!=='string'||!/^[a-f0-9-]{36}$/i.test(args.watchToken)))throw Error('Invalid chat watch token.');if(args.watch!=='none'){setChatWatch(peer,run.id,args.watch,args.watchToken);peer.fieldDelta=args.fieldDelta==='v1';} const view={...remoteRun(run, Math.max(0, Math.floor(Number(args.offset) || 0)), engine.permissions, args.beforeEvent,ownerChatControls(run,engine)),...this.service.workspaceProjects?.membership(run),...(run.schedule.purpose==='update'?{update:updateObservation(this.service,run)}:{})};const result=args.historyCursor?chatDelta(run,view,args.historyCursor,{omitUnchanged:args.fieldDelta==='v1'}):{...view,...(!args.offset&&args.beforeEvent===undefined?chatDelta(run,view):{})};if(peer.deltaOnly&&peer.runId===run.id&&args.watch!=='none'&&result.historyCursor)peer.historyCursor=result.historyCursor;return result; }
    if(method==='chat.previews.list'||method==='chat.previews.read'){
      this.requireDocumentAccess(peer);const run=engine.getRun(args.id);
      const result=await(method.endsWith('.list')?this.service.previews.list(run):this.service.previews.read(run,args.documentId));
      this.requireDocumentAccess(peer);return result;
    }
    if(method==='chat.paths'){const run=engine.getRun(args.id);return (await import('../tools/transcripts.js')).storagePaths(this.service.home,run);}
    if(method==='chat.export'){
      const run=engine.getRun(args.id),format=args.format;if(!['markdown','json'].includes(format))throw Error('Choose Markdown or JSON.');
      const {exportTranscript}=await import('../tools/transcripts.js'),{file}=exportTranscript(this.service.home,run,format);
      if(fs.statSync(file).size>4*1024*1024)throw Error('Export exceeds 4 MiB.');
      return {name:run.id+(format==='json'?'.json':'.md'),content:fs.readFileSync(file,'utf8'),mediaType:format==='json'?'application/json':'text/markdown'};
    }
    if (method === 'chat.promote') return engine.promoteChat(args.id,args.expectedUpdatedAt);
    if (method === 'chat.rename') return this.api('/api/chat-title', pick(args, ['id', 'title', 'expectedTitleRevision']));
    if (method === 'chat.move') { const result=await this.api('/api/chat-workspace',pick(args,['id','workspaceId','projectId','expectedUpdatedAt','expectedRevision']));return result?.memberships&&Array.isArray(result.projects)?remoteProjects(this.service):result; }
    if (method === 'chat.review') return engine.reviewFailure(args.id,args.expectedFailureEventAt);
    if (method === 'chat.archive') {if(typeof args.archived!=='boolean')throw new Error('Choose Archive or Unarchive.');return engine.lifecycle(args.id,args.archived?'archive':'unarchive',pick(args,['expectedUpdatedAt','expectedArchivedAt']));}
    if (method === 'chat.delete') return engine.lifecycle(args.id,'delete',pick(args,['expectedUpdatedAt','expectedArchivedAt']));
    if (method === 'chat.documents.request') {const device=this.config.devices.find(item=>item.id===peer.device.id);if(!device)throw new Error('Device is no longer paired.');const result=this.documents.request(engine.getRun(args.id),device,args.source,args.documentId,args.fromRequestId,args.relativePath,{direct:device.documentAccess===true});if(result.status==='pending'){this.service.activity?.add('review.required',{chatId:args.id});this.service.notify?.();}return result;}
    if (method === 'chat.documents.status') {return this.documents.status(args.requestId,peer.device.id);}
    if (method === 'chat.documents.read') {return this.documents.read(args.requestId,peer.device.id,engine);}
    if (method === 'chat.documents.asset') {return this.documents.asset(args.requestId,args.assetId,peer.device.id,engine);}
    if (method === 'chat.attachments.begin') {
      const run=args.id?engine.getRun(args.id):null,providerId=run?.schedule.provider||args.providerId,accepted=engine.providers[providerId]?.acceptedMediaTypes||[];
      if(!engine.providers[providerId]?.acceptedMediaTypes)throw new Error(`${providerId} cannot receive ${args.mediaType} attachments. Choose a supported file type or provider.`);
      if(args.providerId!==undefined&&args.providerId!==providerId)throw new Error('The chat provider changed. Choose the attachment again.');
      if(!run&&!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(args.draftId||''))throw new Error('Choose a chat or a valid first-message draft.');
      return this.service.attachments.begin({chatId:run?.id||'draft:'+args.draftId,deviceId:peer.device.id,messageId:args.messageId,providerId,name:args.name,mediaType:args.mediaType,size:args.size,sha256:args.sha256,...attachmentDates(args)});
    }
    if (method === 'chat.attachments.chunk') return this.service.attachments.chunk({uploadId:args.uploadId,deviceId:peer.device.id,index:args.index,dataBase64:args.dataBase64});
    if (method === 'chat.attachments.finish') return this.service.attachments.finish({uploadId:args.uploadId,deviceId:peer.device.id});
    if (method === 'chat.attachments.authorize') {
      const run=args.id?engine.getRun(args.id):null,providerId=run?.schedule.provider||args.providerId;
      if(run&&args.providerId!==providerId)throw new Error('The chat provider changed. Review the files and destination again.');
      return this.attachmentConsents.authorize({...(run?{chatId:run.id}:{draftId:args.draftId}),deviceId:peer.device.id,messageId:args.messageId,providerId,attachments:args.attachments,acceptedMediaTypes:engine.providers[providerId]?.acceptedMediaTypes||[]});
    }
    if (method === 'chat.image') return this.api('/api/chat-image', pick(args, ['id', 'source']));
    if(method==='mnemosyne.snapshot')return this.service.mnemosyne.snapshot();
    if(method==='mnemosyne.logs')return this.service.mnemosyne.logs(args.job,args.stream);
    if(method==='mnemosyne.control'){if(args.agentControl)throw Error('Native service controls require the human operations interface.');return this.service.mnemosyne.control(pick(args,['action','expectedRevision','expectedSettingsRevision']));}
    if(method==='integrations.list')return this.service.integrations.snapshot();
    if(method==='integrations.check'||method==='integrations.recover')return this.service.integrations.check(args.id,{recover:method==='integrations.recover'});
    if (method === 'mcp.status' || method === 'mcp.login') return this.api('/api/mcp', {runId:args.id,action:method === 'mcp.login' ? 'login' : 'status',server:args.server,openOnMac:method === 'mcp.login'});
    if (method === 'provider.usage') {
      if (this.service.settings.get().appearance?.showProviderUsage === false) return {enabled:false,providers:{}};
      const value = await this.service.usage.get(args.force === true);
      if (this.service.settings.get().appearance?.showProviderUsage === false) return {enabled:false,providers:{}};
      this.changed(); return {enabled:true,...remoteUsage(value)};
    }
    if (method === 'provider.status') return this.api('/api/provider', pick(args, ['force', 'provider']));
    if (method === 'projects.get'||method === 'sources.get') return remoteProjects(this.service);
    if (method === 'projects.update'||method === 'sources.update') { await this.api('/api/workspace-projects/'+(method==='projects.update'?'projects':'sources'),args);this.changed();return remoteProjects(this.service); }
    if(method==='files.open'){
      this.requireWorkspaceFiles(peer,args.workspaceId);
      this.workspaceForFileScope(args.scope,args.scopeId);
      const preview=await this.service.workspaceExplorer.preview(args);this.requireWorkspaceFiles(peer,args.workspaceId);
      const source=this.service.workspaceExplorer.files(args.workspaceId).resolve(args.rootId,args.file);
      const tab=this.service.contentTabs.registerWorkspaceDocument({scope:args.scope,id:args.scopeId,workspaceId:args.workspaceId,file:source.resolved,title:preview.title||args.file.split('/').pop(),mediaType:preview.mediaType});
      const current=this.service.contentTabs.get(args.scope,args.scopeId);
      const existing=current.tabs.find(item=>item.id===tab.id);
      const result=await this.service.mutateContentTabs({scope:args.scope,id:args.scopeId,expectedRevision:current.revision,operations:[{action:'open',tab:existing||tab}]});
      this.requireWorkspaceFiles(peer,args.workspaceId);return this.fileTabProjection(peer,{...result,tabId:tab.id});
    }
    if(['files.roots','files.browse','files.preview','files.read-copy','files.resolve-link','files.pdf','files.mutate','files.save','files.paste','files.import-image'].includes(method)){
      const authorize=()=>{
        const writable=this.config.devices.find(d=>d.id===peer.device?.id)?.workspaceFileWriteAccess||[];
        this.requireWorkspaceFiles(peer,args.workspaceId);
        if(method==='files.mutate'&&args.source){
          this.requireWorkspaceFiles(peer,args.source.workspaceId);
          if(args.action==='move'&&!writable.includes(args.source.workspaceId))throw Error('File editing is not enabled for this device and the source workspace in Connections.');
        }
        if(['files.mutate','files.save','files.paste','files.import-image'].includes(method)&&!writable.includes(args.workspaceId))throw Error('File editing is not enabled for this device and workspace in Connections.');
      };
      authorize();
      const explorer=this.service.workspaceExplorer;let result;if(method==='files.pdf'){const bytes=explorer.pdf(args);if(bytes.length>8*1024*1024)throw Error('Remote PDF limit is 8 MB.');result={dataURL:'data:application/pdf;base64,'+bytes.toString('base64')};}else result=await explorer[{'files.resolve-link':'resolveLink','files.import-image':'importImage','files.read-copy':'readCopy','files.preview':'documentPreview'}[method]||method.slice(6)](args,{authorize});
      this.requireWorkspaceFiles(peer,args.workspaceId);if(method==='files.roots')result={...result,canWrite:this.config.devices.find(d=>d.id===peer.device?.id)?.workspaceFileWriteAccess?.includes(args.workspaceId)===true};return result;
    }
    if (method === 'context.get') {const catalog=this.service.context.get(args.workspaceId);return this.service.integrations?.decorateCatalog(catalog)||catalog;}
    if (method === 'context.update') { const result = await this.api('/api/context', args); this.changed(); return result; }
    if (method === 'context.refresh') { const result = await this.service.context.refreshAsync({workspaceId:args.workspaceId,root:args.root}); this.changed(); return result; }
    if(method==='schedule.capabilities'){const schedule=engine.schedules.get(args.id);return this.api('/api/schedule-capabilities',{...schedule,provider:args.provider||schedule.provider});}
    if (method === 'schedule.preview') return this.api('/api/preview', pick(args, ['cron', 'timezone']));
    if(method==='updates.releases'){
      if(!this.service.updates)throw Error('Updates are unavailable on this computer.');
      const identity=this.service.updates.identity();return {identity:pick(identity,['platform','arch','packaged','buildRevision']),...await this.service.updates.releases(args.channel||'stable')};
    }
    if(method==='chat.file-reference'){
      if(args.agentControl)throw Error('Reference previews belong to the human chat interface.');
      return previewChatReference(this.service.workspaceExplorer,engine.getRun(args.id),args.referenceId,{authorize:workspaceId=>this.requireWorkspaceFiles(peer,workspaceId)});
    }
    if (method === 'chat.start.status') return this.chatStartStatus(peer, args.requestId);
    if (method === 'chat.context.refresh') {
      if (this.closed) throw new Error('The owning computer is closing. Reconnect to refresh context.');
      if (args.previousStartId !== undefined && !/^[a-f0-9-]{36}$/i.test(args.previousStartId)) throw new Error('Choose the original Send request ID.');
      const value = pick(args, ['workspaceId', 'projectId', 'commandFolder', 'chatType', 'selectedIds', 'agentId', 'includeDefaults']);
      const result = await this.service.refreshNewChatContext(value, { paired: true });
      const previousStart = args.previousStartId === undefined ? undefined : await this.chatStartStatus(peer, args.previousStartId);
      this.requireCommandGrants(peer, method, args);
      return { ...result, catalog: remoteDraftCatalog(result.catalog), ...(previousStart ? { previousStart } : {}) };
    }
    if(method==='chat.recapture')return recaptureCreate(this.service,peer,args);
    if (method === 'chat.start') return withChatStartBoundary(async beginCreate => {
      if(args.fileReferences&&(args.agentControl||args.purpose))throw Error('Workspace references must be shared by a human in an ordinary chat.');
      if(args.updateRelease!==undefined){
        if(args.purpose!=='update'||args.projectId||args.workspaceId||args.commandFolder||args.attachments?.length)throw Error('A pinned update requires an unassigned coordinator without attachments.');
        const selection=args.updateRelease;
        if(!selection||typeof selection!=='object'||Array.isArray(selection)||Object.keys(selection).some(key=>!['releaseId','manifestDigest','channel'].includes(key))||typeof selection.releaseId!=='string'||!selection.releaseId||!/^[a-f0-9]{64}$/.test(selection.manifestDigest||'')||selection.channel!==undefined&&!['stable','preview'].includes(selection.channel))throw Error('Choose an exact published release and manifest digest.');
        beginCreate();const run=await startUpdateSession(this.service,{...selection,operationId:args.operationId,instructions:args.prompt},{controllerDeviceId:peer.device.id});peer.runId=run.id;return {runId:run.id};
      }
      const startArgs=pick(args,['purpose','chatType','name','prompt','inputOrigin','provider','model','reasoningEffort','contextTier','serviceTier','workspaceId','projectId','selectedIds','agentId','includeDefaults','setupId','setupScope','setupScopeId','managedConnections','managedConnectionWorkspaceId']);
      const project=startArgs.purpose==='update'?null:this.service.workspaceProjects?.projectFor(startArgs);if(project&&(args.projectId||args.workspaceId))startArgs.workspaceId=project.workspaceId;
      if(args.commandFolder)startArgs.workspace=pairedStartingWorkspace(this.service.context,startArgs.workspaceId,args.commandFolder);
      const files=Array.isArray(args.attachments)?args.attachments:[];
      if(!files.length&&!args.fileReferences){beginCreate();const run=await this.api('/api/chat',startArgs);peer.runId=run.id;return {runId:run.id};}
      const started = await this.service.startSharedSetup(startArgs, async () => {
      const fileReferences=prepareFileReferences(this.service.workspaceExplorer,args.fileReferences,{deviceId:peer.device.id,authorize:workspaceId=>this.requireWorkspaceFiles(peer,workspaceId)});
      if(fileReferences.length&&!startArgs.prompt?.trim())startArgs.prompt='Review the attached workspace references.';
      if(!files.length){
        const schedule=await this.service.buildChatSchedule(startArgs);
        beginCreate();
        const run=engine.createRun(schedule,'chat',null,{inputOrigin:args.inputOrigin,setupId:args.setupId,fileReferences});
        if(project)this.service.workspaceProjects.associate(run,project,engine);
        return run;
      }
      if(!args.consentId||!args.draftId||!args.messageId||files.length>chatAttachmentLimits.maxBatchFiles||args.providerId!==args.provider)throw new Error('Review the exact first-message files and named provider before sending.');
      const schedule=await this.service.buildChatSchedule(startArgs,{attachmentOnly:files.length>0});
      await this.attachmentConsents.verify({consentId:args.consentId,draftId:args.draftId,messageId:args.messageId,providerId:schedule.provider,deviceId:peer.device.id,attachmentIds:files});
      beginCreate();
      const run=engine.createRun(schedule,'chat',null,{deferStart:true,attachmentOnly:!schedule.prompt.trim(),inputOrigin:args.inputOrigin,setupId:args.setupId,fileReferences});if(project)this.service.workspaceProjects.associate(run,project,engine);let prepared;
      try{prepared=await this.attachmentConsents.prepareSend({consentId:args.consentId,draftId:args.draftId,chatId:run.id,messageId:args.messageId,providerId:schedule.provider,deviceId:peer.device.id,attachmentIds:files});engine.startDeferredRun(run.id,{proofId:prepared.proofId,attachmentIds:files,messageId:args.messageId});return run;}
      catch(error){if(prepared)await this.attachmentConsents.releaseProof(prepared.proofId).catch(()=>{});engine.discardDeferredRun(run.id);throw error;}
      });peer.runId=started.id;return {runId:started.id};
    });
    if (method === 'schedule.run') {
      const run = await this.api('/api/run', pick(args,['id','operationId','expectedRevision']));
      peer.runId = run.id;
      return { runId: run.id, status: run.status };
    }
    if (method==='chat.send'&&(args.fileReferences||Array.isArray(args.attachments)&&args.attachments.length)){
      if(args.agentControl)throw Error('Agent messages cannot supply human attachments.');
      const run=engine.getRun(args.id),files=Array.isArray(args.attachments)?args.attachments:[];
      if(args.messageId&&run.events.some(event=>event.data?.delivery?.id===args.messageId))return {runId:run.id};
      const fileReferences=prepareFileReferences(this.service.workspaceExplorer,args.fileReferences,{deviceId:peer.device.id,authorize:workspaceId=>this.requireWorkspaceFiles(peer,workspaceId)});
      if(!files.length){
        await engine.send(run.id,args.prompt,args.mode||'queue',args.messageId,args.modelOptions,undefined,undefined,args.inputOrigin,fileReferences);
        await this.service.sharedDrafts.clearSent({kind:'reply',id:run.id},args.prompt,args.draftRevision).catch(()=>{});
        peer.runId=run.id;
        return {runId:run.id};
      }
      if(files.length>chatAttachmentLimits.maxBatchFiles||args.providerId!==run.schedule.provider||!args.consentId||!args.messageId)throw new Error('Review the exact files and named provider before sending.');
      const prepared=await this.attachmentConsents.prepareSend({consentId:args.consentId,chatId:run.id,messageId:args.messageId,providerId:run.schedule.provider,deviceId:peer.device.id,attachmentIds:files});
      try{await engine.send(run.id,args.prompt,args.mode||'queue',args.messageId,args.modelOptions,{proofId:prepared.proofId,attachmentIds:files},undefined,args.inputOrigin,fileReferences);await this.service.sharedDrafts.clearSent({kind:'reply',id:run.id},args.prompt,args.draftRevision).catch(()=>{});peer.runId=run.id;return {runId:run.id};}
      catch(error){await this.attachmentConsents.releaseProof(prepared.proofId).catch(()=>{});throw error;}
    }
    if(['draft.text.get','draft.text.save'].includes(method)){if(args.agentControl)throw Error('Draft text belongs to the human composer.');return method==='draft.text.save'?this.service.sharedDrafts.save(args):this.service.sharedDrafts.get(args);}
    if(method==='chat.clear-question'){if(args.agentControl)throw Error('Question queue review requires the human chat interface.');clearQuestionFromQueue(engine,args.id,args.questionId);return {runId:args.id};}
    if(method==='chat.answer-question'){if(args.agentControl)throw Error('Interactive question answers require the human chat interface.');await answerQuestionWithAttachments(engine,args.id,args,peer.device.id);return {runId:args.id};}
    if(method==='chat.reply'&&args.attachments?.length){if(args.agentControl)throw Error('Agent replies cannot supply user attachments.');return withoutDeepSeekHistory(await replyWithAttachments(engine,args.id,args,peer.device.id));}
    if (['chat.reply', 'chat.resume', 'chat.recover', 'chat.cancel', 'chat.send', 'chat.steer-queued','chat.edit-queued','chat.remove-queued'].includes(method)) {
      if(args.agentControl){const captured=engine.getRun(args.id),provider=captured.schedule.provider;
        const checkProject=()=>{const projectId=this.service.workspaceProjects?.membership(captured)?.projectId||null;if(Object.hasOwn(args,'expectedProjectId')&&args.expectedProjectId!==projectId)throw new Error('Destination project changed. Refresh the task scope.');};
        checkProject();
        const modelOptions=method==='chat.send'?await validateAgentSendModelOptions(this.service,captured,args):undefined;
        if(engine.getRun(args.id)!==captured||captured.schedule.provider!==provider)throw Error('The captured run changed during model preflight. Refresh before sending.');
        checkProject();const run=captured;
        if(method==='chat.reply'&&(run.pending?.type!=='question'||run.pending.id!==args.requestId))throw new Error('Agent replies can answer only the current ordinary question.');
        // Call the synchronous owner boundary directly so placement cannot change between validation and effect.
        if(method==='chat.reply')engine.reply(args.id,args.answer,args.requestId);
        else if(method==='chat.cancel')engine.cancel(args.id);
        else if(method==='chat.send')await engine.send(args.id,args.prompt,args.mode,args.messageId,modelOptions);
        else throw new Error('Unsupported agent mutation.');
        return {runId:args.id};
      }
      engine.getRun(args.id); const action = method.split('.')[1];
      await this.api(`/api/runs/${args.id}/${action}`, pick(args, ['answer', 'requestId', 'prompt', 'mode', 'messageId', 'modelOptions', 'expectedPrompt','action','enabled','expectedPreferenceVersion','expectedUpdatedAt','expectedFailureEventAt','inputOrigin','draftRevision'])); return { runId: args.id };
    }
    if (method === 'chat.permissions') {
      await this.api('/api/permissions', { action: ['grant-chat-folder','revoke-chat-folder','revoke-chat-rule','set-chat-read-only'].includes(args.action) ? args.action : args.scope === 'chat' ? 'set-chat-mode' : 'set-mode', runId: args.id, ...pick(args, ['mode','folder','access','ruleId','enabled', 'expectedContextId', 'expectedRevision', 'expectedChatRevision', 'expectedRequestId']) });
      this.changed(); return remoteRun(engine.getRun(args.id), 0, engine.permissions,undefined,ownerChatControls(engine.getRun(args.id),engine));
    }
    // Read-only, bounded chunks of a file a message in this chat references.
    if (method === 'chat.attachments.get') {
      // Pages read only their range from disk; the digest is checked once at the first page.
      const file = this.service.readChatAttachment(args.id, args.sha256), offset = Math.max(0, Math.min(file.size, Number.isSafeInteger(args.offset) ? args.offset : 0)), end = Math.min(file.size, offset + 384 * 1024);
      if (offset === 0) file.verify();
      return { name: file.name, mediaType: file.mediaType, size: file.size, ...attachmentDates(file), offset, dataBase64: file.readRange(offset, end - offset).toString('base64'), done: end >= file.size };
    }
    if (method === 'chat.retry-without-agents') { await this.api('/api/chat-recovery/without-agents', { runId: args.id, expectedFailureEventAt: args.expectedFailureEventAt }); return { runId: args.id }; }
    if (method === 'chat.context') { await this.api('/api/run-context', { runId: args.id, ...pick(args, ['selectedIds', 'agentId', 'includeDefaults','action','enabled','expectedUpdatedAt']) }); return { runId: args.id }; }
    if (method === 'context.preview') return this.api('/api/context/preview', pick(args, ['workspace', 'workspaceId', 'selectedIds', 'agentId', 'includeDefaults']));
    if (method === 'context.favorite') { await this.api('/api/context', { action: 'favorite', ...pick(args, ['id', 'enabled', 'workspaceId','expectedRevision']) }); return { ok: true }; }
    if (method === 'context.mode') { await this.api('/api/context', { action: 'mode', ...pick(args, ['id', 'mode', 'workspaceId','expectedRevision']) }); return { ok: true }; }
    if (method === 'context.addFolders') { await this.api('/api/context', { action: 'add-folders', ...pick(args, ['workspaceId', 'folders', 'expectedRevision']) }); return { ok: true }; }
    if (method === 'schedule.delete') return this.api('/api/schedules/delete', pick(args, ['id','expectedRevision','operationId']));
    if (method === 'schedule.access.review') return this.api('/api/schedule-access/review',pick(args,['id','action','expectedRevision','expectedUpdatedAt']));
    if (method === 'schedule.save') {
      try{
      const original = engine.schedules.get(args.id);
      if(original.source?.manifest&&Object.keys(args.changes||{}).some(key=>!['provider','model','reasoningMode','reasoningEffort','contextTier','serviceTier'].includes(key)))throw new Error('Change only provider/model options here; update other repository-owned fields through source reconciliation.');
      if (revision(original) !== args.expectedRevision) throw new Error('Schedule changed. Refresh before saving.');
      await this.api('/api/schedules', { schedule: { ...original, ...pick(args.changes, ['name', 'enabled', 'cron', 'timezone', 'provider', 'model', 'reasoningMode', 'reasoningEffort', 'contextTier', 'serviceTier', 'prompt', 'misfire', 'contextSelection', 'notifications','autoRefreshSources']) }, expectedRevision: args.expectedRevision }); return { ok: true };
      }catch(error){if(/^[a-z0-9][a-z0-9-]{0,79}$/.test(args.id||''))this.service.activity.scheduleError({scheduleId:args.id,action:'save',code:error.code});throw error;}
    }
    throw new Error('Unsupported remote command.');
  }
  publish({streamOnly=false}={}) {
    if (!this.config.enabled) return;
    const affected=this.streamRuns;
    this.streamRuns=new Set();
    return timedSync(this.service.performanceDiagnostics, streamOnly?'remote.publish.stream':'remote.publish', () => {
    if(!streamOnly){this.stateDirty=false;this.lastFullPublishAt=Date.now();const state = remoteState(this.service); timedSync(this.service.performanceDiagnostics, 'remote.publish.serialize', () => this.stateStream.observe(state));}
    publishChatStreams(this,{affected:streamOnly?affected:undefined,summary:runSummary,page:source=>timedSync(this.service.performanceDiagnostics,'remote.run.assemble',()=>({...remoteRun(source,0,this.service.engine.permissions,undefined,ownerChatControls(source,this.service.engine)),...this.service.workspaceProjects?.membership(source)}))});
    });
  }
  broadcastFollow(data) {
    // Presentation events are replaceable, scoped, and excluded from durable replay.
    for(const peer of this.peers.values())if(peer.device&&this.service.projectFollow.subscribed(peer.id,data)){
      const hiddenDocument=(data.state?.tabId?.startsWith('document:')||data.state?.childTabId?.startsWith('document:'))&&!this.config.devices.find(device=>device.id===peer.device.id)?.documentAccess;
      if(!hiddenDocument||data.control)this.send(peer,{type:'event',event:'project-follow',data:hiddenDocument?{...data,state:null}:data});
    }
  }
  broadcast(event, data, runId, accepts = () => true) {
    const value = { type: 'event', event, data, ...(runId ? { runId } : {}), cursor: `${this.epoch}:${++this.sequence}` };
    const bytes=Buffer.byteLength(JSON.stringify(value));this.journalBytes=(this.journalBytes||0)+bytes;
    this.journal.push(value);(this.journalSizes??=[]).push(bytes);
    while(this.journal.length>100||this.journalBytes>8_000_000){this.journal.shift();this.journalBytes-=this.journalSizes.shift();}
    for (const peer of this.peers.values()) if (peer.device && (!runId || peer.runId === runId) && accepts(peer)) this.send(peer, value);
  }
  async stop() {
    clearTimeout(this.reconnect);clearTimeout(this.stableConnectionTimer); this.invite = null;this.documents.clear();
    this.relayAttempt = null; this.relayAccess?.stop(); this.relayAccess = null;
    this.streamRuns.clear();this.outbound?.stop();const socket = this.socket; this.socket = null; socket?.terminate(); for(const id of this.peers.keys()){this.service.projectFollow?.removeActor(id);this.service.sharedInference?.jobs.disconnect(id);}this.peers.clear();
    if (this.relay) { await this.relay.close(); this.relay = null; }
    this.status = 'disabled';
  }
  async close() { this.closed = true; clearInterval(this.scan); clearTimeout(this.changeTimer); this.service.engine.off('change', this.changed); this.service.engine.off('lifecycle',this.lifecycleChanged); this.service.browserHistory?.off('changed',this.historyChanged); await this.stop(); await Promise.allSettled([...this.inflight.values()].map(entry => entry.task)); clearTimeout(this.changeTimer); await this.commandJournal.close(); }
}
