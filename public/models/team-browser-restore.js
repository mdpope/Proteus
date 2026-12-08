// Restore each saved Team Tools view in its own window while retaining its
// local view identity, logical history and any unacknowledged navigation.
export async function restoreTeamBrowsers(team, existing, create) {
  if (!team || !Array.isArray(team.tabs)) return team;
  const claimed = new Set();
  const tabs = [];
  for (const source of team.tabs) {
    const tab = {...source};
    if ((tab.type || (tab.browserId ? 'browser' : '')) !== 'browser' || !tab.browserId) { tabs.push(tab); continue; }
    const match = existing.find(info => !claimed.has(info.id) && info.group === 'team' && (info.id === tab.browserId || info.restoreIdentity === (tab.contentTabId || tab.browserId)));
    try {
      const info = match || await create(tab);
      claimed.add(info.id);tab.browserId=info.id;delete tab.restoreFailed;
    } catch { tab.restoreFailed=true; }
    tabs.push(tab);
  }
  return {...team,tabs};
}
