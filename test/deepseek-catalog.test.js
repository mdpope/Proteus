import test from 'node:test';
import assert from 'node:assert/strict';
import {beginDeepSeekCharge, deepSeekModels, deepSeekRatePeriod, loadDeepSeekMetadata, parseDeepSeekMetadata} from '../src/providers/deepseek-catalog.js';

const prices = [
  '## Model Details',
  '| MODEL | MODEL | MODEL | new-model(1) | another-model |',
  '| MODEL VERSION | MODEL VERSION | MODEL VERSION | Flash fixture | Pro fixture |',
  '| THINKING MODE | THINKING MODE | THINKING MODE | Supports both non-thinking and thinking (default) modes | Unreported |',
  '| CONTEXT LENGTH | CONTEXT LENGTH | CONTEXT LENGTH | 1M | 64K |',
  '| MAX OUTPUT | MAX OUTPUT | MAX OUTPUT | MAXIMUM: 384K | unspecified |',
  '| FEATURES | [Tool Calls](somewhere) | [Tool Calls](somewhere) | ✓ | ✓ |',
  '| FEATURES | [Vision](somewhere) | [Vision](somewhere) | ✓ | Not supported |',
  '| PRICING(2) | 1M INPUT TOKENS / (CACHE HIT) | OFF-PEAK | $0.003 | $0.022 |',
  '| PRICING(2) | 1M INPUT TOKENS / (CACHE HIT) | PEAK | $0.006 | $0.044 |',
  '| PRICING(2) | 1M INPUT TOKENS / (CACHE MISS) | OFF-PEAK | $0.15 | $0.66 |',
  '| PRICING(2) | 1M INPUT TOKENS / (CACHE MISS) | PEAK | $0.3 | $1.32 |',
  '| PRICING(2) | 1M OUTPUT TOKENS | OFF-PEAK | $0.6 | $1.98 |',
  '| PRICING(2) | 1M OUTPUT TOKENS | PEAK | $1.2 | $3.96 |',
  '(1) Use \x60new-model\x60 as the model name. The legacy names \x60former-name\x60 and \x60former-vision\x60 are still accepted, but their requests are served by the Flash fixture and billed at the Flash price.',
  '(2) Off-peak rates are half of the peak rates. Peak hours are 01:00 - 04:00 and 06:00 - 10:00 UTC, Monday through Friday, excluding Chinese public holidays. All other hours are off-peak, including weekends and Chinese public holidays in full.',
].join('\n');
const thinking = [
  '| Thinking Mode Toggle(1) | \x60{"thinking": {"type": "enabled/disabled"}}\x60 | other formats |',
  '| Thinking Effort Control(2) | \x60{"reasoning_effort": "low/high/max"}\x60 | other formats |',
  '(1) Thinking mode is enabled by default, with the default effort being \x60high\x60',
].join('\n');
const time = Date.parse('2026-11-30T02:00:00Z');
const metadata = parseDeepSeekMetadata(prices, thinking, time);
const rows = ['new-model', 'another-model', 'undocumented', 'former-name', 'undocumented', 'invalid/id'].map(id => ({id}));

test('matches only account models to documented capabilities, prices and explicit aliases', () => {
  const models = deepSeekModels(rows, metadata, time);
  assert.deepEqual(models.map(model => model.id), ['new-model', 'another-model', 'undocumented', 'former-name']);
  const [flash, pro, unknown, alias] = models;
  assert.deepEqual(flash.controls.reasoningEfforts, ['low', 'high', 'max']);
  assert.deepEqual(flash.controls.reasoningModes, ['off', 'on']);
  assert.equal(flash.controls.defaultReasoningEffort, 'high');
  assert.deepEqual(flash.controls.serviceTiers, []);
  assert.equal(flash.controls.contextTiers[0].totalTokens, 1_000_000);
  assert.equal(flash.controls.maxOutputTokens, 384_000);
  assert.ok(flash.supportsVision);
  assert.equal(pro.supportsVision, false);
  assert.deepEqual(pro.controls.reasoningEfforts, []);
  assert.equal(pro.pricing.offPeak.inputHit, 0.022);
  assert.deepEqual(flash.pricing.periods.map(entry => entry.period), ['peak', 'off-peak', 'peak']);
  assert.equal(flash.pricing.periods.at(-1).until, '2026-11-30T08:00:00.000Z');
  assert.deepEqual(alias.pricing, flash.pricing);
  assert.equal(unknown.supportsTools, false);
  assert.equal(unknown.pricing, undefined);
  assert.equal(parseDeepSeekMetadata(prices.replace('$0.003', 'unavailable'), thinking).models.get('new-model').pricing, undefined);
  assert.deepEqual(parseDeepSeekMetadata(prices, '').models.get('new-model').controls.reasoningEfforts, []);
});

