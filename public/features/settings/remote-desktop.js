// Remote Desktop: this computer's sharing and companion service, people it is
// shared with, and computers shared with this Life account. Viewing opens an
// Incognito tab so the session cookie never persists in a browser profile.
const SERVICE_LABELS = {running: 'Running', starting: 'Starting…', restarting: 'Restarting…', stopped: 'Stopped'};
const MODES = [['off', 'Off'], ['attended', 'Ask each time'], ['managed', 'Managed computer']];

function permissionRow(permissions, agentInstalled) {
  if (!permissions) return '';
  const missing = [
    permissions.screen !== 'granted' && ['screen', 'Screen Recording', 'Viewers see only your wallpaper until Proteus can record the screen.'],
    permissions.accessibility !== true && ['accessibility', 'Accessibility', 'Viewers cannot type or click until Proteus has Accessibility access.'],
  ].filter(Boolean);
  const host = missing.length
    ? `<div class="banner" data-remote-permissions>${missing.map(([kind, label, why]) => `<div class="resource-row"><div><strong>${label} is off for Proteus</strong><p>${why} After you turn it on, quit and reopen Proteus.</p></div><button type="button" data-permission="${kind}">Open ${label} settings</button></div>`).join('')}</div>`
    : '<p class="note" data-remote-permissions>Screen Recording and Accessibility are allowed for Proteus.</p>';
  const agent = agentInstalled ? `<div class="resource-row"><div><strong>MeshAgent screen capture</strong><p>If the viewer shows gray or only wallpaper, add the revealed MeshAgent to Screen &amp; System Audio Recording, then restart the Remote Desktop service.</p></div>
    ${permissions.screen === 'granted' ? '<button type="button" data-permission="screen">Show MeshAgent and open settings</button>' : ''}</div>` : '';
  return host + agent;
}

