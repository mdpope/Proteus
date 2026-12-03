import {showOpenRouterModels} from '../chats/openrouter-models.js';

const connections = {
  openrouter: { name: 'OpenRouter', keyPage: 'https://openrouter.ai/settings/keys', browse: true, description: 'Use an API key from your OpenRouter workspace. Requests use that workspace’s credits and routing settings. The key is stored on this computer.' },
  deepseek: { name: 'DeepSeek', keyPage: 'https://platform.deepseek.com/api_keys', description: 'Use a DeepSeek API key. Requests are billed to your DeepSeek account. This computer stores the key in protected credential storage.' },
};
const forms = new WeakMap();

export function clearProviderAPIKeyDraft(form) {
  if (forms.has(form)) form.elements.key.value = '';
}

export function mountOpenRouterSettings(root, status, options, previous) {
  mountAPIKeyProviderSettings(root, 'openrouter', status, options, previous);
}

export function mountAPIKeyProviderSettings(root, provider, status, {api, openExternal, refresh, toast}, previous) {
  if (!Object.hasOwn(connections, provider)) throw Error('Choose an API key provider.');
  const existing = forms.get(previous);
  if (existing?.provider === provider) {
    root.replaceChildren(previous);
    existing.update(status);
    return;
  }
  const {name, keyPage, browse: canBrowse, description} = connections[provider];
  const form = root.ownerDocument.createElement('form');
  form.dataset.apiKeyProvider = provider;
  form.innerHTML = `<p class="note">${description}</p><label>API key<input name="key" type="password" autocomplete="off" spellcheck="false" maxlength="246" required></label><div class="actions"><button type="submit">Save API key</button><button type="button" data-keys>Open ${name} API keys</button>${canBrowse?'<button type="button" data-models>Browse models &amp; favorites</button>':''}<button type="button" data-disconnect>Remove saved key</button></div>`;
  root.replaceChildren(form);
  const input = form.elements.key, buttons = [...form.querySelectorAll('button')];
  const browse = form.querySelector('[data-models]'), disconnect = form.querySelector('[data-disconnect]');
  let busy = false, browsing = false, currentStatus;
  function update(next) {
    currentStatus = next;
    for (const button of buttons) button.disabled = busy;
    if (browse) browse.disabled = busy || browsing || !(next?.models?.length || next?.modelCount);
    disconnect.hidden = !next?.credentialConfigured;
  }
  forms.set(form, { provider, update });
  update(status);
  async function configure(action) {
    if (busy) return;
    const key = input.value.trim();
    if (action === 'connect' && !key || action === 'disconnect' && !currentStatus?.credentialConfigured) return;
    clearProviderAPIKeyDraft(form);
    busy = true;
    update(currentStatus);
    try {
      await api('/api/'+provider+'/connection', {action, ...(action === 'connect' ? {key} : {})});
      await refresh();
    } catch (error) { toast(error.message); }
    finally { busy = false; if (form.isConnected) update(currentStatus); }
  }
  form.onsubmit = event => { event.preventDefault(); void configure('connect'); };
  disconnect.onclick = () => void configure('disconnect');
  if (browse) browse.onclick = async () => {
    if (busy || browsing) return;
    browsing = true;
    update(currentStatus);
    try {
      const catalog = currentStatus.models ? currentStatus : await api('/api/provider', {provider,force:false});
      if (!form.isConnected) return;
      if (catalog.models?.length) showOpenRouterModels({models: catalog.models});
      else toast(catalog.connectionError || name+' models are unavailable.');
    } catch (error) { toast(error.message); }
    finally { browsing = false; if (form.isConnected) update(currentStatus); }
  };
  form.querySelector('[data-keys]').onclick = () => Promise.resolve().then(() => openExternal(keyPage)).catch(error => toast(error.message));
}
