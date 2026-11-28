import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { MainThreadProfiler } from '../src/services/telemetry/main-thread-profiler.js';
import { privateTemporaryDirectory } from '../src/shared/private-paths.cjs';
import { assertPrivate } from './helpers/permissions.js';

function home(t) { const value = fs.realpathSync(privateTemporaryDirectory(path.join(os.tmpdir(), 'proteus-profiler-'))); t.after(() => fs.rmSync(value, { recursive: true, force: true })); return value; }

test('a stall cluster captures one private CPU and heap profile, then respects the cooldown', async t => {
  const dir = home(t); let now = 1_000_000;
  const profiler = new MainThreadProfiler({ home: dir, durationMs: 20, now: () => now });
  for (let index = 0; index < 3; index++) profiler.observeLag({});
  assert.equal(profiler.capturing, false, 'fewer stalls than the cluster threshold do not capture');
  profiler.observeLag({});
  assert.equal(profiler.capturing, true);
  for (let i = 0; i < 2e5; i++) JSON.stringify({ i });
  while (profiler.capturing) await new Promise(resolve => setTimeout(resolve, 10));
  assert.equal(profiler.error, null);
  const [capture] = profiler.snapshot().captures;
  for (const file of capture.files) {
    const profile = path.join(dir, 'diagnostics', file);
    assertPrivate(profile);
    assert.ok(JSON.parse(fs.readFileSync(profile, 'utf8')));
  }
  now += 1000; for (let index = 0; index < 4; index++) profiler.observeLag({});
  assert.equal(profiler.capturing, false, 'cooldown prevents back-to-back captures');
});

test('captures are bounded and failures are recorded instead of thrown', async t => {
  const dir = home(t); let now = 0;
  const profiler = new MainThreadProfiler({ home: dir, durationMs: 1, cooldownMs: 0, keep: 2, now: () => now });
  for (let index = 0; index < 3; index++) { now += 10; await profiler.capture('test'); }
  assert.equal(profiler.snapshot().captures.length, 2);
  assert.equal(fs.readdirSync(path.join(dir, 'diagnostics')).filter(name => name.startsWith('profile-')).length, 4);
  const broken = new MainThreadProfiler({ home: dir, session: () => { throw Object.assign(new Error('no inspector'), { code: 'ERR_INSPECTOR_NOT_AVAILABLE' }); } });
  assert.equal(await broken.capture('test'), null);
  assert.match(broken.snapshot().error, /ERR_INSPECTOR_NOT_AVAILABLE/);
});

test('garbage-collection pauses are summarized by kind', () => {
  let now = 0; const profiler = new MainThreadProfiler({ home: '/unused', now: () => now });
  profiler.recordGc({ duration: 120, detail: { kind: 2 } }); profiler.recordGc({ duration: 3, detail: { kind: 1 } });
  now = 10_001; profiler.recordGc({ duration: 1, detail: { kind: 1 } });
  const { gc } = profiler.snapshot();
  assert.deepEqual(gc.windows[0].byKind, { major: 120, minor: 3 });
  assert.equal(gc.windows[0].pauses, 2); assert.equal(gc.recent[0].kind, 'major');
});
