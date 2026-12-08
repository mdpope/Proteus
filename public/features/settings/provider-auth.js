const PROVIDERS = Object.freeze({
  copilot: { name: 'GitHub Copilot', hosts: ['github.com'] },
  codex: { name: 'Codex', hosts: ['auth.openai.com', 'chatgpt.com', 'login.openai.com'] },
  claude: { name: 'Claude', hosts: [] },
});
const STATES = new Set(['idle', 'installing', 'starting', 'waiting', 'verifying', 'connected', 'failed', 'cancelled', 'timed-out']);
const SIGNING_IN = new Set(['starting', 'waiting']);
const CAN_START = new Set(['checking', 'idle', 'failed', 'cancelled', 'timed-out']);
const START_ERRORS = new Set([
  'Wait for active provider work to finish before signing in.',
  'The previous sign-in is still closing. Retry shortly.',
  'Replace the separate Claude setup token in Keychain or switch to Claude Code sign-in.',
]);
const CLAUDE_NOTICES = new Set([
  'Continue sign-in in the system browser opened by Claude Code.',
  'Could not open the browser. Select Open sign-in page to retry.',
  'Open Proteus on this computer to start Claude browser sign-in.',
  'Claude Code did not provide a usable browser sign-in page. Retry or update Claude Code.',
]);
const active = new WeakMap();
const catalogRevision = catalog => JSON.stringify([catalog?.checkedAt, catalog?.attemptedAt, catalog?.available, catalog?.authenticationRequired]);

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

export function renderProviderAuthPanels(root, markup, options = {}) {
  const mounted = new Map([...root.querySelectorAll('[data-provider-auth]')].map(node => [node.dataset.providerAuth, node]));
  const scrollTop = root.scrollTop;
  const focused = root.ownerDocument.activeElement;
  const restoreFocus = [...mounted.values()].some(node => node.contains(focused));
  root.innerHTML = markup;
  for (const container of root.querySelectorAll('[data-provider-auth]')) {
    const providerId = container.dataset.providerAuth;
    if (!Object.hasOwn(PROVIDERS, providerId)) continue;
    const previous = mounted.get(providerId);
    const catalog = options.providerStatuses?.[providerId];
    if (previous) {
      container.replaceWith(previous);
      active.get(previous)?.refreshCatalog(catalog);
    } else renderProviderAuth(container, providerId, { ...options, catalog });
  }
  if (restoreFocus && focused.isConnected) focused.focus({ preventScroll: true });
  if (mounted.size) root.scrollTop = scrollTop;
}

