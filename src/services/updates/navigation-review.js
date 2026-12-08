import fs from 'node:fs';
import path from 'node:path';
import { atomicJSON } from '../../shared/files.js';

const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const labels = {
  'preserve-both': 'Preserve both destinations as separate tabs',
  'keep-saved': 'Keep saved history',
  defer: 'Defer this update'
};
function decisionLabel(decision, review) {
  return decision === 'preserve-both' && review.pendingActions > 1
    ? `Preserve both histories, including ${review.pendingActions} pending browser actions on this tab`
    : labels[decision];
}
export async function updateNavigationReview(
  controller,
  value,
  runId,
  { deviceId, authorize = () => {} } = {}
) {
  const { service } = controller;
  const job = controller.job();
  if (!job || job.id !== value.id || (runId && job.runId !== runId) || !controller.owns(job.file))
    throw Error('Use this installation and the original update chat.');
  const fresh = () => {
    authorize();
    const current = controller.job();
    if (
      current?.id !== job.id ||
      current.phase !== 'prepared' ||
      current.revision !== value.expectedRevision
    )
      throw Error('The update changed. Review the prepared job again.');
  };
  const scan = async () => {
    if (!service.reviewUpdateWindows) throw Error('This owner cannot inspect its current windows.');
    const windows = await service.reviewUpdateWindows();
    const blocked = windows.some((row) => row.conflicts.length || row.unavailable.length);
    if (!blocked) await service.prepareUpdateCheckpoint();
    fresh();
    return {
      id: job.id,
      revision: job.revision,
      hostId: service.remote?.identity().hostId,
      state: windows.some((row) => row.conflicts.length)
        ? 'conflict'
        : blocked
          ? 'unavailable'
          : 'clear',
      windows
    };
  };
  if (value.action === 'review-navigation') {
    fresh();
    return scan();
  }
  if (value.action === 'retry-navigation') {
    fresh();
    if (!service.retryUpdateWindow || !value.windowId || !value.scope || !value.scopeId) throw Error('Choose an open window and tab scope to retry.');
    await service.retryUpdateWindow(value.windowId, {scope:value.scope,scopeId:value.scopeId});
    fresh();
    return scan();
  }
  if (
    !uuid.test(value.operationId) ||
    !Object.hasOwn(labels, value.decision) ||
    !/^[a-f0-9]{64}$/.test(value.reviewDigest) ||
    !Number.isSafeInteger(value.scopeRevision)
  )
    throw Error('Choose a decision from the current navigation review.');
  const file = path.join(path.dirname(job.file), 'navigation-' + value.operationId + '.json');
  const binding = [
    job.id,
    value.expectedRevision,
    value.windowId,
    value.scope,
    value.scopeId,
    value.scopeRevision,
    value.reviewDigest,
    value.decision,
    deviceId || runId || null
  ];
  let saved;
  try {
    saved = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  if (saved && JSON.stringify(binding) !== JSON.stringify(saved.binding))
    throw Error('This operation ID already belongs to another decision.');
  if (saved?.result) {
    authorize();
    return saved.result;
  }
  if (value.action === 'decision-receipt') {
    authorize();
    return { state: saved ? 'authorized' : 'unseen' };
  }
  fresh();
  if (controller.navigationBusy) throw Error('A navigation decision is already in progress.');
  controller.navigationBusy = true;
  try {
    if (!saved) {
      const review = await scan(),
        item = review.windows
          .find((row) => row.windowId === value.windowId)
          ?.conflicts.find(
            (row) =>
              row.reviewDigest === value.reviewDigest &&
              row.scope === value.scope &&
              row.scopeId === value.scopeId &&
              row.scopeRevision === value.scopeRevision
          );
      if (!item) throw Error('The selected conflict changed. Review the current owner state.');
      if (runId) {
        const { engine } = service,
          turn = engine.running.get(runId);
        if (!turn || turn.controller.signal.aborted)
          throw Error('The updating chat needs an active turn.');
        const question =
          decisionLabel(value.decision, item) +
          ' for ' +
          item.scope +
          ' ' +
          item.scopeId +
          ' in window ' +
          value.windowId +
          ' on this installation?';
        const answer = await engine.ask(
          engine.getRun(runId),
          {
            type: 'permission',
            question,
            details: {
              kind: 'update-navigation',
              toolName: 'proteus_update',
              managedApprovalRequired: true,
              intention: question,
              args: { jobId: job.id, operationId: value.operationId, reviewDigest: value.reviewDigest }
            }
          },
          turn.controller.signal
        );
        if (answer !== 'approve' || turn.controller.signal.aborted || engine.running.get(runId) !== turn)
          throw Error('This decision requires the operator’s approval.');
      }
      fresh();
      saved = { binding, authorized: true };
      atomicJSON(file, saved);
    }
    const decision = {
      jobId: job.id,
      jobRevision: job.revision,
      scope: value.scope,
      scopeId: value.scopeId,
      scopeRevision: value.scopeRevision,
      reviewDigest: value.reviewDigest,
      operationId: value.operationId,
      decision: value.decision
    };
    fresh();
    const receipt = await service.decideUpdateConflict(value.windowId, decision);
    if (
      receipt?.operationId !== value.operationId ||
      receipt.reviewDigest !== value.reviewDigest ||
      receipt.decision !== value.decision
    )
      throw Error('The owner did not verify the decision.');
    const result = { id: job.id, windowId: value.windowId, ...receipt };
    atomicJSON(file, { ...saved, result });
    authorize();
    return result;
  } finally {
    controller.navigationBusy = false;
  }
}

// A paired controller may relay this one operator decision only for a signed
// job it initiated. The peer independently enforces its current pairing grant.
export async function controllerNavigationReview(service, value, runId) {
  if (!service.peers || !uuid.test(value.hostId)) throw Error('Choose a paired release owner.');
  const { hostId, ...request } = value,
    send = (args) => service.peers.request(hostId, 'updates.navigation', args, { timeoutMs: 120000 });
  if (['review-navigation','retry-navigation'].includes(request.action)) return send(request);
  if (!uuid.test(request.operationId) || !Object.hasOwn(labels, request.decision))
    throw Error('Choose an exact navigation decision.');
  const receipt = await send({ ...request, action: 'decision-receipt' });
  if (receipt.operationId === request.operationId && receipt.reviewDigest === request.reviewDigest)
    return receipt;
  if (receipt.state !== 'authorized') {
    const review = await send({
      action: 'review-navigation',
      id: request.id,
      expectedRevision: request.expectedRevision
    });
    const match = review.windows
      .find((row) => row.windowId === request.windowId)
      ?.conflicts.find(
        (item) =>
          item.reviewDigest === request.reviewDigest &&
          item.scope === request.scope &&
          item.scopeId === request.scopeId &&
          item.scopeRevision === request.scopeRevision
      );
    if (!match || review.hostId !== hostId)
      throw Error('The destination or conflict changed. Review the remote update again.');
    if (runId) {
      const { engine } = service,
        turn = engine.running.get(runId);
      if (!turn || turn.controller.signal.aborted)
        throw Error('The controlling chat needs an active turn.');
      const question =
        decisionLabel(request.decision, match) +
        ' for ' +
        match.scope +
        ' ' +
        match.scopeId +
        ' on paired computer ' +
        hostId +
        '?';
      const answer = await engine.ask(
        engine.getRun(runId),
        {
          type: 'permission',
          question,
          details: {
            kind: 'update-navigation',
            toolName: 'proteus_update',
            managedApprovalRequired: true,
            intention: question,
            args: {
              jobId: request.id,
              windowId: request.windowId,
              reviewDigest: request.reviewDigest,
              operationId: request.operationId
            }
          }
        },
        turn.controller.signal
      );
      if (answer !== 'approve' || turn.controller.signal.aborted || engine.running.get(runId) !== turn)
        throw Error('This remote decision requires the operator’s approval on the controller.');
    }
  }
  return send(request);
}
