import { uniqueModels } from '../../public/features/chats/model-choices.js';
// Provider adapters publish this common capability shape; clients never invent model limits.
const positive = value => Number.isFinite(value) && value > 0 ? value : null;
const identifiers = values => [...new Set((Array.isArray(values) ? values : []).filter(v => typeof v === 'string' && /^[a-zA-Z0-9_.-]{1,80}$/.test(v)))];
export function copilotModel(model) {
  const limits = model.capabilities?.limits || {}; const prices = model.billing?.tokenPrices || {};
  const output = positive(limits.max_output_tokens);
  const supported = model.capabilities?.supports?.reasoningEffort;
  const efforts = supported === false ? [] : identifiers(model.supportedReasoningEfforts || model.capabilities?.supports?.reasoning_effort);
  const tier = (id, budget) => ({ id, promptTokens: positive(budget), totalTokens: positive(budget) && output ? budget + output : id === 'default' && !prices.longContext && !model.supportedContextTiers?.some(id => id !== 'default') ? positive(limits.max_context_window_tokens) : null });
  const multipleTiers = !!prices.longContext || model.supportedContextTiers?.some(id => id !== 'default');
  const contextTiers = [tier('default', prices.maxPromptTokens ?? prices.contextMax ?? (multipleTiers ? null : limits.max_prompt_tokens))];
  if (prices.longContext) contextTiers.push(tier('long_context', prices.longContext.maxPromptTokens ?? prices.longContext.contextMax));
  for (const id of identifiers(model.supportedContextTiers)) if (!contextTiers.some(t => t.id === id)) contextTiers.push(tier(id));
  return { ...model, controls: { reasoningEfforts: efforts, reasoningSupported: supported ?? (efforts.length ? true : null), defaultReasoningEffort: efforts.includes(model.defaultReasoningEffort) ? model.defaultReasoningEffort : null, contextTiers, maxOutputTokens: output } };
}
export function validateModelOptionShape(value) {
  for (const key of ['reasoningEffort', 'reasoningMode', 'contextTier', 'serviceTier']) if (value[key] != null && (typeof value[key] !== 'string' || (value[key] !== '' && !/^[a-zA-Z0-9_.-]{1,80}$/.test(value[key])))) throw new Error(`${key} must be a provider-advertised option ID.`);
}
export function validateModelOptions(schedule, model) {
  validateModelOptionShape(schedule);
  if (schedule.reasoningMode && !model.controls?.reasoningModes?.includes(schedule.reasoningMode)) throw new Error(`Reasoning mode ${schedule.reasoningMode} is unavailable for ${model.id}. Refresh models and choose a supported mode or Provider default.`);
  if (model.policy?.state === 'disabled') throw new Error(`Model ${model.id} is disabled for this account.`);
  if (schedule.reasoningEffort && !model.controls?.reasoningEfforts?.includes(schedule.reasoningEffort)) throw new Error(`Reasoning effort ${schedule.reasoningEffort} is unavailable for ${model.id}. Refresh models and choose a supported effort or Provider default.`);
  if (schedule.serviceTier && !model.controls?.serviceTiers?.some(t => t.id === schedule.serviceTier)) throw new Error(`Service tier ${schedule.serviceTier} is unavailable for ${model.id}. Refresh models and choose a supported speed.`);
  if (schedule.contextTier && schedule.contextTier !== 'default' && !model.controls?.contextTiers?.some(t => t.id === schedule.contextTier)) throw new Error(`Context tier ${schedule.contextTier} is unavailable for ${model.id}. Refresh models and choose a supported context size.`);
}
export class ModelCatalog {
  constructor(load, { ttl = 5 * 60_000, now = () => Date.now(), reportConnection = false } = {}) { this.load = load; this.ttl = ttl; this.now = now; this.value = null; this.lastAttempt = null; this.pending = null; this.reportConnection = reportConnection; }
  async get(force = false) {
    if (this.pending) return this.pending;
    if (!force && this.lastAttempt !== null && this.now() - this.lastAttempt < this.ttl) return this.value;
    this.lastAttempt = this.now();
    this.pending = (async () => {
      let reported;
      try {
        const result = reported = await this.load();
        if (!this.reportConnection && (result.error || result.available === false)) throw new Error(result.error || 'Provider unavailable.');
        this.value = { ...result, models: uniqueModels(result.models), stale: false, attemptedAt: null, checkedAt: new Date(this.now()).toISOString(), refreshIntervalMs: this.ttl, error: null };
      } catch (error) {
        const signedOut=reported?.authenticationRequired===true;
        const latestFailure={error:error.message,attemptedAt:new Date(this.now()).toISOString(),refreshIntervalMs:this.ttl};
        if(signedOut){
          this.value={...reported,...latestFailure,available:false,models:[],checkedAt:null,stale:false};
        }else{
          this.value = { ...(this.value || { available: false, models: [], checkedAt: null }), ...(Array.isArray(reported?.sources)?{sources:reported.sources}:{}), ...(typeof reported?.configured==='boolean'?{configured:reported.configured}:{}), ...(reported?.authenticationCommand ? { authenticationCommand: reported.authenticationCommand } : {}), ...(reported?.authenticationMode ? { authenticationMode: reported.authenticationMode } : {}), ...(reported?.authenticationRequired != null || this.value?.authenticationRequired != null ? { authenticationRequired: false } : {}), ...latestFailure, stale:true };
        }
      }
      return this.value;
    })().finally(() => { this.pending = null; });
    return this.pending;
  }
}

// Large, on-demand catalogs stay out of ordinary owner state and chat deltas.
export function providerCatalogSummaries(catalogs) {
  return Object.fromEntries(Object.entries(catalogs).map(([id, catalog]) => {
    if (id !== 'openrouter' || !catalog.value) return [id, catalog.value];
    const {models = [], ...summary} = catalog.value;
    return [id, {...summary, modelCount: models.length}];
  }));
}

// A message captures its next-turn settings; provider identity never changes here.
export function chatModelOptions(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Model options must be an object.');
  if (typeof value.model !== 'string' || value.model.length > 200 || /[\r\n]/.test(value.model)) throw new Error('Choose a model from the catalog.');
  validateModelOptionShape(value);
  return { model: value.model, reasoningEffort: value.reasoningEffort || '', ...(Object.hasOwn(value,'reasoningMode')?{reasoningMode:value.reasoningMode||''}:{}), contextTier: value.contextTier || 'default', serviceTier: value.serviceTier || '' };
}