export function renderProviderAuth(container, providerId, { api, openExternal, onConnected, catalog, runClaudeSetup } = {}) {
  if (!container || !Object.hasOwn(PROVIDERS, providerId) || typeof api !== 'function') throw new Error('Choose a supported local provider.');
  active.get(container)?.dispose();
  const provider = PROVIDERS[providerId];
  const isClaude = providerId === 'claude';
  let catalogVersion = catalogRevision(catalog);
  let state = 'checking', timer, generation = 0, pending = false, attempted = false, notified = false, authURL = null, accountLabel = null;
  let expiresAt = Date.now() + 600_000;
  let claudeSetup, setupError = '', setupShell = '', runtimeIssue, installable, progress = 0, openedURL, openOnReady = false;
  let canOpenBrowser = false, browserOpened = false, browserError = false, requestError = '', ownerNotice = '', pollError = false;
  const runtimeMessages = {
    missing: provider.name+' CLI was not found on this computer.',
    incompatible: provider.name+' CLI cannot run on this processor or macOS version.',
    startup: provider.name+' CLI could not start the expected protocol. Check the configured executable or install a compatible version.',
    installation: 'The download or runtime verification failed. Check the connection and macOS compatibility, then retry.',
  };
  const alive = () => container.isConnected && active.get(container)?.dispose === dispose;
  const inProgress = () => SIGNING_IN.has(state) || state === 'installing' || state === 'verifying';
  const stopPolling = () => { clearTimeout(timer); timer = undefined; };
  const dispose = () => { generation++; stopPolling(); if (active.get(container)?.dispose === dispose) active.delete(container); };
  const make = (tag, label, className) => {
    const node = container.ownerDocument.createElement(tag);
    node.textContent = label;
    if (className) node.className = className;
    return node;
  };
  const setText = (node, text) => { if (node.textContent !== text) node.textContent = text; };
  const button = (label, action, className) => {
    const node = make('button', label, className);
    node.type = 'button';
    node.onclick = () => { if (!node.hidden && alive() && !pending) void action(); };
    return node;
  };
  const heading = make('p', '', 'note');
  heading.setAttribute('role', 'status');
  heading.tabIndex = -1;
  const account = make('p', '', 'note');
  const row = make('div', '', 'actions');
  const signIn = button('', start, isClaude ? 'primary' : undefined);
  const install = button('Download and install '+provider.name+' CLI', () => start(true));
  const browser = button('Open sign-in page', openSignInPage, isClaude ? 'primary' : undefined);
  const cancelButton = button('', cancel);
  row.append(signIn, install, browser, cancelButton);
  container.replaceChildren(heading, account, row);

  // Keep the disclosure and its controls mounted so refreshes preserve keyboard focus and open state.
  const details = make('details', '', 'claude-setup-token');
  const setupSummary = make('summary', 'Separate Claude setup token');
  const setupDescription = make('p', '', 'note');
  const setupInstructions = make('pre', [
    '( setup_dir=$(mktemp -d -t proteus-claude-setup) &&',
    '  trap \'rm -rf -- "$setup_dir"\' EXIT &&',
    '  CLAUDE_CONFIG_DIR="$setup_dir" claude setup-token )',
    'security default-keychain -d user',
    'security add-generic-password -U -s "Proteus Claude Setup Token" -a "claude-code-oauth" -w',
  ].join('\n'));
  const setupHint = make('p', typeof runClaudeSetup === 'function'
    ? 'Run setup opens a private shell tab on this Mac. Sign in to Claude in your browser, copy the token the shell shows, then paste it only at the hidden password prompt. Agents, chats, transcripts and logs never receive this shell. A Claude subscription is required.'
    : 'Run these commands on the owning Mac. The first uses a temporary Claude configuration. Confirm the default Keychain is login before saving. Paste the token only into the hidden password prompt, then select Use setup token. A Claude subscription is required.', 'note');
  setupInstructions.hidden = typeof runClaudeSetup === 'function';
  const runSetup = button('Run setup', runPrivateSetup, 'primary');
  runSetup.hidden = typeof runClaudeSetup !== 'function';
  const useSetup = button('Use setup token', () => selectSetup('setup-token'));
  const resetSetup = button('Use Claude Code sign-in', () => selectSetup('claude-code'));
  const error = make('p', '', 'banner');
  error.setAttribute('role', 'alert');
  details.append(setupSummary, setupDescription, setupInstructions, setupHint, runSetup, useSetup, resetSetup, error);
  if (isClaude) container.append(details);
  const buttons = [signIn, install, browser, cancelButton, runSetup, useSetup, resetSetup];
  const labels = {
    checking: `Checking ${provider.name} sign-in…`, idle: `Connect ${provider.name} on this computer.`,
    starting: `Starting ${provider.name} sign-in on this computer…`, waiting: `Finish ${provider.name} sign-in on this computer. Checking automatically…`,
    verifying: `Checking the ${provider.name} connection…`,
    connected: `${provider.name} is connected.`, failed: `${provider.name} sign-in did not complete. Retry here or finish sign-in on this computer.`,
    cancelled: `${provider.name} sign-in was cancelled.`, 'timed-out': `${provider.name} sign-in timed out. Start again when ready.`,
  };

  function draw() {
    if (!alive()) return;
    const focused = container.ownerDocument.activeElement;
    const usesSetup = claudeSetup?.mode === 'setup-token';
    let message = state === 'installing' ? 'Installing '+provider.name+' CLI · '+progress+'%' :
      state === 'failed' && runtimeMessages[runtimeIssue] || labels[state] || labels.idle;
    if (isClaude) {
      if (usesSetup && state === 'connected') message = 'Connected · Setup token';
      else if (usesSetup && state === 'failed') message = 'Claude could not connect using the separate setup token.';
      else if (state === 'connected') message = 'Connected · Claude login';
      else if (pollError) message = 'Could not check Claude sign-in. Proteus will try again automatically.';
      else if (browserError && SIGNING_IN.has(state)) message = 'Could not open the browser. Select Open sign-in page to continue.';
      else if (state === 'waiting') {
        if (ownerNotice) message = ownerNotice;
        else if (browserOpened) message = 'Finish signing in to Claude in your browser. Proteus will check automatically.';
        else if (canOpenBrowser) message = 'Open the Claude sign-in page to continue.';
        else message = 'Waiting for Claude to finish signing in. Proteus will check automatically.';
      } else if (state === 'starting') message = 'Preparing the Claude sign-in page on this computer…';
      else if (state === 'failed' && !runtimeIssue) message = ownerNotice || 'Claude sign-in did not complete. Try signing in again.';
    }
    setText(heading, requestError || message);
    account.hidden = state !== 'connected' || usesSetup;
    setText(account, accountLabel ? `Account: ${accountLabel}` : 'Account name not reported by this provider.');
    signIn.hidden = usesSetup || !CAN_START.has(state) || (isClaude && state === 'checking');
    setText(signIn, isClaude ? 'Sign in to Claude' : state === 'idle' ? 'Connect / sign in' : 'Retry sign-in');
    install.hidden = state !== 'failed' || !installable;
    browser.hidden = !SIGNING_IN.has(state) || (isClaude ? !canOpenBrowser : !authURL || typeof openExternal !== 'function');
    setText(browser, isClaude && browserOpened && !browserError ? 'Reopen sign-in page' : 'Open sign-in page');
    cancelButton.hidden = !inProgress();
    setText(cancelButton, state === 'installing' ? 'Cancel installation' : 'Cancel sign-in');
    row.hidden = [signIn, install, browser, cancelButton].every(node => node.hidden);
    details.hidden = !claudeSetup?.supported;
    const missing = claudeSetup?.credentialState === 'missing';
    setText(setupDescription, setupShell || (missing ? 'No setup token saved yet.' : claudeSetup?.credentialNotice) || (usesSetup ? 'Proteus is using a token from the login Keychain.' :
      'Optional macOS credential mode. Proteus saves a separate Claude setup token in the login Keychain.'));
    runSetup.hidden = typeof runClaudeSetup !== 'function' || (usesSetup && !missing && claudeSetup?.credentialState === 'present');
    setText(runSetup, missing || !usesSetup ? 'Run setup' : 'Replace setup token');
    useSetup.hidden = missing && !usesSetup;
    setText(useSetup, usesSetup ? 'Recheck setup token' : 'Use setup token');
    resetSetup.hidden = !usesSetup;
    error.hidden = !setupError;
    setText(error, setupError);
    for (const control of buttons) control.setAttribute('aria-disabled', String(pending));
    if (buttons.includes(focused) && focused.hidden) {
      const next = details.contains(focused) ? setupSummary : [browser, signIn].find(node => !node.hidden) || heading;
      next.focus({ preventScroll: true });
    }
  }

  async function runPrivateSetup() {
    pending = true;
    setupError = '';
    setupShell = 'Complete both steps in the Claude setup token tab. Your current Claude login stays active until the new token is verified.';
    draw();
    let outcome;
    try {
      const finished = await runClaudeSetup();
      outcome = finished?.exitCode === 0 ? 'saved' : 'stopped';
    } catch (failure) {
      setupError = failure.message;
    } finally {
      setupShell = '';
      pending = false;
    }
    if (!alive()) return;
    if (outcome === 'saved') {
      claudeSetup = await call('setup-status').catch(() => claudeSetup);
      return selectSetup('setup-token');
    }
    if (outcome === 'stopped') setupError = 'Setup did not finish, so no token was saved or selected. Your current Claude login is unchanged.';
    claudeSetup = await call('setup-status').catch(() => claudeSetup);
    if (alive()) draw();
  }

  async function selectSetup(mode) {
    const current = ++generation;
    pending = true;
    stopPolling();
    setupError = '';
    draw();
    try {
      const value = await api('/api/provider-auth', { action: 'setup-select', providerId, mode });
      if (!alive() || current !== generation) return;
      claudeSetup = value;
      attempted = false;
      apply(value.connection);
      setupError = value.error || '';
      await onConnected?.(providerId);
    } catch (error) {
      setupError = error.message;
    } finally {
      if (alive() && current === generation) { pending = false; draw(); schedule(); }
    }
  }

  const call = action => api('/api/provider-auth', { action, providerId });
  function apply(value) {
    pollError = false;
    requestError = '';
    ownerNotice = '';
    if (!value || value.providerId !== providerId || !STATES.has(value.state)) {
      state = 'failed';
      authURL = null;
      canOpenBrowser = false;
      return;
    }
    state = value.state;
    runtimeIssue = value.runtimeIssue;
    installable = value.installable === true;
    progress = value.size > 0 ? Math.min(100, Math.floor(100 * value.received / value.size)) : 0;
    accountLabel = state === 'connected' && typeof value.accountLabel === 'string' && value.accountLabel.length <= 120 && !/[\u0000-\u001f\u007f]/.test(value.accountLabel) ? value.accountLabel : null;
    if (inProgress()) attempted = true;
    if (isClaude) {
      canOpenBrowser = SIGNING_IN.has(state) && value.canOpenBrowser === true;
      browserOpened = value.browserOpened === true;
      if (CLAUDE_NOTICES.has(value.message)) ownerNotice = value.message;
      if (browserOpened || !canOpenBrowser) browserError = false;
    } else {
      if (value.url !== undefined) authURL = allowedProviderAuthURL(providerId, value.url);
      else if (!SIGNING_IN.has(state)) authURL = null;
      if (providerId === 'codex' && openOnReady && authURL && openedURL !== authURL && typeof openExternal === 'function') {
        const approved = openedURL = authURL;
        Promise.resolve().then(() => openExternal(approved)).catch(() => { /* The manual action remains available. */ });
      }
    }
    if (typeof value.expiresAt === 'string' && Number.isFinite(Date.parse(value.expiresAt))) expiresAt = Math.min(Date.parse(value.expiresAt), Date.now() + 600_000);
    if (state === 'connected' && attempted && !notified) {
      notified = true;
      Promise.resolve().then(() => onConnected?.(providerId)).catch(() => {});
    }
  }

  function schedule() {
    stopPolling();
    if (inProgress()) timer = setTimeout(poll, Math.max(0, Math.min(3000, expiresAt - Date.now())));
  }

  function poll() {
    if (!alive() || pending || !inProgress()) return;
    if (Date.now() >= expiresAt) { state = 'timed-out'; authURL = null; draw(); return; }
    void readStatus();
  }

  async function readStatus() {
    const current = ++generation;
    try {
      const value = await call('status');
      if (!alive() || current !== generation) return;
      apply(value);
    } catch {
      if (!alive() || current !== generation) return;
      if (state === 'checking') state = 'idle';
      else if (inProgress()) {
        if (isClaude) pollError = true;
        else { state = 'failed'; authURL = null; }
      }
    }
    draw();
    schedule();
  }

  function refreshCatalog(catalog) {
    if (!isClaude) return;
    const revision = catalogRevision(catalog);
    if (revision === catalogVersion) return;
    catalogVersion = revision;
    if (!pending && !inProgress()) void readStatus();
  }

  async function openSignInPage() {
    if (browser.hidden) return;
    const current = ++generation;
    pending = true;
    browserError = false;
    requestError = '';
    stopPolling();
    draw();
    try {
      if (isClaude) {
        const value = await call('open-browser');
        if (!alive() || current !== generation) return;
        apply(value);
        browserError = canOpenBrowser && !browserOpened;
      } else {
        const approved = allowedProviderAuthURL(providerId, authURL);
        if (approved) await openExternal(approved);
      }
    } catch {
      browserError = true;
      if (!isClaude) requestError = 'Could not open the browser. Select Open sign-in page to retry.';
    } finally {
      if (alive() && current === generation) { pending = false; draw(); schedule(); }
    }
  }

  async function start(install = false) {
    const current = ++generation;
    pending = true;
    attempted = true;
    openOnReady = true;
    openedURL = null;
    notified = false;
    authURL = null;
    canOpenBrowser = browserOpened = browserError = pollError = false;
    requestError = '';
    runtimeIssue = null;
    state = 'starting';
    expiresAt = Date.now() + 600_000;
    stopPolling();
    draw();
    try {
      const value = await call(install === true ? 'install-runtime' : 'start');
      if (!alive() || current !== generation) return;
      apply(value);
    } catch (error) {
      if (!alive() || current !== generation) return;
      // A lost reply can leave an owner attempt running; observe its state before offering a retry.
      if (isClaude) {
        const value = await call('status').catch(() => null);
        if (!alive() || current !== generation) return;
        if (value && (SIGNING_IN.has(value.state) || ['installing', 'verifying', 'connected'].includes(value.state))) {
          apply(value);
          return;
        }
        if (START_ERRORS.has(error.message)) requestError = error.message;
      }
      state = 'failed';
    } finally {
      if (alive() && current === generation) { pending = false; draw(); schedule(); }
    }
  }

  async function cancel() {
    const current = ++generation;
    pending = true;
    requestError = '';
    stopPolling();
    draw();
    try {
      const value = await call('cancel');
      if (!alive() || current !== generation) return;
      if (isClaude) apply(value);
      else { state = 'cancelled'; authURL = null; }
    } catch {
      if (!alive() || current !== generation) return;
      if (isClaude) requestError = 'Could not confirm cancellation. Proteus will check Claude sign-in again.';
      else { state = 'failed'; authURL = null; }
    } finally {
      if (alive() && current === generation) { pending = false; draw(); schedule(); }
    }
  }

  active.set(container, { dispose, refreshCatalog });
  draw();
  if (isClaude) void call('setup-status').then(value => {
    if (!alive()) return;
    claudeSetup = value;
    details.open = value.mode === 'setup-token';
    draw();
  }).catch(() => {});
  void readStatus();
  return { dispose };
}
