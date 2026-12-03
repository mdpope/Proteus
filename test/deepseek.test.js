import assert from 'node:assert/strict';
import {mkdtemp, readdir, readFile, rm} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {DeepSeekCredentials, DeepSeekProvider} from '../src/providers/deepseek.js';
import {withoutDeepSeekHistory} from '../src/services/chats/chat-deltas.js';
import {remoteRun} from '../src/services/remote/remote.js';
import {validateSchedule} from '../src/services/scheduling/schedules.js';

const api = 'https://api.deepseek.com/v1';
const flash = {
  id: 'deepseek-flash', name: 'Flash', supportsTools: true, supportsVision: true,
  controls: {
    contextTiers: [{id: 'default', totalTokens: 1_000_000}], maxOutputTokens: 384_000, serviceTiers: [],
    reasoningModes: ['off', 'on'], reasoningEfforts: ['low', 'high', 'max'], defaultReasoningMode: 'on', defaultReasoningEffort: 'high',
  },
};
const pro = {...flash, id: 'deepseek-v4-pro', name: 'Pro', supportsVision: false};
const key = 'sk-proteus-fixture-deepseek-key';
const frame = value => 'data: ' + (typeof value === 'string' ? value : JSON.stringify(value)) + '\n\n';
const chunk = (delta, finish_reason) => frame({choices: [{delta, finish_reason}]});
const usage = cost => frame({choices: [], usage: {
  prompt_tokens: 80, prompt_cache_hit_tokens: 30, prompt_cache_miss_tokens: 50, completion_tokens: 10,
  total_tokens: 90, ...(cost === undefined ? {} : {cost_usd: cost}),
}});
const end = frame('[DONE]');
const answer = (reason, cost) => chunk({reasoning_content: reason}) + chunk({content: 'Visible answer'}, 'stop') + usage(cost) + end;
const tool = chunk({reasoning_content: 'Private tool '}) + chunk({reasoning_content: 'reason', tool_calls: [{
  index: 0, id: 'call_1', type: 'function', function: {name: 'mcp', arguments: '{"action":"list"}'},
}]}, 'tool_calls') + usage(0.000025) + end;

function fixture(replies, {initial, model = flash, reasoningMode = 'on', reasoningEffort = 'high'} = {}) {
  const requests = [], events = [], updates = [];
  const run = initial || {id: 'synthetic-run', events: [], turns: [{id: 'first'}], schedule: {
    provider: 'deepseek', model: model.id, reasoningMode, reasoningEffort,
    workspace: {cwd: '/synthetic', additionalDirectories: []},
  }};
  const provider = new DeepSeekProvider({
    credentials: {key: () => key}, catalog: async () => ({available: true, models: [flash, pro]}),
    fetch: async (url, options) => {
      assert.equal(url, api + '/chat/completions');
      assert.equal(options.redirect, 'error');
      assert.equal(options.headers.Authorization, 'Bearer ' + key);
      assert.equal(options.body.includes(key), false);
      const reply = replies[requests.length];
      requests.push(JSON.parse(options.body));
      assert.ok(reply !== undefined, 'Unexpected request');
      return new Response(reply, {headers: {'content-type': 'text/event-stream'}});
    },
  }, {});
  const args = {
    run, prompt: 'Synthetic prompt', signal: new AbortController().signal,
    emit: (role, text, data) => events.push({role, text, data}),
    stream: (_id, text) => events.push({role: 'assistant-stream', text}),
    ask: async () => assert.fail('No approval expected'),
    update: options => updates.push({cost: structuredClone(run.deepSeekCost), durable: options?.durable}),
  };
  return {provider, args, run, requests, events, updates};
}

test('DeepSeek streams tool rounds and replays exact prior reasoning after restart without projecting it', async () => {
  const first = fixture([tool, answer('Private no-tool thinking', 0)]);
  await first.provider.run(first.args);
  assert.equal(first.requests[0].thinking.type, 'enabled');
  assert.equal(first.requests[0].reasoning_effort, 'high');
  assert.deepEqual(first.requests[0].stream_options, {include_usage: true});
  assert.equal(first.requests[1].messages.at(-2).reasoning_content, 'Private tool reason');
  assert.equal(first.requests[1].messages.at(-1).tool_call_id, 'call_1');
  assert.deepEqual(first.run.deepSeekCost, {requests: 2, reportedRequests: 2, estimatedRequests: 0, usd: 0.000025});
  assert.ok(first.updates.some(({cost, durable}) => durable && cost.requests === 2 && cost.reportedRequests === 1));
  assert.deepEqual(first.run.turns[0].deepSeekCost, first.run.deepSeekCost);
  assert.equal(first.run.usage.inputTokens, 160);

  const saved = JSON.parse(JSON.stringify(first.run));
  saved.turns.push({id: 'second'});
  const resumed = fixture([answer('Third private reason', undefined)], {initial: saved});
  await resumed.provider.run({...resumed.args, prompt: 'Resume after restart'});
  assert.deepEqual(resumed.requests[0].messages.filter(message => message.role === 'assistant').map(message => message.reasoning_content),
    ['Private tool reason', 'Private no-tool thinking']);
  assert.equal(resumed.run.deepSeekCost.requests, 3);
  assert.deepEqual(resumed.run.turns[1].deepSeekCost, {requests: 1, reportedRequests: 0, estimatedRequests: 0});
  const json = JSON.stringify([first.events, resumed.events, withoutDeepSeekHistory(resumed.run), remoteRun(resumed.run)]);
  assert.doesNotMatch(json, /reasoning_content|Private tool|Private no-tool|Third private/);
  assert.deepEqual(remoteRun(resumed.run).deepSeekCost, resumed.run.deepSeekCost);
});

