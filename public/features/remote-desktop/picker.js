export async function mountRemoteDesktopPicker(host, {list, connect, active, escape, demo, preferredDeviceId, focusPreferred = active}) {
  host.innerHTML = '<section class="card"><h2>Shared computers</h2><div data-desktop-devices></div><p role="status" data-desktop-picker-status>Loading computers…</p></section>';
  const status = host.querySelector('[data-desktop-picker-status]');
  try {
    const {devices} = await list();
    if (!active()) return;
    const rows = host.querySelector('[data-desktop-devices]');
    rows.innerHTML = devices.map(device => `<div class="resource-row"><div><strong>${escape(device.name)}</strong><p>${escape(device.ownerName || '')}</p></div><button type="button" class="primary" data-device="${escape(device.id)}">Connect</button></div>`).join('');
    status.textContent = devices.length ? '' : 'No computers are shared with this Life account.';
    const buttons = [...rows.querySelectorAll('[data-device]')];
    const preferred = buttons.find(button => button.dataset.device === preferredDeviceId);
    if (preferred) {
      preferred.closest('.resource-row').dataset.lastConnected = '';
      preferred.setAttribute('aria-current', 'true');
      if (focusPreferred()) preferred.focus();
    }
    for (const button of buttons) button.onclick = async () => {
      if (!active() || buttons.some(item => item.disabled)) return;
      buttons.forEach(item => { item.disabled = true; });
      status.textContent = 'Connecting…';
      try {
        const device = devices.find(item => item.id === button.dataset.device);
        if (demo) {
          const {mountDemoViewer} = await import('./viewer-demo.js');
          if (active()) demo(host, mountDemoViewer, device);
        } else {
          await connect(device);
        }
      } catch (error) {
        if (active()) status.textContent = error.message;
      } finally {
        buttons.forEach(item => { item.disabled = false; });
        if (button.isConnected && focusPreferred() && document.activeElement === document.body) button.focus();
      }
    };
  } catch (error) {
    if (active()) status.textContent = error.message;
  }
}
