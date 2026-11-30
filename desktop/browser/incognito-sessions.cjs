const {randomInt, randomUUID} = require('node:crypto');
const prefix = 'proteus-incognito:';

class IncognitoSessions {
  constructor() {
    this.profiles = new Map();
    this.labels = new Set();
  }
  create() {
    const id = randomUUID();
    let label;
    do {
      label = String.fromCharCode(randomInt(65, 91), randomInt(65, 91), randomInt(65, 91)) +
        String(randomInt(1000)).padStart(3, '0');
    } while (this.labels.has(label));
    this.labels.add(label);
    this.profiles.set(id, {id, name: 'Incognito', label, tabs: new Set(), incognito: true,
      settings: {blockingEnabled: true, notifications: []}});
    return id;
  }
  has(id) { return this.profiles.has(id); }
  partition(id) { return prefix + id; }
  retain(id, tabId) {
    const profile = this.profiles.get(id);
    if (!profile || profile.retired) throw Error('The Incognito session has closed.');
    profile.tabs.add(tabId);
  }
  async close(id, session, tabId) {
    const profile = this.profiles.get(id);
    if (!profile || profile.closing) return false;
    profile.tabs.delete(tabId);
    if (profile.tabs.size) return false;
    // Retire before yielding so a late link cannot attach during erasure.
    profile.retired = true;
    profile.closing = true;
    try {
      await session?.clearStorageData();
      await session?.clearCache();
      await session?.clearAuthCache?.();
      await session?.clearHostResolverCache?.();
      await session?.closeAllConnections();
      this.profiles.delete(id);
      this.labels.delete(profile.label);
      return true;
    } catch (error) {
      profile.closing = false;
      throw error;
    }
  }
}
const incognitoPartition = value => typeof value === 'string' && value.startsWith(prefix);
module.exports = {IncognitoSessions, incognitoPartition};
