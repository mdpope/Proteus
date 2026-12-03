const pricingPage = 'https://api-docs.deepseek.com/quick_start/pricing';
const thinkingPage = 'https://api-docs.deepseek.com/guides/thinking_mode';
const sixHours = 6 * 60 * 60 * 1000;
const documentation = new WeakMap();
const modelId = /^[a-z0-9][a-z0-9._:-]{0,159}$/i;

// The State Council's annual schedules include the full holiday breaks.
// https://english.www.gov.cn/policies/featured/202511/04/content_WS6909c915c6d00ca5f9a074f7.html
// https://english.beijing.gov.cn/latest/news/202611/t20261109_4937887.html
const holidays = {
  2026: [[101, 103], [215, 223], [404, 406], [501, 505], [619, 621], [925, 927], [1001, 1007]],
  2027: [[101, 103], [205, 213], [403, 405], [501, 505], [609, 609], [915, 915], [1001, 1007]],
};

function clockMinute(value) {
  if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value)) return NaN;
  const [hours, minutes] = value.split(':').map(Number);
  return hours * 60 + minutes;
}

function publishedSchedule(text) {
  const match = text.match(/Peak hours are ([\d:\s,\-–and]+) UTC, Monday through Friday, excluding Chinese public holidays\.\s*All other hours are off-peak/i);
  if (!match) return null;
  const windows = match[1].trim().split(/\s*(?:,\s*(?:and\s*)?|\s+and\s+)\s*/i).map(range => range.split(/\s*[-–]\s*/).map(clockMinute));
  if (!windows.length || windows.some((range, i) => range.length !== 2 || !range.every(Number.isInteger) || range[0] >= range[1] || i > 0 && range[0] < windows[i - 1][1])) return null;
  return windows;
}

export function deepSeekRatePeriod(windows, time) {
  if (!windows?.length || !Number.isFinite(time)) return {period: 'unknown', validUntil: null};
  const day = new Date(time);
  const minutes = day.getUTCHours() * 60 + day.getUTCMinutes();
  const midnight = Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate());
  const china = new Date(time + 8 * 3600_000);
  const monthDay = (china.getUTCMonth() + 1) * 100 + china.getUTCDate();
  const calendar = holidays[china.getUTCFullYear()];
  const weekday = day.getUTCDay() > 0 && day.getUTCDay() < 6;
  let period = 'off-peak';
  if (weekday && windows.some(([start, end]) => start <= minutes && minutes < end)) {
    if (!calendar) period = 'unknown';
    else if (!calendar.some(([start, end]) => start <= monthDay && monthDay <= end)) period = 'peak';
  }
  // Re-evaluate at a tariff boundary or a date change in either relevant zone.
  const boundaries = [1440, 16 * 60, ...windows.flat()].filter(at => at > minutes);
  return {period, validUntil: new Date(midnight + Math.min(...boundaries) * 60_000).toISOString()};
}

function projectedPeriods(windows, from, expires) {
  const periods = [];
  for (let cursor = from; cursor < expires;) {
    const {period, validUntil} = deepSeekRatePeriod(windows, cursor);
    const end = Math.min(validUntil ? Date.parse(validUntil) : expires, expires);
    const until = new Date(end).toISOString();
    const previous = periods.at(-1);
    if (previous?.period === period) previous.until = until;
    else periods.push({period, from: new Date(cursor).toISOString(), until});
    cursor = end;
  }
  return periods;
}

function tableRows(markdown) {
  return markdown.split('\n').filter(line => line.startsWith('|') && line.trimEnd().endsWith('|'))
    .map(line => line.trim().slice(1, -1).split('|').map(cell => cell.trim()));
}

function thinkingControls(markdown) {
  const rows = tableRows(markdown);
  const field = (label, key) => {
    const cell = rows.find(row => row[0].startsWith(label))?.[1];
    try { return JSON.parse(cell?.match(/^\x60([^\x60]+)\x60$/)?.[1])[key]; } catch { return null; }
  };
  const mode = field('Thinking Mode Toggle', 'thinking')?.type;
  const efforts = field('Thinking Effort Control', 'reasoning_effort');
  const reasoningEfforts = typeof efforts === 'string' && /^[a-z]+(?:\/[a-z]+)*$/.test(efforts) ? [...new Set(efforts.split('/'))] : [];
  const defaultEffort = markdown.match(/default effort being \x60([a-z]+)\x60/i)?.[1];
  return {
    reasoningModes: mode === 'enabled/disabled' ? ['off', 'on'] : [],
    reasoningEfforts,
    defaultReasoningEffort: reasoningEfforts.includes(defaultEffort) ? defaultEffort : null,
  };
}

