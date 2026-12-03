export const swipePause = Object.freeze({defaultMs: 100, minMs: 50, maxMs: 400});

export function validateSwipePause(ms) {
  if (!Number.isInteger(ms) || ms < swipePause.minMs || ms > swipePause.maxMs) {
    throw Error('Choose a whole number from 50 to 400 milliseconds for the navigation swipe pause.');
  }
}

export function navigationPreferences(store, request) {
  let settings = store.get();
  if (request.action === 'set') {
    validateSwipePause(request.tabSwipePauseMs);
    settings = store.save({
      ...settings, preferences: {...settings.preferences, tabSwipePauseMs: request.tabSwipePauseMs}
    }, request.expectedRevision);
  } else if (request.action !== 'get') {
    throw Error('Choose get or set for navigation preferences.');
  }
  return {tabSwipePauseMs: settings.preferences?.tabSwipePauseMs ?? swipePause.defaultMs, ...swipePause, revision: settings.revision};
}

export function navigationTools(handle) {
  if (!handle) return [];
  return [{
    name: 'proteus_navigation', defer: 'never',
    description: 'Read or set the owning computer’s app-wide two-finger Back/Forward pause in Engine Room. Get the current value, limits and revision first. A set requires that revision and the requested pause in milliseconds. Ordinary chat tool permissions apply.',
    parameters: {type: 'object', required: ['action'], additionalProperties: false, properties: {
      action: {type: 'string', enum: ['get','set']}, expectedRevision: {type: 'string'},
      tabSwipePauseMs: {type: 'integer', minimum: swipePause.minMs, maximum: swipePause.maxMs}
    }},
    handler: async args => JSON.stringify(await handle(args))
  }];
}
