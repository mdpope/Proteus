export function lastChatMessageAt(run) {
  return run.lastMessageAt ?? run.events?.findLast(event => {
    const message = ['user', 'assistant', 'feedback'].includes(event.role);
    return message && event.at && !['queued', 'removed', 'sending', 'failed'].includes(event.data?.delivery?.state);
  })?.at ?? '';
}
