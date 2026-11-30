// The renderer owns the pending request and private recovery history. Only the
// opaque review and a small decision receipt cross the update supervisor IPC.
import { normalizeContentTabHistory } from './content-tab-descriptor.js';

const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const digest = async (value) =>
  Array.from(
    new Uint8Array(
      await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(value)))
    ),
    (n) => n.toString(16).padStart(2, '0')
  ).join('');
const profile = (tab) => tab?.profileId || 'default';
const selected = (tab) => tab?.history?.entries?.[tab.history.index];
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const changed = () => Error('The selected navigation changed. Review the current conflict again.');
const operationEntry = (operation) => operation.selectedEntryId || operation.entryId;
const pendingDestination = (tab, operation) =>
  operation.url || tab.history?.entries?.find((entry) => entry.id === operationEntry(operation))?.url;
const isNavigation = (operation) =>
  ['browser-navigate', 'browser-redirect', 'browser-traverse'].includes(operation.action);
const tabNavigation = (outbox, tabId) =>
  outbox.filter((op) => op.tabId === tabId && op.action.startsWith('browser-'));

function historyForCopy(tab, entryId, url) {
  const source = tab.history;
  const history = normalizeContentTabHistory(source);
  const entries = history?.entries;
  const index = entries?.findIndex((entry) => entry.id === entryId && entry.url === url) ?? -1;
  if (
    index < 0 ||
    !entryId ||
    source.hasMore ||
    source.offset > 0 ||
    entries[history.index]?.url !== tab.url ||
    (source.currentEntryId && source.currentEntryId !== history.currentEntryId) ||
    entries.length !== source.entries.length ||
    (source.total != null && source.total !== entries.length) ||
    entries.some((entry) => !entry.id) ||
    new Set(entries.map((entry) => entry.id)).size !== entries.length
  )
    throw Error('The full history for the reviewed page is unavailable. Its pending navigation has been retained.');
  // Each copy starts its own revision sequence. The entries and selection
  // retain their identities, even if the user pressed Back after the conflict.
  return { entries, index, currentEntryId: entryId };
}

export async function inspectNavigationConflict(scope, record, local, remote) {
  const envelope = record?.request;
  if (!record?.conflict || !uuid.test(envelope?.id)) throw changed();
  const sent = JSON.parse(envelope.signature).operations;
  const operation = sent?.length === 1 && sent[0];
  if (
    !operation ||
    !uuid.test(operation.operationId) ||
    !isNavigation(operation)
  )
    throw changed();
  const matches = record.pending?.filter((op) => op.operationId === operation.operationId);
  if (matches?.length !== 1 || !same(matches[0], operation)) throw changed();
  const pending = local.find((tab) => tab.id === operation.tabId);
  const saved = remote.tabs.find((tab) => tab.id === operation.tabId);
  if (
    !pending ||
    !saved ||
    pending.type !== 'browser' ||
    saved.type !== 'browser' ||
    profile(pending) !== profile(saved) ||
    !Number.isSafeInteger(saved.history?.revision) ||
    selected(saved)?.url !== saved.url
  )
    throw changed();
  const destination = pendingDestination(pending, operation);
  if (!destination || !saved.url) throw changed();
  const urls = [...new Set([saved.url, destination])];
  const scopeId = scope.id,
    tabId = saved.id,
    historyRevision = saved.history.revision;
  const evidence = [
    'complete-tab-history-v2',
    scope.scope,
    scopeId,
    envelope.id,
    operation,
    record.pending,
    pending.history,
    pending.url,
    saved.history,
    saved.url,
    profile(saved)
  ];
  const review = {
    scope: scope.scope,
    scopeId,
    tabId,
    requestId: envelope.id,
    pendingId: operation.operationId,
    scopeRevision: remote.revision,
    historyRevision,
    pendingActions: tabNavigation(record.pending, saved.id).length,
    destinations: urls.length,
    reviewDigest: await digest(evidence)
  };
  return { review, saved, pending, operation, urls };
}

