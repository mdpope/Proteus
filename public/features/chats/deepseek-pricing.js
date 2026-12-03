const dollars = new Intl.NumberFormat(undefined, { style: 'currency', currency: 'USD', maximumFractionDigits: 8 });
const usd = value => value > 0 && value < 1e-8 ? '<'+dollars.format(1e-8) : dollars.format(value);
const validAmount = value => Number.isFinite(value) && value >= 0;
const activeRun = status => ['queued', 'running', 'awaiting_input'].includes(status);

export function deepSeekCostText(cost, status) {
  const reported = cost?.reportedRequests || 0;
  const estimated = cost?.estimatedRequests || 0;
  if (!reported && !estimated || !validAmount(cost?.usd)) {
    return cost?.requests ? (activeRun(status) ? 'Awaiting cost data' : 'Cost unavailable') : '—';
  }
  const provenance = estimated ? (reported ? 'includes estimates' : 'estimated') : 'provider-reported';
  const parts = [usd(cost.usd)+' USD', provenance];
  if (reported + estimated < cost.requests) parts.push('partial');
  return parts.join(' · ');
}

function ratesText(rates) {
  const { inputHit, inputMiss, output } = rates || {};
  if (![inputHit, inputMiss, output].every(validAmount)) return '';
  return `${usd(inputHit)} cached input · ${usd(inputMiss)} uncached input · ${usd(output)} output`;
}

function priceProjection(pricing, now) {
  if (Array.isArray(pricing?.periods)) {
    let next = Infinity;
    for (const interval of pricing.periods) {
      const from = Date.parse(interval?.from), until = Date.parse(interval?.until);
      if (!(from < until)) continue;
      if (now < from) next = Math.min(next, from);
      else if (now < until) return { period: interval.period, next: until };
    }
    return {period: 'unknown', next};
  }
  const until = Date.parse(pricing?.validUntil);
  return now < until ? {period: pricing.period, next: until} : {period: 'unknown', next: Infinity};
}

export function deepSeekPricingText(pricing, now = Date.now()) {
  return priceLabel(pricing, priceProjection(pricing, now).period);
}

function priceLabel(pricing, period) {
  const peak = ratesText(pricing?.peak), offPeak = ratesText(pricing?.offPeak);
  if (period === 'peak' && peak) return `Peak · ${peak} per 1M tokens (USD)`;
  if (period === 'off-peak' && offPeak) return `Off-peak · ${offPeak} per 1M tokens (USD)`;
  const reference = [peak && 'Peak: '+peak, offPeak && 'Off-peak: '+offPeak].filter(Boolean).join('. ');
  return reference ? 'Pricing period unknown. USD per 1M tokens. '+reference : 'Pricing period unknown. Token rates unavailable.';
}

// One timer follows the owner's published intervals for every mounted price label.
const priceWatches = new Set();
let wakeAt = Infinity, timer;
function schedulePrices(now) {
  let nextWake = Infinity;
  for (const watch of priceWatches) {
    const node = watch.target.deref();
    if (!node?.isConnected || node.hidden) {
      priceWatches.delete(watch);
      continue;
    }
    if (watch.next <= now) watch.next = updatePrice(node, watch.pricing, now);
    if (Number.isFinite(watch.next)) nextWake = Math.min(nextWake, watch.next);
    else priceWatches.delete(watch);
  }
  if (wakeAt === nextWake) return;
  clearTimeout(timer);
  wakeAt = nextWake;
  if (Number.isFinite(wakeAt)) timer = setTimeout(() => {
    wakeAt = Infinity;
    schedulePrices(Date.now());
  }, Math.min(2_147_483_647, Math.max(0, wakeAt - now)));
}

function updatePrice(node, pricing, now) {
  const {period, next} = priceProjection(pricing, now);
  const text = priceLabel(pricing, period);
  if (node.textContent !== text) node.textContent = text;
  return next;
}

export function bindDeepSeekPricing(node, pricing) {
  const now = Date.now();
  for (const watch of priceWatches) if (watch.target.deref() === node) priceWatches.delete(watch);
  const next = updatePrice(node, pricing, now);
  if (Number.isFinite(next)) priceWatches.add({target: new WeakRef(node), pricing, next});
  schedulePrices(now);
}
