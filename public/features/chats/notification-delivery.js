const freshness = 5 * 60 * 1000;
const allowedClockSkew = 60 * 1000;

export function notificationTime(value) {
  return Number.isFinite(value) ? value : Date.parse(value);
}

export function notificationTiming({occurredAt, expiresAt}) {
  const result = {};
  for (const [key, value] of Object.entries({occurredAt, expiresAt})) {
    const at = notificationTime(value);
    if (Number.isFinite(at) && Math.abs(at) <= 8.64e15) result[key] = new Date(at).toISOString();
  }
  return result;
}

export function notificationDeadline(item, now = Date.now()) {
  if (!item || item.silent || item.read || item.readAt || item.resolvedAt) return 0;
  const at = notificationTime(item.occurredAt ?? item.createdAt ?? item.at);
  if (!Number.isFinite(at) || at > now + allowedClockSkew) return 0;
  const explicitExpiry = notificationTime(item.expiresAt);
  return Math.min(at + freshness, Number.isFinite(explicitExpiry) ? explicitExpiry : Infinity);
}

export function activityAttentionItem(item) {
  return {
    id: 'notification:' + item.id, notificationId: item.id, kind: 'notification',
    notificationType: item.type, hostId: item.hostId, hostLabel: item.hostName, title: item.title, body: item.body,
    chatId: item.chatId, destination: item.destination, requestId: item.requestId, requestKind: item.requestKind,
    silent: item.silent === true, browserIssue: item.browserIssue, at: item.occurredAt ?? item.createdAt,
    expiresAt: item.expiresAt, readAt: item.readAt, resolvedAt: item.resolvedAt,
  };
}