export function conflictDecisions({ key, records, storage, snapshot, readOwner, request, apply }) {
  return async function decide(scope, value) {
    const { operationId, decision, reviewDigest } = value;
    if (
      !storage ||
      !uuid.test(operationId) ||
      !/^[a-f0-9]{64}$/.test(reviewDigest) ||
      !['preserve-both', 'keep-saved', 'defer'].includes(decision)
    )
      throw Error('Choose an exact reviewed navigation and a stable decision ID.');
    const id = key(scope),
      recoveryKey = 'proteus.navigation.decision:' + operationId;
    const binding = [value.jobId, value.jobRevision, id, reviewDigest, value.scopeRevision, decision];
    let journal = JSON.parse(storage.getItem(recoveryKey) || 'null');
    if (journal && !same(binding, journal.binding))
      throw Error('This decision ID already belongs to another review.');
    if (journal?.receipt) return journal.receipt;
    const record = records.get(id);
    if (!record || record.resolving)
      throw Error('This window is busy or unavailable. Recheck this review.');
    if (record.busy) await record.busy;
    if (records.get(id) !== record || record.resolving) throw changed();
    const work = async () => {
      let local = await snapshot(scope),
        remote = await readOwner(scope);
      if (!journal) {
        const { review, saved, pending, operation, urls } = await inspectNavigationConflict(
          scope,
          record,
          local,
          remote
        );
        if (review.reviewDigest !== reviewDigest || review.scopeRevision !== value.scopeRevision)
          throw changed();
        const copies =
          decision === 'preserve-both'
            ? urls.map((url, index) => ({
                type: 'browser',
                id: 'history-copy:' + operationId + ':' + index,
                profileId: profile(saved),
                url,
                title: 'Recovered page'
              }))
            : [];
        if (
          copies.some(
            (copy) =>
              remote.tabs.some((tab) => tab.id === copy.id) ||
              Object.hasOwn(remote.closed || {}, copy.id)
          )
        )
          throw changed();
        journal = {
          binding,
          review,
          saved,
          pending,
          operation,
          copies,
          outbox: record.pending,
          envelope: record.request,
          at: new Date().toISOString()
        };
        storage.setItem(recoveryKey, JSON.stringify(journal));
      }
      const { review, saved, pending, operation } = journal;
      const pendingURL = pendingDestination(pending, operation);
      // The original tab holds the saved branch. If both destinations have
      // the same URL, the single recovered copy must hold the pending branch.
      const copies = journal.copies.map((copy) => ({
        ...copy,
        history:
          copy.url === pendingURL
            ? historyForCopy(pending, operationEntry(operation), copy.url)
            : historyForCopy(saved, saved.history.currentEntryId, copy.url)
      }));
      const reviewedActions = tabNavigation(journal.outbox, saved.id);
      const retiring =
        decision === 'preserve-both' ? reviewedActions : journal.outbox.filter((op) => same(op, operation));
      if (decision === 'preserve-both') {
        // Earlier approvals covered one operation. A queued navigation on the
        // same tab must never replay over the saved branch after making copies.
        if (retiring.length !== (review.pendingActions ?? 1)) throw changed();
        const pendingCopy = copies.find((copy) => copy.url === pendingURL);
        if (!pendingCopy) throw changed();
        const entries = new Map(pendingCopy.history.entries.map((entry) => [entry.id, entry]));
        const seen = new Set();
        for (const op of retiring) {
          const entry = entries.get(operationEntry(op));
          if (
            !isNavigation(op) ||
            !uuid.test(op.operationId) ||
            seen.has(op.operationId) ||
            !entry ||
            (op.url && op.url !== entry.url)
          )
            throw changed();
          seen.add(op.operationId);
        }
      }
      const receipt = {
        operationId,
        decision,
        reviewDigest,
        copies: copies.length,
        scope: scope.scope,
        scopeId: scope.id
      };
      if (decision !== 'defer') {
        const findCopy = (rows, copy) => {
          const tab = rows.find((row) => row.id === copy.id);
          if (tab?.type !== 'browser' || tab.url !== copy.url || profile(tab) !== profile(copy))
            return false;
          const history = normalizeContentTabHistory(tab.history);
          return (
            history?.currentEntryId === copy.history.currentEntryId &&
            history.index === copy.history.index &&
            same(history.entries, copy.history.entries)
          );
        };
        const verifyOriginal = (row) =>
          row &&
          profile(row) === profile(saved) &&
          row.url === saved.url &&
          same(normalizeContentTabHistory(row.history), normalizeContentTabHistory(saved.history));
        if (!verifyOriginal(remote.tabs.find((tab) => tab.id === saved.id))) throw changed();
        const retired = new Set(retiring);
        const remaining = journal.outbox.filter((op) => !retired.has(op));
        const currentOutbox = record.pending || [];
        if (
          !same(currentOutbox, journal.outbox) &&
          !(journal.applying && same(currentOutbox, remaining))
        )
          throw changed();
        const observed = local.find((tab) => tab.id === saved.id);
        if (
          !observed ||
          !(
            (observed.url === pending.url && same(observed.history, pending.history)) ||
            (journal.applying && verifyOriginal(observed))
          )
        )
          throw changed();
        const alreadyCopied = copies.length && copies.every((copy) => findCopy(remote.tabs, copy));
        if (
          (!alreadyCopied && remote.revision !== review.scopeRevision) ||
          (alreadyCopied && remote.revision !== review.scopeRevision + 1)
        )
          throw changed();
        if (copies.length && !alreadyCopied) {
          remote = await request(scope, 'mutate', {
            expectedRevision: review.scopeRevision,
            historyLimit: 200,
            navigationGuard: {
              tabId: saved.id,
              revision: review.historyRevision,
              entryId: saved.history.currentEntryId
            },
            operations: copies.map((tab) => ({ action: 'open', tab }))
          });
        }
        remote = await readOwner(scope);
        if (
          !verifyOriginal(remote.tabs.find((tab) => tab.id === saved.id)) ||
          !copies.every((copy) => findCopy(remote.tabs, copy)) ||
          remote.revision !== review.scopeRevision + (copies.length ? 1 : 0)
        )
          throw changed();
        journal.applying = true;
        storage.setItem(recoveryKey, JSON.stringify(journal));
        const protectedTabs = remaining
          .filter((op) => op.action.startsWith('browser-'))
          .map((op) => op.tabId);
        const retained = new Set([
          ...(record.localAliases || []),
          ...remaining.filter((op) => op.action === 'open' && !op.updateOnly).map((op) => op.tab.id)
        ]);
        await apply(scope, remote.tabs, local, {
          discardPendingNavigation: true,
          discardPendingIds: [saved.id],
          preservedNavigationIds: protectedTabs,
          preservedIds: [...retained]
        });
        if (records.get(id) !== record) throw changed();
        const after = await snapshot(scope);
        if (
          !protectedTabs.includes(saved.id) &&
          !verifyOriginal(after.find((tab) => tab.id === saved.id))
        )
          throw changed();
        if (!copies.every((copy) => findCopy(after, copy)))
          throw Error('The copied pages have not appeared in their owning window. Retry this decision.');
        if (remaining.length)
          storage.setItem('proteus.navigation.pending:' + id, JSON.stringify(remaining));
        else storage.removeItem('proteus.navigation.pending:' + id);
        storage.removeItem('proteus.navigation.request:' + id);
        Object.assign(record, {
          baseline: structuredClone(remote.tabs),
          revision: remote.revision,
          pending: remaining.length ? remaining : null,
          pendingSnapshot: null,
          request: null,
          conflict: false,
          retry: null
        });
      }
      journal.receipt = receipt;
      storage.setItem(recoveryKey, JSON.stringify(journal));
      return receipt;
    };
    record.resolving = work().finally(() => {
      record.resolving = null;
    });
    return record.resolving;
  };
}
