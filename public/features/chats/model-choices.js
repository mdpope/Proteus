// Provider IDs are identities; equal labels may represent different models.
// Keep original ordering and use the last advertised record for a repeated ID.
export function uniqueModels(models = []) {
  const byId = new Map();
  for (const model of models) if (typeof model?.id === 'string' && model.id) byId.set(model.id, model);
  return [...byId.values()];
}

export function providerUsesModel(provider) {
  return !!provider && provider !== 'rehearsal' && provider !== 'local-process';
}

// A fixed capacity or the standard service alone offers no turn choice. While
// an older owner's catalog is missing, keep a non-default saved value reviewable.
const choiceKeys = {
  reasoningMode: 'reasoningModes', reasoningEffort: 'reasoningEfforts',
  contextTier: 'contextTiers', serviceTier: 'serviceTiers',
};
export function modelControlVisible(controls, key, value = '') {
  if (key === 'reasoningEffort' && controls?.reasoningSupported === false) return false;
  const adjustable = id => !!id && id !== 'default' && !(key === 'serviceTier' && id === 'standard');
  const choices = controls?.[choiceKeys[key]];
  if (!Array.isArray(choices)) return !Object.keys(controls || {}).length && adjustable(value);
  return choices.some(choice => adjustable(typeof choice === 'string' ? choice : choice?.id));
}
export function optionsForModelChange(controls={},values={}) {
  return {reasoningEffort:controls?.reasoningEfforts?.includes(values.reasoningEffort)?values.reasoningEffort:'',contextTier:controls?.contextTiers?.some(t=>t.id===values.contextTier)?values.contextTier:'default',serviceTier:controls?.serviceTiers?.some(t=>t.id===values.serviceTier)?values.serviceTier:''};
}