test('selects the advertised model, gates image input and carries readable history into a different model', async () => {
  const image = {name: 'synthetic.gif', mediaType: 'image/gif', bytes: Buffer.from('GIF89a')};
  const first = fixture([answer('Prior private reasoning', 0)]);
  await first.provider.run({...first.args, attachments: [image]});
  assert.equal(first.requests[0].messages.at(-1).content[1].image_url.url, 'data:image/gif;base64,' + image.bytes.toString('base64'));
  first.run.schedule = {...first.run.schedule, model: pro.id, reasoningMode: 'off', reasoningEffort: 'max'};
  const switched = fixture([answer(undefined, 0)], {initial: first.run});
  await assert.rejects(switched.provider.run({...switched.args, attachments: [image]}), /does not advertise support/);
  assert.equal(switched.requests.length, 0);
  assert.equal(first.run.deepSeekHistoryModel, flash.id);
  await switched.provider.run({...switched.args, attachments: [{
    name: 'summary.txt', mediaType: 'text/plain', bytes: Buffer.from('Synthetic attachment text'),
  }]});
  const request = switched.requests[0];
  assert.equal(request.model, pro.id);
  assert.deepEqual(request.thinking, {type: 'disabled'});
  assert.equal(request.reasoning_effort, undefined);
  assert.match(request.messages.at(-1).content, /Synthetic attachment text/);
  assert.doesNotMatch(JSON.stringify(request), /data:image|Prior private reasoning|reasoning_content/);
  assert.ok(request.messages.some(message => message.content === 'Visible answer'));
});

test('opens no network connection without a key and keeps authenticated discovery usable without public docs', async () => {
  let currentKey = '';
  let statements = 0;
  const provider = new DeepSeekProvider({
    credentials: {key: () => currentKey},
    loadMetadata: async () => { throw Error('Docs unavailable'); },
    fetch: async (url, options) => {
      statements++;
      assert.equal(url, api + '/models');
      assert.equal(options.headers.Authorization, 'Bearer ' + key);
      return Response.json({data: [{id: 'new-chat-model'}]});
    },
  }, {});
  assert.equal((await provider.status()).credentialConfigured, false);
  assert.equal(statements, 0);
  currentKey = key;
  const status = await provider.status();
  assert.equal(status.available, true);
  assert.equal(status.credentialConfigured, true);
  assert.equal(status.models[0].id, 'new-chat-model');
  assert.equal(status.models[0].pricing, undefined);
  assert.equal(JSON.stringify(status).includes(key), false);
});

test('verifies a submitted DeepSeek key with a read-only request and cannot replace or disconnect it concurrently', async () => {
  const home = await mkdtemp(path.join(os.tmpdir(), 'proteus-deepseek-'));
  const storage = {
    isEncryptionAvailable: () => true,
    encryptString: text => Buffer.from(Buffer.from(text).reverse()),
    decryptString: bytes => Buffer.from(bytes).reverse().toString(),
  };
  let accepted = true, release;
  const wait = new Promise(resolve => { release = resolve; });
  const credentials = new DeepSeekCredentials(home, storage, async (url, options) => {
    assert.equal(url, api + '/models');
    assert.equal(options.method, undefined);
    assert.equal(options.redirect, 'error');
    assert.match(options.headers.Authorization, /^Bearer sk-proteus-fixture-/);
    await wait;
    return Response.json(accepted ? {data: [{id: flash.id}]} : {error: 'private failure text'}, {status: accepted ? 200 : 401});
  });
  try {
    const pending = credentials.configure({action: 'connect', key});
    await assert.rejects(credentials.configure({action: 'disconnect'}), /already in progress/);
    assert.equal(credentials.key(), '');
    release();
    await pending;
    assert.equal(credentials.key(), key);
    const vault = path.join(home, 'managed-mcp-credentials');
    const [file] = await readdir(vault);
    assert.equal((await readFile(path.join(vault, file), 'utf8')).includes(key), false);
    accepted = false;
    await assert.rejects(credentials.configure({action: 'connect', key: key + '-new'}), /HTTP 401/);
    assert.equal(credentials.key(), key);
    await credentials.configure({action: 'disconnect'});
    assert.equal(credentials.key(), '');
  } finally { release(); await rm(home, {recursive: true, force: true}); }
});

test('admits DeepSeek schedules and retains existing model controls', () => {
  const schedule = validateSchedule({
    schemaVersion: 1, id: 'deepseek-test', name: 'DeepSeek test', enabled: false, cron: '0 9 * * 1-5', timezone: 'UTC',
    provider: 'deepseek', model: pro.id, reasoningMode: 'on', reasoningEffort: 'max', misfire: 'skip',
    workspace: {cwd: '/synthetic', additionalDirectories: []}, prompt: 'A test',
  });
  assert.equal(schedule.provider, 'deepseek');
  assert.equal(schedule.reasoningEffort, 'max');
});
