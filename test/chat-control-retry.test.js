import test from 'node:test';
import assert from 'node:assert/strict';
import { ChatControl } from '../src/services/chats/chat-control.js';

// A finished task whose result cannot be delivered must stop polling, tell the operator
// once in the originating chat, and wait for an explicit Retry or Abandon.
function control(now, behavior) {
  const calls = { deliver: 0, update: 0 }, events = [];
  const parent = { id: 'origin', events: [] };
  const task = { id: 't1', state: 'accepted', status: 'completed', args: {}, chatId: 'target', originChatId: 'origin', deliveries: [{ id: 'd1', view: { title: 'Synthetic delegated chat' } }] };
  const live = { id: 't2', state: 'accepted', status: 'running', args: {} };
  const value = Object.assign(Object.create(ChatControl.prototype), {
    closed: false, tasks: new Map([[task.id, task], [live.id, live]]), retryBackoff: new Map(), now: () => now.value,
    service: { engine: { runs: new Map([['origin', parent]]), getRun: () => parent, event: (run, role, text, data) => events.push({ run: run.id, role, text, data }) } },
    save() {}, async authorizeTask() {},
    async deliver() { calls.deliver++; if (behavior.deliverFails) throw Error('Task feedback delivery is unconfirmed. Inspect the originating session before retrying.'); task.deliveries[0].deliveredAt = 'x'; },
    async updateTask() { calls.update++; if (behavior.updateFails) throw Error('This computer is not paired.'); },
  });
  return { calls, task, events, value };
}

test('a failed feedback delivery is held, never polled again, and announced once in its originating chat', async () => {
  const now = { value: 0 }, c = control(now, { deliverFails: true });
  await c.value.refresh();
  assert.equal(c.calls.deliver, 1);
  assert.match(c.task.deliveryHeld.reason, /unconfirmed/);
  for (let index = 0; index < 5; index++) { now.value += 3_600_000; await c.value.refresh(); }
  assert.equal(c.calls.deliver, 1, 'held deliveries are not retried automatically');
  assert.equal(c.events.length, 1);
  assert.equal(c.events[0].run, 'origin');
  assert.equal(c.events[0].data.taskDeliveryHeld.taskId, 't1');
  assert.match(c.events[0].text, /Synthetic delegated chat[\s\S]*Retry[\s\S]*Abandon/);
});

test('the operator can abandon a held delivery, and only the operator can resolve it', async () => {
  const now = { value: 0 }, c = control(now, { deliverFails: true });
  await c.value.refresh();
  await assert.rejects(c.value.resolveDelivery('some-agent-chat', { taskId: 't1', decision: 'abandon' }), /operator/);
  assert.deepEqual(await c.value.resolveDelivery('operator', { taskId: 't1', decision: 'abandon' }), { taskId: 't1', decision: 'abandoned' });
  assert.ok(c.task.deliveries[0].abandonedAt);
  assert.equal(c.task.deliveryHeld, undefined);
  now.value += 3_600_000; await c.value.refresh();
  assert.equal(c.calls.deliver, 1, 'abandoned deliveries are never attempted');
  await assert.rejects(c.value.resolveDelivery('operator', { taskId: 't1', decision: 'retry' }), /no longer held/);
});

test('retry delivers once on request and re-holds without polling if it still fails', async () => {
  const now = { value: 0 }, behavior = { deliverFails: true }, c = control(now, behavior);
  await c.value.refresh();
  await assert.rejects(c.value.resolveDelivery('operator', { taskId: 't1', decision: 'retry' }), /still unavailable/);
  assert.ok(c.task.deliveryHeld);assert.equal(c.calls.deliver, 2);
  behavior.deliverFails = false;
  assert.deepEqual(await c.value.resolveDelivery('operator', { taskId: 't1', decision: 'retry' }), { taskId: 't1', decision: 'delivered' });
  assert.equal(c.calls.deliver, 3);assert.equal(c.task.deliveryHeld, undefined);
});

test('live task polling still backs off to one minute and resets after success', async () => {
  const now = { value: 0 }, behavior = { updateFails: true }, c = control(now, behavior);
  c.task.deliveries[0].deliveredAt = 'already';
  for (let index = 0; index < 12; index++) { now.value += 60000; await c.value.refresh(); }
  assert.equal(c.calls.update, 12, 'a disconnected live task is still checked every minute');
  behavior.updateFails = false; now.value += 60000; await c.value.refresh(); await c.value.refresh();
  assert.equal(c.calls.update, 14, 'success clears the backoff so the next poll runs immediately');
});

test('previously failed deliveries load as held without posting to their finished chats', async t => {
  const fs = await import('node:fs'), os = await import('node:os'), path = await import('node:path'), { randomUUID } = await import('node:crypto');
  const { privateTemporaryDirectory } = await import('../src/shared/private-paths.cjs');
  const home = fs.realpathSync(privateTemporaryDirectory(path.join(os.tmpdir(), 'proteus-held-'))); t.after(() => fs.rmSync(home, { recursive: true, force: true }));
  fs.mkdirSync(path.join(home, 'chat-control', 'tasks'), { recursive: true });
  const id = randomUUID(), failed = { schemaVersion: 1, id, operationId: randomUUID(), actor: 'chat-a', hostId: randomUUID(), digest: 'd', state: 'accepted', status: 'completed', args: {}, deliveryError: 'This computer is not paired.', deliveries: [{ id: randomUUID(), view: {} }] };
  fs.writeFileSync(path.join(home, 'chat-control', 'tasks', id + '.json'), JSON.stringify(failed));
  const events = [];
  const control = new ChatControl({ home, engine: { event: (...args) => events.push(args), runs: new Map() } }, { pollMs: 0 }); t.after(() => control.close());
  assert.equal(control.tasks.get(id).deliveryHeld.migrated, true);
  assert.equal(JSON.parse(fs.readFileSync(path.join(home, 'chat-control', 'tasks', id + '.json'), 'utf8')).deliveryHeld.reason, 'This computer is not paired.');
  await control.refresh();
  assert.deepEqual(events, [], 'no message is added to finished originating chats');
});