function capacity(cell) {
  const match = cell?.match(/^(?:MAXIMUM:\s*)?(\d+)\s*([KM]?)$/i);
  if (!match) return null;
  const number = Number(match[1]) * ({K: 1000, M: 1_000_000}[match[2].toUpperCase()] || 1);
  return Number.isSafeInteger(number) && number > 0 ? number : null;
}

function price(cell) {
  if (!/^\$\d+(?:\.\d+)?$/.test(cell)) return null;
  const value = Number(cell.slice(1));
  return Number.isFinite(value) ? value : null;
}

const basicControls = () => ({
  reasoningModes: [], reasoningEfforts: [], serviceTiers: [],
  contextTiers: [{id: 'default', totalTokens: null, promptTokens: null}], maxOutputTokens: null,
});

export function parseDeepSeekMetadata(pricing, thinking, asOfMs = Date.now()) {
  // The published Markdown expands rowspans/colspans into repeated columns.
  const detail = (pricing.split(/^## Model Details[ \t]*\r?$/m)[1] || '').split(/^## /m)[0];
  const rows = tableRows(detail);
  const header = rows.find(row => row[0] === 'MODEL') || [];
  const models = new Map();
  const pricingSchedule = publishedSchedule(detail);
  const options = thinkingControls(thinking);
  const asOf = new Date(asOfMs).toISOString();
  for (const [column, cell] of header.entries()) {
    const id = cell.replace(/\(\d+\)$/, '').replace(/^\x60|\x60$/g, '');
    if (cell === 'MODEL' || !modelId.test(id)) continue;
    const matching = rows.filter(row => row.length === header.length);
    const get = label => matching.find(row => row[0] === label)?.[column];
    const feature = name => matching.find(row => row[0] === 'FEATURES' && row[1]?.startsWith('[' + name + ']'))?.[column] === '✓';
    const controls = basicControls();
    controls.contextTiers[0].totalTokens = capacity(get('CONTEXT LENGTH'));
    controls.maxOutputTokens = capacity(get('MAX OUTPUT'));
    if (get('THINKING MODE')?.includes('Supports both non-thinking and thinking')) {
      Object.assign(controls, options, {
        reasoningSupported: options.reasoningModes.length > 0 || options.reasoningEfforts.length > 0,
        defaultReasoningMode: options.reasoningModes.includes('on') && get('THINKING MODE').includes('thinking (default)') ? 'on' : null,
      });
    }
    const getRates = period => {
      const rate = type => price(matching.find(row => /^PRICING(?:\(\d+\))?$/.test(row[0]) && row[1] === type && row[2] === period)?.[column]);
      const rates = {inputHit: rate('1M INPUT TOKENS / (CACHE HIT)'), inputMiss: rate('1M INPUT TOKENS / (CACHE MISS)'), output: rate('1M OUTPUT TOKENS')};
      return Object.values(rates).every(value => value !== null) ? rates : null;
    };
    const peak = getRates('PEAK'), offPeak = getRates('OFF-PEAK');
    models.set(id, {
      id, name: get('MODEL VERSION') || id, controls, supportsTools: feature('Tool Calls'), supportsVision: feature('Vision'),
      ...(peak && offPeak ? {pricing: {currency: 'USD', unit: 'millionTokens', source: pricingPage + '/', asOf, peak, offPeak}} : {}),
    });
  }
  // Only match aliases when the provider explicitly identifies their replacement and price.
  for (const match of detail.matchAll(/Use \x60([a-z0-9._:-]+)\x60 as the model name\. The legacy names? (.+?) (?:is|are) still accepted,[^\n]*?billed at the [^\n.]+ price\./gi)) {
    const canonical = models.get(match[1]);
    if (!canonical) continue;
    for (const [, alias] of match[2].matchAll(/\x60([a-z0-9._:-]+)\x60/gi)) {
      if (!models.has(alias)) models.set(alias, {...canonical, id: alias, name: canonical.name + ' (' + alias + ')'});
    }
  }
  return {models, pricingSchedule};
}

async function readMarkdown(request, url) {
  const response = await request(url + '.md', {redirect: 'error', signal: AbortSignal.timeout(6000)});
  const reader = response.body?.getReader();
  const chunks = [];
  let length = 0;
  try {
    if (!response.ok || !reader) throw Error('DeepSeek documentation is unavailable.');
    for (;;) {
      const {value, done} = await reader.read();
      if (done) return Buffer.concat(chunks, length).toString('utf8');
      length += value.byteLength;
      if (length > 256_000) throw Error('DeepSeek documentation exceeds its size limit.');
      chunks.push(value);
    }
  } finally { await reader?.cancel().catch(() => {}); }
}

// One public refresh per owner process; API keys never accompany documentation requests.
export function loadDeepSeekMetadata(request = globalThis.fetch) {
  const now = Date.now();
  const previous = documentation.get(request);
  if (previous && now < previous.expires) return previous.result;
  const entry = {expires: now + sixHours};
  entry.result = Promise.all([pricingPage, thinkingPage].map(url => readMarkdown(request, url).catch(() => '')))
    .then(([pricing, thinking]) => {
      const metadata = parseDeepSeekMetadata(pricing, thinking, now);
      if (!metadata.models.size || !thinking) entry.expires = now + 300_000;
      return metadata;
    });
  documentation.set(request, entry);
  return entry.result;
}

export function deepSeekModels(rows, metadata, now = Date.now()) {
  const models = new Map();
  for (const row of Array.isArray(rows) ? rows : []) {
    if (typeof row?.id !== 'string' || !modelId.test(row.id) || models.has(row.id)) continue;
    const model = metadata?.models?.get(row.id);
    const result = model ? {...model} : {id: row.id, name: row.id, controls: basicControls(), supportsTools: false, supportsVision: false};
    if (model?.pricing) {
      const windows = metadata.pricingSchedule;
      const expires = Math.min(now, Date.parse(model.pricing.asOf)) + sixHours;
      const periods = projectedPeriods(windows, now, expires);
      result.pricing = {...model.pricing, periods, period: periods[0]?.period ?? 'unknown', validUntil: periods[0]?.until ?? null};
    }
    models.set(row.id, result);
  }
  return [...models.values()];
}

const count = value => Number.isSafeInteger(value) && value >= 0;

function estimate(usage, model, started, ended) {
  const pricing = model?.pricing;
  if (!pricing || !count(usage?.completion_tokens) || ended < started) return null;
  const interval = pricing.periods?.find(item => Date.parse(item.from) <= started && ended < Date.parse(item.until));
  if (!interval || interval.period === 'unknown') return null;
  const rates = interval.period === 'peak' ? pricing.peak : pricing.offPeak;
  let hit = usage.prompt_cache_hit_tokens ?? usage.prompt_tokens_details?.cached_tokens;
  let miss = usage.prompt_cache_miss_tokens;
  const input = usage.prompt_tokens;
  if (input !== undefined && !count(input)) return null;
  if (hit === undefined && input === 0) hit = 0;
  if (hit === undefined && count(input) && count(miss)) hit = input - miss;
  if (miss === undefined && count(input) && count(hit)) miss = input - hit;
  if (!count(hit) || !count(miss) || input !== undefined && hit + miss !== input) return null;
  const usd = (hit * rates.inputHit + miss * rates.inputMiss + usage.completion_tokens * rates.output) / 1_000_000;
  return Number.isFinite(usd) && usd >= 0 ? usd : null;
}

// Each completion in a tool loop is billable. Missing final usage stays partial.
export function beginDeepSeekCharge(run, update, model, now = Date.now) {
  const aggregates = [run, ...(run.turns?.length ? [run.turns.at(-1)] : [])].map(target =>
    target.deepSeekCost ??= {requests: 0, reportedRequests: 0, estimatedRequests: 0});
  const started = now();
  for (const totals of aggregates) totals.requests++;
  update({durable: true});
  let settled = false;
  return usage => {
    if (settled) return;
    settled = true;
    const explicit = usage?.cost_usd ?? ((usage?.currency ?? usage?.cost_currency) === 'USD' ? usage?.cost : undefined);
    const reported = typeof explicit === 'number' && Number.isFinite(explicit) && explicit >= 0;
    const usd = reported ? explicit : estimate(usage, model, started, now());
    if (usd === null) return;
    const key = reported ? 'reportedRequests' : 'estimatedRequests';
    for (const totals of aggregates) {
      totals[key] = (totals[key] || 0) + 1;
      totals.usd = (totals.usd ?? 0) + usd;
    }
    update({durable: true});
  };
}
