import fs from 'node:fs';
import path from 'node:path';
import { contextPlan } from '../../../public/features/workspaces/context-plan.js';
import { revision } from '../scheduling/schedules.js';

export const staleChatContextCode = 'CHAT_CONTEXT_STALE';
export const rejectedChatStartCode = 'CHAT_START_REJECTED';
const stalePrefix = 'Instructions changed. Refresh context before starting: ';

export function changedChatSource(entry) {
  return Object.assign(new Error(stalePrefix + entry.name), {
    code: staleChatContextCode, details: { sourceId: entry.id, sourceName: entry.name },
  });
}

export function chatStartError(error) {
  if (!error) return {};
  if (error.code === staleChatContextCode) return { code: error.code, details: error.details };
  if (error.code === rejectedChatStartCode) return { code: error.code };
  return {};
}

// A failed command is only safe to replace if it stopped before reaching the
// first operation that could have created a run or delegated chat creation.
export async function withChatStartBoundary(start) {
  let deliveryPossible = false;
  try { return await start(() => { deliveryPossible = true; }); }
  catch (error) {
    if (deliveryPossible || error?.code === staleChatContextCode) throw error;
    throw Object.assign(new Error(error?.message || String(error), { cause: error }), { code: rejectedChatStartCode });
  }
}

export function chatStartReceipt(record) {
  if (!record || record.pending) return { status: 'unknown' };
  if (typeof record.result?.runId === 'string') return { status: 'created', runId: record.result.runId };
  if (record.errorCode === staleChatContextCode || (!Object.hasOwn(record, 'errorCode') && record.error?.startsWith(stalePrefix))) {
    return { status: 'context-stale', sourceName: record.errorDetails?.sourceName || record.error?.slice(stalePrefix.length),
      ...(record.errorDetails?.sourceId ? { sourceId: record.errorDetails.sourceId } : {}) };
  }
  if (record.errorCode === rejectedChatStartCode) return { status: 'rejected', message: record.error };
  return { status: 'unknown' };
}

export function pairedStartingWorkspace(context, workspaceId, commandFolder) {
  const profile = context.scope(workspaceId), cwd = fs.realpathSync(commandFolder);
  if (!fs.statSync(cwd).isDirectory()) throw new Error('Choose an existing starting folder on this computer.');
  // Keep unavailable siblings in the captured workspace so existing Send
  // validation can explain their omission.
  const roots = [profile.cwd, ...profile.additionalDirectories].map(root => {
    try { return { root, canonical: fs.realpathSync(root) }; }
    catch { return { root, canonical: null }; }
  });
  if (!roots.some(root => root.canonical === cwd)) throw new Error('Choose a configured starting folder on this computer.');
  return { cwd, additionalDirectories: roots.filter(root => root.canonical !== cwd).map(root => root.root) };
}

export function chatContextOptions(value, context, defaultWorkspace) {
  if (value.chatType === 'internet') {
    return { workspaceId: value.workspaceId || context.config().defaultWorkspaceId, selectedIds: [], includeDefaults: true };
  }
  const { workspaceId, selectedIds, agentId, includeDefaults } = value;
  return { workspaceId, workspace: value.workspace || (workspaceId ? undefined : defaultWorkspace), selectedIds, agentId, includeDefaults };
}

function issue(code, message, entry) {
  return { code, message, ...(entry ? { sourceId: entry.id, sourceName: entry.name } : {}) };
}

export async function refreshChatDraftContext(context, resolveScope) {
  const options = resolveScope();
  const before = context.get(options.workspaceId);
  const workspaceId = before.workspaceId;
  const beforeEntries = new Map(before.entries.map(entry => [entry.id, entry]));
  const beforePlan = contextPlan(before, options);
  const configuredRoots = [...context.sourceRoots(before), ...(before.sourceLibraryRoots || [])];
  const relatedRoots = [...new Set(beforePlan.entries.flatMap(entry => [
    ...entry.roots,
    // A discovered alias may point into another configured root. Keep the
    // targeted scan within the same boundary that admitted the alias.
    ...configuredRoots.filter(root => {
      const relative = path.relative(root, entry.path);
      return relative !== '..' && !relative.startsWith('..' + path.sep) && !path.isAbsolute(relative);
    }),
  ]))].sort();
  const issues = [];
  let scanError;
  try { await context.refreshAsync({ workspaceId, relatedRoots, expectedConfigRevision: before.revision }, { coalesce: true, draft: true }); }
  catch (error) { scanError = error; }
  const catalog = context.get(workspaceId);
  if (scanError) issues.push(issue('CONTEXT_SCAN_FAILED', 'The owning computer could not finish reading the source folders. Retry refresh.'));
  let sameScope = false;
  try {
    sameScope = before.revision === catalog.revision && revision(options) === revision(resolveScope())
      && revision(before.sourceLibraryRoots || []) === revision(catalog.sourceLibraryRoots || []);
  }
  catch { /* The project, workspace or selected folder can disappear during scanning. */ }
  if (!sameScope) issues.push(issue('CONTEXT_SCOPE_CHANGED', 'The draft’s workspace, project or source settings changed. Retry refresh to check the current selection.'));
  if (!issues.length) {
    const currentEntries = new Map(catalog.entries.map(entry => [entry.id, entry]));
    const defaults = context.scope(workspaceId).defaults;
    const selectedIds = options.selectedIds ?? defaults.selectedIds ?? [];
    const agentId = options.agentId === undefined ? defaults.agentId : options.agentId;
    const nextPlan = contextPlan(catalog, options);
    const expectedIds = new Set([...beforePlan.entries.map(entry => entry.id), ...nextPlan.entries.map(entry => entry.id), ...selectedIds, agentId].filter(Boolean));
    for (const id of expectedIds) {
      const entry = currentEntries.get(id);
      const known = entry || beforeEntries.get(id) || { id, name: id };
      if (!entry || entry.missing) {
        issues.push(issue('CONTEXT_SOURCE_UNAVAILABLE', `${known.name} is unavailable. Review the source selection and its folder.`, known));
        // Keep the unavailable choice visible in this draft without publishing
        // a stale entry for a different workspace or modifying saved defaults.
        if (!entry && beforeEntries.has(id)) catalog.entries.push({ ...known, missing: true });
      } else if (entry.mode === 'disabled') {
        issues.push(issue('CONTEXT_SOURCE_DISABLED', `${entry.name} is disabled. Review the source selection.`, entry));
      } else if (id === agentId && (entry.kind !== 'agent' || entry.agent?.userInvocable === false)) {
        issues.push(issue('CONTEXT_VALIDATION_FAILED', `${entry.name} cannot be selected as the main agent. Review the source selection.`, entry));
      }
    }
    if (!issues.length) {
      try {
        const captured = context.capture(options);
        const capturedIds = new Set(captured.entries.map(entry => entry.id));
        for (const entry of nextPlan.entries) {
          if (!capturedIds.has(entry.id)) issues.push(issue('CONTEXT_SOURCE_UNAVAILABLE', `${entry.name} is unavailable. Review its source folder.`, entry));
        }
        const failedRoot = (catalog.errors || []).find(error => nextPlan.roots.includes(error.path));
        if (failedRoot) issues.push(issue('CONTEXT_SCAN_FAILED', failedRoot.message));
      } catch (error) {
        const details = error.details || {};
        const entry = currentEntries.get(details.sourceId);
        issues.push(issue(error.code === staleChatContextCode ? staleChatContextCode : 'CONTEXT_VALIDATION_FAILED', error.message, entry));
      }
    }
  }
  return { workspaceId, refreshed: issues.length === 0, catalog, issues };
}
