import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import os from 'node:os';
import fs from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { codexExecutable } from '../src/providers/codex.js';
import { macRuntimeRelease, downloadRuntime } from '../src/providers/mac-runtime.js';

test('Finder resolves either supported Intel CLI location and preserves an explicit command', () => {
  for (const expected of ['/Users/test/.local/bin/codex', '/usr/local/bin/codex']) {
    assert.equal(
      codexExecutable({
        platform: 'darwin',
        home: '/Users/test',
        env: {},
        executable: (p) => p === expected
      }),
      expected
    );
  }
  assert.equal(
    codexExecutable({ platform: 'darwin', env: { PROTEUS_CODEX_PATH: '/other/codex' } }),
    '/other/codex'
  );
  assert.equal(macRuntimeRelease('codex', 'x64').member, 'codex-x86_64-apple-darwin');
  assert.equal(macRuntimeRelease('copilot', 'x64'), null);
});
test('provider downloads are streamed and reject partial, oversized and same-size changed content', async (t) => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'proteus-runtime-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const bytes = Buffer.from('verified'),
    url = 'https://example.invalid/release';
  const release = { size: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex'), url };
  for (const [name, data] of Object.entries({
    valid: bytes,
    partial: bytes.subarray(1),
    excess: Buffer.concat([bytes, bytes]),
    changed: Buffer.from('modified')
  })) {
    const file = path.join(root, name),
      fetcher = async () => ({ ok: true, url, body: [data] });
    const result = downloadRuntime(release, file, { fetcher });
    if (name === 'valid') {
      await result;
      assert.deepEqual(await fs.readFile(file), data);
    } else await assert.rejects(result, /size|release pin/);
  }
});
