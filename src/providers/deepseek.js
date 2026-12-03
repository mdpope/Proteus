import {MtplxProvider} from './mtplx.js';
import {mtplxInput} from './mtplx-protocol.js';
import {ManagedCredentialVault} from '../services/integrations/managed-credential-vault.js';
import {beginDeepSeekCharge, deepSeekModels, loadDeepSeekMetadata} from './deepseek-catalog.js';

const endpoint = 'https://api.deepseek.com/v1';
const keyReference = 'provider.deepseek.v1';
const visionTypes = ['image/png', 'image/jpeg', 'image/gif', 'image/webp'];

async function readModels(request, key) {
  const response = await request(endpoint + '/models', {
    headers: {Authorization: 'Bearer ' + key},
    signal: AbortSignal.timeout(8000), redirect: 'error',
  }).catch(() => { throw Error('Could not reach DeepSeek to check the API key.'); });
  if (!response.ok) {
    await response.body?.cancel().catch(() => {});
    throw Error(`DeepSeek could not verify the API key (HTTP ${response.status}).`);
  }
  const value = await response.json().catch(() => null);
  if (!Array.isArray(value?.data)) throw Error('DeepSeek did not return a valid model list.');
  return value.data;
}

export class DeepSeekCredentials {
  constructor(home, storage, request = globalThis.fetch) {
    this.vault = new ManagedCredentialVault(home, storage);
    this.request = request;
  }
  key() { return this.vault.read(keyReference)?.key || ''; }
  async configure({action, key} = {}) {
    if (this.configuring) throw Error('DeepSeek connection setup is already in progress.');
    this.vault.requireAvailable();
    this.configuring = true;
    try {
      if (action === 'disconnect') return this.vault.write(keyReference, {key: null});
      if (action !== 'connect' || typeof key !== 'string' || !/^sk-[A-Za-z0-9_-]{16,240}$/.test(key)) {
        throw Error('Enter a DeepSeek API key.');
      }
      await readModels(this.request, key);
      this.vault.write(keyReference, {key});
    } finally { this.configuring = false; }
  }
}

export class DeepSeekProvider extends MtplxProvider {
  constructor({credentials, catalog, fetch: request = globalThis.fetch, loadMetadata = loadDeepSeekMetadata, ...options}, dependencies) {
    // Transport failures can include provider-supplied text. Use local diagnostics.
    const safeRequest = async (url, args) => {
      try { return await request(url, args); }
      catch {
        args.signal?.throwIfAborted();
        throw Error('Could not reach DeepSeek. Check the executing computer’s network connection.');
      }
    };
    super({...options, endpoint, fetch: safeRequest, validateEndpoint: () => endpoint, providerId: 'deepseek', label: 'DeepSeek'}, dependencies);
    this.credentials = credentials;
    this.catalog = catalog;
    this.loadMetadata = () => loadMetadata(request);
    this.acceptedMediaTypes = ['text/plain', ...visionTypes];
  }
  async discover(key) {
    const metadataLookup = Promise.resolve().then(this.loadMetadata)
      .catch(() => ({models: new Map(), pricingSchedule: null}));
    const [rows, metadata] = await Promise.all([readModels(this.request, key), metadataLookup]);
    const models = deepSeekModels(rows, metadata);
    if (!models.length) throw Error('DeepSeek did not advertise any chat models for this account.');
    return models;
  }
  async models() {
    const catalog = this.catalog ? await this.catalog() : null;
    if (catalog?.available) return catalog.models;
    if (catalog) throw Error(catalog.connectionError || 'Connect DeepSeek in Engine Room → Providers on the executing computer.');
    return this.discover(this.turnKey || this.credentials.key());
  }
  async status() {
    let key = '', models = [], connectionError;
    try { key = this.credentials.key(); }
    catch { connectionError = 'DeepSeek needs protected credential storage on this computer.'; }
    if (key) {
      try { models = await this.discover(key); }
      catch { connectionError = 'Could not refresh DeepSeek. Check the API key and the executing computer’s network connection.'; }
    }
    return {
      provider: this.providerId, label: this.label, available: models.length > 0,
      credentialConfigured: !!key, models, ...(models.length ? {defaultModel: models[0].id} : {}),
      ...(connectionError ? {connectionError} : {}),
      capabilities: {
        steering: false, tools: true,
        context: 'DeepSeek receives model input and approved tool results. Usage is billed to the executing computer’s DeepSeek API key.',
      },
    };
  }
  async run(args) {
    this.turnKey = this.credentials.key();
    if (!this.turnKey) throw Error('Connect DeepSeek in Engine Room → Providers on the executing computer.');
    try { await super.run(args); }
    finally { this.turnKey = null; }
  }
  get executionLocation() { return 'cloud'; }
  input(prompt, attachments, model) {
    const content = mtplxInput(prompt, attachments, model, visionTypes);
    return Array.isArray(content) && content.every(part => part.type === 'text')
      ? content.map(part => part.text).join('\n\n')
      : content;
  }
  messages(run, prompt, instructions, model) {
    if (run.deepSeekHistoryModel && run.deepSeekHistoryModel !== model.id && run.mtplxHistory) {
      // A different model can continue the visible conversation without the
      // preceding model's opaque reasoning, tool-call state, or unsupported images.
      const history = run.mtplxHistory.filter(message => message.role !== 'tool').map(({role, content}) => ({
        role,
        content: !model.supportsVision && Array.isArray(content)
          ? content.map(part => part.type === 'text' ? part.text : '[Previously supplied image]').join('\n')
          : content,
      })).filter(message => message.content);
      return super.messages({...run, mtplxHistory: history}, prompt, instructions);
    }
    return super.messages(run, prompt, instructions);
  }
  retainMessages(run, messages, model) {
    run.deepSeekHistoryModel = model.id;
    super.retainMessages(run, messages);
  }
  completionOptions(schedule, model, definitions) {
    const effectiveMode = schedule.reasoningMode || model.controls.defaultReasoningMode;
    return {
      ...(schedule.reasoningMode ? {thinking: {type: schedule.reasoningMode === 'on' ? 'enabled' : 'disabled'}} : {}),
      ...(schedule.reasoningEffort && effectiveMode !== 'off' ? {reasoning_effort: schedule.reasoningEffort} : {}),
      ...(definitions.length ? {tools: definitions, tool_choice: 'auto'} : {}),
    };
  }
  requestHeaders() { return {Authorization: 'Bearer ' + this.turnKey}; }
  // DeepSeek expects the exact reasoning deltas from every earlier assistant
  // response when tools are used, including after the owner restarts a chat.
  assistantMetadata() {
    let reasoning;
    return {
      observe(delta) {
        if (typeof delta?.reasoning_content !== 'string') return;
        reasoning = (reasoning ?? '') + delta.reasoning_content;
        if (reasoning.length > 2_000_000) throw Error('DeepSeek reasoning exceeded the supported limit.');
      },
      value() { return reasoning !== undefined ? {reasoning_content: reasoning} : {}; },
    };
  }
  beginRequest(run, update, model) { return beginDeepSeekCharge(run, update, model); }
  async completionError(status, response) {
    await response.body?.cancel().catch(() => {});
    const action = {
      401: 'Verify the executing computer’s API key.',
      402: 'Check the DeepSeek account balance.',
      403: 'Check access to the model in the DeepSeek account.',
      429: 'The DeepSeek account is rate limited.',
    }[status] || 'Check chat input and model availability.';
    return Error(`DeepSeek HTTP ${status}. ${action}`);
  }
  streamError() { return Error('DeepSeek interrupted the generation. Check the DeepSeek account for its status.'); }
}
