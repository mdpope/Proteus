import {execFile} from 'node:child_process';
import {constants} from 'node:fs';
import {mkdtemp, open, rm, writeFile} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {setTimeout as wait} from 'node:timers/promises';
import {promisify} from 'node:util';

const run = promisify(execFile);
const authorizationPages = new Set([
  'https://claude.com/cai/oauth/authorize',
  'https://claude.ai/oauth/authorize',
]);
const oauthParameters = new Set([
  'code', 'client_id', 'response_type', 'redirect_uri', 'scope',
  'code_challenge', 'code_challenge_method', 'state', 'orgUUID',
]);
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

function claudeAuthorizationURL(value) {
  const untrusted = () => Error('Claude Code did not provide a supported browser sign-in page.');
  if (!authorizationPages.has(value.split('?', 1)[0]) || !/^https:\/\/[\x21-\x7e]+$/.test(value) || /[#\\]/.test(value)) throw untrusted();
  let url;
  try { url = new URL(value); } catch { throw untrusted(); }
  if (url.username || url.password || url.hash || !authorizationPages.has(url.origin + url.pathname)) throw untrusted();
  const params = url.searchParams;
  for (const name of params.keys()) {
    if (!oauthParameters.has(name) || params.getAll(name).length !== 1) throw untrusted();
  }
  const callback = params.get('redirect_uri')?.match(/^http:\/\/(?:localhost|127\.0\.0\.1):([1-9][0-9]{0,4})\/callback$/);
  const nonce = /^[A-Za-z0-9_-]{43}$/;
  if (!callback || Number(callback[1]) > 65535 ||
      params.get('code') !== 'true' || params.get('response_type') !== 'code' ||
      params.get('client_id') !== '9d1c250a-e61b-44d9-88ed-5944d1962f5e' ||
      !/^[a-z_]+(?::[a-z_]+)+( [a-z_]+(?::[a-z_]+)+)*$/.test(params.get('scope') || '') ||
      params.get('code_challenge_method') !== 'S256' || !nonce.test(params.get('code_challenge') || '') ||
      !nonce.test(params.get('state') || '') || (params.has('orgUUID') && !uuid.test(params.get('orgUUID')))) throw untrusted();
  return url.href;
}

// Claude Code prints an alternate URL that needs a pasted code. Only the
// URL passed to its BROWSER command carries the CLI's loopback callback.
export async function createClaudeLoginBrowser() {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'proteus-claude-auth-'));
  const command = path.join(directory, 'browser');
  const pipe = path.join(directory, 'request');
  let input;
  const close = async () => {
    try { await input?.close(); }
    finally { await rm(directory, {recursive: true, force: true}); }
  };
  try {
    await run('/usr/bin/mkfifo', ['-m', '600', pipe], {timeout: 5000});
    await writeFile(command, '#!/bin/sh\n[ "$#" -eq 1 ] && [ "${#1}" -le 4096 ] || exit 1\nprintf "%s\\n" "$1" > "${0%/*}/request"\n', {mode: 0o700});
    input = await open(pipe, constants.O_RDONLY | constants.O_NONBLOCK);
    return {
      command,
      close,
      async read(signal) {
        const buffer = Buffer.alloc(4097);
        let received = 0;
        try {
          while (received < buffer.length) {
            signal.throwIfAborted();
            const {bytesRead} = await input.read(buffer, received, buffer.length - received, null)
              .catch(error => {
                if (error.code !== 'EAGAIN') throw error;
                return {bytesRead: 0};
              });
            received += bytesRead;
            if (buffer[received - 1] === 10) return claudeAuthorizationURL(buffer.subarray(0, received - 1).toString('utf8'));
            await wait(50, undefined, {signal});
          }
          throw Error('Claude Code did not provide a supported browser sign-in page.');
        } finally { buffer.fill(0); }
      },
    };
  } catch {
    await close();
    throw Error('Proteus could not prepare Claude browser sign-in on this computer.');
  }
}
