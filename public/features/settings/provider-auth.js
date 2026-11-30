const PROVIDERS = Object.freeze({
  copilot: { name: 'GitHub Copilot', hosts: ['github.com'] },
  codex: { name: 'Codex', hosts: ['auth.openai.com', 'chatgpt.com', 'login.openai.com'] },
  claude: { name: 'Claude', hosts: ['claude.ai', 'console.anthropic.com'] },
});
const STATES = new Set(['idle', 'installing', 'starting', 'waiting', 'connected', 'failed', 'cancelled', 'timed-out']);
const active = new WeakMap();

export function allowedProviderAuthURL(providerId, value) {
  const provider = PROVIDERS[providerId];
  if (!provider || typeof value !== 'string' || value.length > 4096) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password || url.port || url.hash || !provider.hosts.includes(url.hostname.toLowerCase())) return null;
    if ([...url.searchParams.keys()].some(key => /^(?:code|token|access_token|id_token|refresh_token|password|client_secret)$/i.test(key))) return null;
    return url.href;
  } catch { return null; }
}

export function renderProviderAuth(container, providerId, { api, openExternal, onConnected } = {}) {
  if (!container || !PROVIDERS[providerId] || typeof api !== 'function') throw new Error('Choose a supported local provider.');
  active.get(container)?.dispose();
  const provider = PROVIDERS[providerId];
  let state = 'checking', timer, generation = 0, pending = false, startedHere = false, notified = false, authURL = null, accountLabel = null;
  let expiresAt = Date.now() + 600_000;
  let claudeSetup, setupError = '', runtimeIssue, installable, progress = 0, openedURL, openOnReady = false;
  const runtimeMessages = {
    missing: provider.name+' CLI was not found on this computer.',
    incompatible: provider.name+' CLI cannot run on this processor or macOS version.',
    startup: provider.name+' CLI could not start the expected protocol. Check the configured executable or install a compatible version.',
    installation: 'The download or runtime verification failed. Check the connection and macOS compatibility, then retry.'
  };
  const alive = () => container.isConnected && active.get(container)?.dispose === dispose;
  const stopPolling = () => { clearTimeout(timer); timer = undefined; };
  const dispose = () => { generation++; stopPolling(); if (active.get(container)?.dispose === dispose) active.delete(container); };
  const make = (tag, label, className) => { const node = document.createElement(tag); node.textContent = label; if (className) node.className = className; return node; };
  const labels = {
    checking: `Checking ${provider.name} sign-in…`, idle: `Connect ${provider.name} on this computer.`,
    starting: `Starting ${provider.name} sign-in on this computer…`, waiting: `Finish ${provider.name} sign-in on this computer. Checking automatically…`,
    connected: `${provider.name} is connected.`, failed: `${provider.name} sign-in did not complete. Retry here or finish sign-in on this computer.`,
    cancelled: `${provider.name} sign-in was cancelled.`, 'timed-out': `${provider.name} sign-in timed out. Start again when ready.`,
  };
  function draw() {
    if (!alive()) return;
    container.replaceChildren();
    const message = state === 'installing' ? 'Installing '+provider.name+' CLI · '+progress+'%' : state === 'failed' && runtimeMessages[runtimeIssue] || labels[state] || labels.idle;
    const heading = make('p', message, 'note'); heading.setAttribute('role', 'status'); container.append(heading);
    if (state === 'connected' && claudeSetup?.mode !== 'setup-token') container.append(make('p', accountLabel ? `Account: ${accountLabel}` : 'Account name not reported by this provider.', 'note'));
    const row = make('div', '', 'actions'); container.append(row);
    const button = (label, action) => { const item = make('button', label); item.type = 'button'; item.disabled = pending; item.addEventListener('click', action); row.append(item); return item; };
    if (claudeSetup?.mode !== 'setup-token' && ['checking', 'idle', 'failed', 'cancelled', 'timed-out'].includes(state)) button(state === 'idle' ? 'Connect / sign in' : 'Retry sign-in', start);
    if (state === 'failed' && installable) button('Download and install '+provider.name+' CLI', () => start(true));
    if (authURL && typeof openExternal === 'function' && ['starting', 'waiting'].includes(state)) button('Open sign-in page', () => { const approved = allowedProviderAuthURL(providerId, authURL); if (approved) Promise.resolve(openExternal(approved)).catch(() => { if(alive()) heading.textContent='Could not open the browser. Select Open sign-in page to retry.'; }); });
    if (['starting', 'waiting','installing'].includes(state)) button(state==='installing'?'Cancel installation':'Cancel sign-in', cancel);
    if (claudeSetup?.supported) {
      const details=make('details','','claude-setup-token');details.open=claudeSetup.mode==='setup-token'||!!setupError;
      details.append(make('summary','Separate Claude setup token'),make('p',claudeSetup.mode==='setup-token'?'Proteus is using the Keychain item for Claude.':'Generate a token privately on this Mac and store it in the login Keychain.', 'note'));
      details.append(make('pre','claude setup-token\nsecurity add-generic-password -U -s "Proteus Claude Setup Token" -a "claude-code-oauth" -w'));
      details.append(make('p','Paste the generated token only into the password prompt. A Claude subscription is required.', 'note'));
      const use=make('button',claudeSetup.mode==='setup-token'?'Recheck setup token':'Use setup token');use.type='button';use.disabled=pending;use.onclick=()=>void selectSetup('setup-token');details.append(use);
      if(claudeSetup.mode==='setup-token'){const reset=make('button','Use Claude Code sign-in');reset.type='button';reset.disabled=pending;reset.onclick=()=>void selectSetup('claude-code');details.append(reset);}
      if(setupError){const error=make('p',setupError,'banner');error.setAttribute('role','alert');details.append(error);}
      container.append(details);
    }
  }
  async function selectSetup(mode) {
    if(!alive()||pending)return;
    pending=true;setupError='';draw();
    try {
      claudeSetup=await api('/api/provider-auth',{action:'setup-select',providerId,mode});
      apply(claudeSetup.connection);
      setupError=claudeSetup.error||'';
      if(alive())await onConnected?.(providerId);
    } catch(error) { setupError=error.message; }
    finally { pending=false;draw(); }
  }
  async function call(action) { return api('/api/provider-auth', { action, providerId }); }
  function apply(value) {
    if (!value || value.providerId !== providerId || !STATES.has(value.state)) { state = 'failed'; authURL = null; return; }
    state = value.state;
    runtimeIssue = value.runtimeIssue;
    installable = value.installable === true;
    progress = value.size > 0 ? Math.min(100,Math.floor(100 * value.received / value.size)) : 0;
    accountLabel = state === 'connected' && typeof value.accountLabel === 'string' && value.accountLabel.length <= 120 && !/[\u0000-\u001f\u007f]/.test(value.accountLabel) ? value.accountLabel : null;
    if (['starting', 'waiting'].includes(state)) startedHere = true;
    if (value.url !== undefined) authURL = allowedProviderAuthURL(providerId, value.url);
    else if (!['starting', 'waiting'].includes(state)) authURL = null;
    if(providerId==='codex' && openOnReady && authURL && openedURL!==authURL && typeof openExternal==='function') {
      openedURL=authURL;
      Promise.resolve(openExternal(authURL)).catch(()=>{ /* The manual action remains available. */ });
    }
    if (typeof value.expiresAt === 'string' && Number.isFinite(Date.parse(value.expiresAt))) expiresAt = Math.min(Date.parse(value.expiresAt), Date.now() + 600_000);
    if (state === 'connected' && startedHere && !notified) { notified = true; Promise.resolve(onConnected?.(providerId)).catch(() => {}); }
  }
  const schedule = () => { stopPolling(); if (['installing','starting', 'waiting'].includes(state) && Date.now() < expiresAt) timer = setTimeout(poll, 3000); };
  async function poll() {
    if (!alive() || pending || !['installing','starting', 'waiting'].includes(state)) return;
    if (Date.now() >= expiresAt) { state = 'timed-out'; authURL = null; draw(); return; }
    const current = ++generation;
    try { const value = await call('status'); if (!alive() || current !== generation) return; apply(value); }
    catch { if (!alive() || current !== generation) return; state = 'failed'; authURL = null; }
    draw(); schedule();
  }
  async function start(install=false) {
    if (!alive() || pending) return;
    const current = ++generation; pending = true; startedHere = true; openOnReady = true; openedURL = null; notified = false; authURL = null; state = 'starting'; expiresAt = Date.now() + 600_000; stopPolling(); draw();
    try { const value = await call(install===true?'install-runtime':'start'); if (!alive() || current !== generation) return; apply(value); }
    catch { if (!alive() || current !== generation) return; state = 'failed'; }
    finally { if (alive() && current === generation) { pending = false; draw(); schedule(); } }
  }
  async function cancel() {
    if (!alive() || pending) return;
    const current = ++generation; pending = true; stopPolling(); draw();
    try { await call('cancel'); if (!alive() || current !== generation) return; state = 'cancelled'; authURL = null; }
    catch { if (!alive() || current !== generation) return; state = 'failed'; }
    finally { if (alive() && current === generation) { pending = false; draw(); } }
  }
  active.set(container, { dispose });
  draw();
  if(providerId==='claude')void call('setup-status').then(value=>{if(alive()){claudeSetup=value;draw();}}).catch(()=>{});
  void call('status').then(value => { if (!alive() || state !== 'checking') return; apply(value); draw(); schedule(); }).catch(() => { if (alive() && state === 'checking') { state = 'idle'; draw(); } });
  return { dispose };
}