test('uses UTC peak boundaries, weekends and official Chinese holiday breaks; unconfirmed years remain unknown in peak hours', () => {
  const at = stamp => deepSeekRatePeriod(metadata.pricingSchedule, Date.parse(stamp + 'Z'));
  assert.deepEqual(at('2026-11-30T01:00:00'), {period: 'peak', validUntil: '2026-11-30T04:00:00.000Z'});
  assert.equal(at('2026-11-30T04:00:00').period, 'off-peak');
  assert.equal(at('2026-11-30T06:00:00').period, 'peak');
  assert.equal(at('2026-11-30T10:00:00').period, 'off-peak');
  assert.equal(at('2026-11-29T07:00:00').period, 'off-peak');
  assert.equal(at('2026-02-19T02:00:00').period, 'off-peak');
  assert.equal(at('2027-02-12T02:00:00').period, 'off-peak');
  assert.equal(at('2028-01-03T02:00:00').period, 'unknown');
  assert.equal(at('2028-01-03T20:00:00').period, 'off-peak');
  assert.equal(parseDeepSeekMetadata(prices.replace('Monday through Friday', 'on a new timetable'), thinking).pricingSchedule, null);
  assert.equal(parseDeepSeekMetadata(prices.replace('04:00', '24:70'), thinking).pricingSchedule, null);
});

test('accounts once per request across turns, handles cache hits/misses and zero, and preserves missing and boundary-crossing usage as partial', () => {
  const [model] = deepSeekModels(rows, metadata, time);
  const run = {turns: [{}]};
  let clock = time;
  const begin = () => beginDeepSeekCharge(run, () => {}, model, () => clock);
  const settle = begin();
  settle({prompt_tokens: 3000, prompt_cache_hit_tokens: 2000, completion_tokens: 1000});
  settle({cost_usd: 100});
  const expected = (2000 * 0.006 + 1000 * 0.3 + 1000 * 1.2) / 1_000_000;
  assert.equal(run.turns[0].deepSeekCost.usd, expected);
  run.turns.push({});
  begin()({cost_currency: 'USD', cost: 0});
  begin()({cost: 2, currency: 'CNY'});
  begin()(null);
  begin()({prompt_tokens: 50, prompt_cache_hit_tokens: 20, prompt_cache_miss_tokens: 40, completion_tokens: 0});
  begin()({prompt_tokens: 0, completion_tokens: 0});
  const crossing = begin();
  clock = Date.parse('2026-11-30T04:00:00Z');
  crossing({prompt_tokens: 0, completion_tokens: 500});
  assert.deepEqual(run.deepSeekCost, {requests: 7, reportedRequests: 1, estimatedRequests: 2, usd: expected});
  assert.deepEqual(run.turns[1].deepSeekCost, {requests: 6, reportedRequests: 1, estimatedRequests: 1, usd: 0});
});

test('shares bounded public Markdown fetches across catalog calls without using private request headers', async () => {
  const calls = [];
  const request = async (url, options) => {
    calls.push(url);
    assert.equal(options.headers, undefined);
    assert.equal(options.redirect, 'error');
    return new Response(url.endsWith('pricing.md') ? prices : thinking);
  };
  const [first, second] = await Promise.all([loadDeepSeekMetadata(request), loadDeepSeekMetadata(request)]);
  assert.equal(first, second);
  assert.equal(calls.length, 2);
  assert.equal(first.models.get('another-model').pricing.peak.output, 3.96);
  const fallback = await loadDeepSeekMetadata(async () => new Response('x'.repeat(256_001)));
  assert.equal(fallback.models.size, 0);
});
