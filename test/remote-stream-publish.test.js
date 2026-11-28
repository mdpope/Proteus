import test from 'node:test';
import assert from 'node:assert/strict';
import { RemoteHost } from '../src/services/remote/remote.js';

// Streamed transcript batches must not rebuild the full owner state on the desktop
// main thread; only the watched chat page is published. Full publishes still observe state.
function host() {
  let stateReads = 0;
  const observed = [];
  const service = {
    get context() { stateReads++; throw new Error('full owner state must not be assembled'); },
    engine: { runs: new Map(), getRun() { throw new Error('no watched chats'); } },
  };
  return {
    value: { config: { enabled: true }, service, peers: new Map(), runVersions: new Map(), stateDirty: false,
      stateStream: { observe: state => observed.push(state) } },
    stateReads: () => stateReads,
    observed,
  };
}

test('stream-only publish skips owner state assembly and leaves pending state dirty', () => {
  const h = host();
  h.value.stateDirty = true;
  RemoteHost.prototype.publish.call(h.value, { streamOnly: true });
  assert.equal(h.stateReads(), 0);
  assert.equal(h.observed.length, 0);
  assert.equal(h.value.stateDirty, true, 'a later full publish still owes peers the state change');
});

test('full publish assembles owner state and clears the dirty flag', () => {
  const h = host();
  h.value.stateDirty = true;
  assert.throws(() => RemoteHost.prototype.publish.call(h.value), /full owner state must not be assembled/);
  assert.equal(h.stateReads(), 1);
  assert.equal(h.value.stateDirty, false);
});

test('disabled remote access publishes nothing', () => {
  const h = host();
  h.value.config.enabled = false;
  assert.equal(RemoteHost.prototype.publish.call(h.value), undefined);
  assert.equal(h.stateReads(), 0);
});
