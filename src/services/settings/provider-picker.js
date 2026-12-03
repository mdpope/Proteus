const providerId = /^[a-z0-9][a-z0-9-]{0,63}$/;
const listKeys = ['order', 'hidden'];
const keys = [...listKeys, 'hideUnconfigured'];

export function validateProviderPickerPreferences(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).some(key => !keys.includes(key))) {
    throw new Error('Provider picker preferences must contain order, hidden providers, or hideUnconfigured.');
  }
  for (const key of listKeys) {
    const list = value[key];
    if (list !== undefined && (!Array.isArray(list) || list.length > 64 || list.some(id => typeof id !== 'string' || !providerId.test(id)) || new Set(list).size !== list.length)) {
      throw new Error(`Provider picker ${key} must be a list of unique provider IDs.`);
    }
  }
  if (value.hideUnconfigured !== undefined && typeof value.hideUnconfigured !== 'boolean') {
    throw new Error('Hide unconfigured providers must be a boolean.');
  }
}

export function providerPickerPreferences(store, request, providerIds = []) {
  let settings = store.get();
  if (request.action === 'set') {
    validateProviderPickerPreferences(request.preferences);
    const preferences = { ...settings.preferences, providerPicker: { ...settings.preferences?.providerPicker, ...request.preferences } };
    settings = store.save({ ...settings, preferences }, request.expectedRevision);
  } else if (request.action !== 'get') {
    throw new Error('Choose get or set for provider picker preferences.');
  }
  return { preferences: { order: [], hidden: [], hideUnconfigured: false, ...settings.preferences?.providerPicker },
    providers: [...new Set([...providerIds, 'rehearsal'])], revision: settings.revision };
}

export function providerPickerTools(handle) {
  if (!handle) return [];
  const providerList = {type: 'array', items: {type: 'string', pattern: providerId.source}, maxItems: 64, uniqueItems: true};
  return [{
    name: 'proteus_provider_picker', defer: 'never',
    description: 'Read or set the owning computer’s provider order and visibility for new chat pickers. Get current settings and revision first. Set only the preference fields requested, with that revision. Hidden providers remain available in Engine Room and in existing chats and schedules. Ordinary chat tool permissions apply.',
    parameters: {type: 'object', required: ['action'], additionalProperties: false, properties: {
      action: {type: 'string', enum: ['get', 'set']}, expectedRevision: {type: 'string'},
      preferences: {type: 'object', additionalProperties: false, properties: {order: providerList, hidden: providerList, hideUnconfigured: {type: 'boolean'}}}
    }},
    handler: async args => JSON.stringify(await handle(args))
  }];
}
