import assert from 'node:assert/strict';
import test from 'node:test';
import { deepSeekCostText, deepSeekPricingText } from '../public/features/chats/deepseek-pricing.js';
import { renderRunDetails } from '../public/features/chats/chat-details.js';

const expiry = Date.parse('2026-11-30T23:30:00Z');
const rates = {
  peak: { inputHit: .05, inputMiss: .6, output: 1.8 },
  offPeak: { inputHit: .02, inputMiss: .2, output: .4 },
  validUntil: new Date(expiry).toISOString(),
};

test('DeepSeek pricing distinguishes active projections from reference rates after expiry', () => {
  assert.match(deepSeekPricingText({...rates, period:'off-peak'}, expiry-1), /^Off-peak · .+ per 1M tokens \(USD\)$/);
  assert.match(deepSeekPricingText({...rates, period:'peak'}, expiry-1), /^Peak · .+ cached input .+ uncached input .+ output/);
  const unknown = deepSeekPricingText({...rates, period:'off-peak'}, expiry);
  assert.match(unknown, /^Pricing period unknown\./);
  assert.match(unknown, /Peak: .+ Off-peak: /);
  assert.equal(deepSeekPricingText(undefined), 'Pricing period unknown. Token rates unavailable.');
});

test('DeepSeek reports actual, estimated, mixed and unpriced requests accurately', () => {
  assert.match(deepSeekCostText({usd:0, reportedRequests:1, estimatedRequests:0, requests:1}), /USD · provider-reported$/);
  assert.match(deepSeekCostText({usd:.02, estimatedRequests:1, requests:1}), /USD · estimated$/);
  assert.match(deepSeekCostText({usd:.03, reportedRequests:1, estimatedRequests:1, requests:3}), /USD · includes estimates · partial$/);
  assert.equal(deepSeekCostText({requests:1}, 'running'), 'Awaiting cost data');
  assert.equal(deepSeekCostText({requests:1}, 'completed'), 'Cost unavailable');
  assert.equal(deepSeekCostText(null, 'completed'), '—');
});

test('DeepSeek follows the owner’s next known interval without refreshing the catalog', () => {
  const pricing = {...rates, period:'off-peak', periods:[
    {from:new Date(expiry-60000).toISOString(), until:new Date(expiry).toISOString(), period:'off-peak'},
    {from:new Date(expiry).toISOString(), until:new Date(expiry+60000).toISOString(), period:'peak'},
  ]};
  assert.match(deepSeekPricingText(pricing, expiry-1), /^Off-peak ·/);
  assert.match(deepSeekPricingText(pricing, expiry), /^Peak ·/);
  assert.match(deepSeekPricingText(pricing, expiry+60000), /^Pricing period unknown\./);
});

test('shared run details include DeepSeek chat total and separately attributed turn cost', () => {
  const deepSeekCost = {usd:.03, reportedRequests:1, estimatedRequests:1, requests:2};
  const run = {
    schedule:{provider:'deepseek'}, status:'completed', deepSeekCost,
    turns:[{id:'turn-1'}, {id:'turn-2', deepSeekCost:{usd:.02, estimatedRequests:1, requests:1}}],
  };
  const details=renderRunDetails(run,{remote:true});
  assert.match(details, /DeepSeek cost · this run.*USD · includes estimates/);
  assert.match(details, /Costs by turn.*Turn 2 · .+ USD · estimated/);
  assert.doesNotMatch(details, /OpenRouter cost/);
});