export async function mountRemoteDesktopSettings(host, {api, escape, active, identity, openViewer, platformLabel = 'Proteus desktop'}) {
  const request = (action, extra = {}) => api('/api/life/remote-desktop', {action, identity, ...extra});
  const access = permission => permission === 'manage' ? 'Manage remotely' : 'Request a session';
  const render = async (message = '') => {
    const state = await request('status');
    if (!active()) return;
    if (!state.available) {
      host.innerHTML = `<section class="card"><h2>Remote Desktop</h2><p class="note">${escape(state.reason)}</p></section>`;
      return;
    }
    const device = state.device, service = state.service, grants = state.grants || [], invitations = state.invitations || [], shared = state.shared || [];
    const serviceRow = !device ? '' : !state.serviceSupported
      ? '<p class="note">Sharing this computer is not available on this platform yet. You can still view computers shared with you.</p>'
      : `<div class="resource-row" data-remote-service><div><strong>Remote Desktop service</strong><p>${escape(SERVICE_LABELS[service?.state] || 'Stopped')}${service?.error ? ' · ' + escape(service.error) : ''}</p></div>
        <div class="actions">${service?.state === 'running' || service?.state === 'restarting'
          ? '<button type="button" data-service="restart">Restart</button> <button type="button" data-service="stop">Stop</button>'
          : `<button type="button" data-service="start" ${device.sharingMode === 'off' ? 'disabled' : ''}>Start</button>`}</div></div>
        ${permissionRow(service?.permissions, service?.installed)}
        <p class="note">The service runs only while sharing is on.</p>`;
    host.innerHTML = `<section class="card"><h2>This computer</h2>
      ${device ? `<p><strong>${escape(device.name)}</strong></p><form data-desktop-sharing>
        <label>Sharing<select name="mode">${MODES.map(([value, label]) => `<option value="${value}" ${device.sharingMode === value ? 'selected' : ''}>${label}</option>`).join('')}</select></label>
        <button type="submit">Save sharing</button></form>
        <p class="note">Ask each time shows a prompt on this computer for every session. Managed computer lets people with Manage remotely connect without a prompt. A session bar is always visible here.</p>
        ${serviceRow}
        <h3>People who can view this computer</h3>
        ${grants.length ? grants.map(grant => `<div class="resource-row"><div><strong>${escape(grant.name)}</strong><p>${escape(grant.email)} · ${access(grant.permission)} · ${grant.status === 'accepted' ? 'Accepted' : 'Pending'}</p></div><button type="button" data-revoke="${escape(grant.id)}" aria-label="Revoke access for ${escape(grant.name)}">Revoke</button></div>`).join('') : '<p class="note">Nobody yet.</p>'}
        <div class="actions"><button type="button" data-share-self>Share with my other devices</button></div>
        <form data-desktop-invite>
        <label>Life email address<input name="email" type="email" required maxlength="254"></label>
        <label>Access<select name="permission"><option value="request">Request a session</option><option value="manage">Manage remotely</option></select></label>
        <button type="submit">Send invitation</button></form>`
      : '<p>Enroll this computer with your Life account to share it.</p><button type="button" data-enroll-desktop>Enroll this computer</button>'}
      </section>
      <section class="card"><h2>Computers you can view</h2>
      ${shared.length ? shared.map(item => `<div class="resource-row"><div><strong>${escape(item.name)}</strong><p>${escape(item.ownerName)} · ${access(item.access)}</p></div><button type="button" class="primary" data-connect="${escape(item.id)}" data-name="${escape(item.name)}">Connect</button></div>`).join('')
        : '<p class="note">No computers are shared with this Life account. On a desktop, choose Share with my other devices or ask its owner to invite you.</p>'}
      ${invitations.length ? `<h3>Invitations</h3>${invitations.map(invite => `<div class="resource-row"><div><strong>${escape(invite.name)}</strong><p>${escape(invite.ownerName)} · ${access(invite.permission)}</p></div><div class="actions"><button type="button" data-answer="${escape(invite.id)}" data-decision="accept" aria-label="Accept invitation for ${escape(invite.name)}">Accept</button> <button type="button" data-answer="${escape(invite.id)}" data-decision="decline" aria-label="Decline invitation for ${escape(invite.name)}">Decline</button></div></div>`).join('')}` : ''}
      <p data-remote-desktop-status role="status">${escape(message)}</p></section>`;
    const controls = [...host.querySelectorAll('button, input, select')];
    const change = async (action, extra, done = 'Saved.') => {
      const status = host.querySelector('[data-remote-desktop-status]');
      controls.forEach(control => { control.disabled = true; });
      status.textContent = action === 'connect' ? 'Connecting…' : 'Saving…';
      try {
        if (action === 'connect') {
          const result = await openViewer(extra.deviceId, extra.name);
          status.textContent = result.attended ? 'Waiting for the owner to approve this session on the computer.' : 'Connected.';
          controls.forEach(control => { control.disabled = false; });
          return;
        }
        const result = await request(action, extra);
        if (active()) await render(result?.serviceError ? 'Sharing saved. The Remote Desktop service did not start: ' + result.serviceError : done);
      } catch (error) {
        if (active()) { status.textContent = error.message; controls.forEach(control => { control.disabled = false; }); }
      }
    };
    const on = (selector, handler) => host.querySelectorAll(selector).forEach(node => { node.onclick = () => void handler(node); });
    on('[data-enroll-desktop]', () => change('enroll'));
    on('[data-share-self]', () => change('share-self', {}, 'Shared with your Life account. Your iPhone, iPad and other desktops can connect.'));
    on('[data-service]', node => change('service', {command: node.dataset.service}, 'Remote Desktop service ' + node.dataset.service + (node.dataset.service === 'stop' ? 'ped.' : 'ed.')));
    on('[data-permission]', node => change('service', {command: 'settings', kind: node.dataset.permission}, 'Opened System Settings.'));
    on('[data-revoke]', node => change('revoke', {grantId: node.dataset.revoke}, 'Access revoked. Any open session ended.'));
    on('[data-answer]', node => change('answer', {grantId: node.dataset.answer, decision: node.dataset.decision}));
    on('[data-connect]', node => change('connect', {deviceId: node.dataset.connect, name: node.dataset.name, client: platformLabel}));
    const sharing = host.querySelector('[data-desktop-sharing]');
    if (sharing) sharing.onsubmit = event => { event.preventDefault(); void change('sharing', {mode: sharing.elements.mode.value, expectedRevision: device.revision}); };
    const invite = host.querySelector('[data-desktop-invite]');
    if (invite) invite.onsubmit = event => { event.preventDefault(); void change('invite', {email: invite.elements.email.value, permission: invite.elements.permission.value}, 'Invitation sent if that address has a verified Life account.'); };
  };
  try { await render(); } catch (error) { if (active()) host.innerHTML = `<section class="card"><h2>Remote Desktop</h2><p class="banner">${escape(error.message)}</p></section>`; }
}
