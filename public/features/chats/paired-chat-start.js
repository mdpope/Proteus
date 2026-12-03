// Keep the complete request beside the private window draft so a renderer reload
// can reconcile the same command. Attachment entries are owner-issued IDs.
export function pairedChatStartAttempt(hostId, viewId) {
  const key = 'proteus.paired-chat-start.' + JSON.stringify([window.desktop?.windowId, viewId, hostId]);
  let memory;
  return {
    read() {
      if (!viewId) return memory;
      const value = localStorage.getItem(key);
      return value ? JSON.parse(value) : null;
    },
    save(attempt) {
      if (viewId) {
        if (attempt) localStorage.setItem(key, JSON.stringify(attempt));
        else localStorage.removeItem(key);
      }
      memory = attempt;
      return attempt;
    }
  };
}
