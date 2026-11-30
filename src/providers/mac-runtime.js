import fs from 'node:fs';
import { chmod, link, lstat, mkdir, mkdtemp, rm } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { createHash } from 'node:crypto';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';

const run = promisify(execFile);
// These pins come from the versioned publishers' release metadata. A newer
// release or redirect cannot select different bytes at install time.
const releases = {
  codex: {
    version: '0.172.0',
    team: '2DC432GLL2',
    arm64: [120160776, 'bd121f8abd6b28b3fc476da04a348e25a83e89eda19d39107f68f8e966053092'],
    x64: [130339745, '10a0972a1535206305e7b0ce2b096ddb4253542b4ac1599265b2d0c0898d278a']
  },
  claude: {
    version: '2.1.326',
    team: 'Q6L2SF6YDW',
    arm64: [353037664, 'e214ad76dcc0e846b03be28ed1c2734aacd4e27acb527cb7f8a9e2bed644e837'],
    x64: [367809664, 'bd8e26290f93353590b831600a7ced02d625018fbaa2a82d8817368d3e2d2f82']
  }
};
export function macRuntimeRelease(provider, arch = process.arch) {
  if (!Object.hasOwn(releases, provider) || !['arm64', 'x64'].includes(arch)) return null;
  const { version, team } = releases[provider],
    [size, sha256] = releases[provider][arch];
  const member =
    provider === 'codex' ? 'codex-' + (arch === 'x64' ? 'x86_64' : 'aarch64') + '-apple-darwin' : null;
  const url = member
    ? 'https://github.com/openai/codex/releases/download/rust-v' + version + '/' + member + '.tar.gz'
    : 'https://downloads.claude.ai/claude-code-releases/' + version + '/darwin-' + arch + '/claude';
  return { provider, arch, version, team, size, sha256, member, url };
}
export function macRuntimePath(provider, home = os.homedir(), arch = process.arch) {
  const release = macRuntimeRelease(provider, arch);
  return (
    release &&
    path.posix.join(
      home,
      '.local',
      'share',
      'proteus',
      'provider-runtimes',
      provider,
      release.version,
      arch,
      provider
    )
  );
}
export function runnableFile(file) {
  if (!file) return false;
  try {
    fs.accessSync(file, fs.constants.X_OK);
    return fs.statSync(file).isFile();
  } catch {
    return false;
  }
}
export async function downloadRuntime(
  release,
  file,
  { fetcher = fetch, onProgress = () => {}, signal: cancel } = {}
) {
  const deadline = AbortSignal.timeout(10 * 60 * 1000),
    signal = cancel ? AbortSignal.any([cancel, deadline]) : deadline;
  const response = await fetcher(release.url, { signal, credentials: 'omit' });
  if (!response.ok || !response.body || new URL(response.url).protocol !== 'https:')
    throw Error('The provider download is unavailable. Retry the download.');
  const hash = createHash('sha256');
  let received = 0;
  const meter = new Transform({
    transform(bytes, encoding, done) {
      received += bytes.length;
      if (received > release.size)
        return done(Error('The provider download exceeded its expected size.'));
      hash.update(bytes);
      onProgress(received, release.size);
      done(null, bytes);
    }
  });
  await pipeline(response.body, meter, fs.createWriteStream(file, { flags: 'wx', mode: 0o600 }), {
    signal
  });
  if (received !== release.size || hash.digest('hex') !== release.sha256)
    throw Error('The provider download did not match the signed app’s release pin. Retry the download.');
}
async function verifyNative(file, release, probe) {
  if (!(await lstat(file)).isFile()) throw Error('Expected a regular provider executable.');
  await run(
    '/usr/bin/codesign',
    [
      '--verify',
      '--strict',
      '-R=anchor apple generic and certificate leaf[subject.OU] = "' + release.team + '"',
      file
    ],
    { timeout: 60000 }
  );
  // Mach-O headers can be read by the system file utility on a clean Mac.
  const { stdout } = await run('/usr/bin/file', ['-b', file]);
  if (!stdout.includes('Mach-O') || !stdout.includes(release.arch === 'x64' ? 'x86_64' : 'arm64'))
    throw Error('The downloaded provider does not support this Mac architecture.');
  await probe(file);
}
export async function installMacRuntime(
  provider,
  { onProgress, probe, signal, home = os.homedir(), arch = process.arch } = {}
) {
  const release = macRuntimeRelease(provider, arch);
  if (process.platform !== 'darwin' || !release || !probe)
    throw Error('Guided installation is unavailable on this computer.');
  const target = macRuntimePath(provider, home, arch),
    parent = path.dirname(target);
  await mkdir(parent, { recursive: true, mode: 0o700 });
  const temporary = await mkdtemp(path.join(parent, '.install-'));
  try {
    if (fs.existsSync(target)) {
      await verifyNative(target, release, probe);
      return;
    }
    const download = path.join(temporary, 'download');
    await downloadRuntime(release, download, { onProgress, signal });
    signal?.throwIfAborted();
    let binary = download;
    if (release.member) {
      const { x: extract } = await import('tar');
      await extract({
        file: download,
        cwd: temporary,
        strict: true,
        filter: (name, entry) => name === release.member && entry.type === 'File'
      });
      binary = path.join(temporary, release.member);
    }
    await chmod(binary, 0o755);
    await verifyNative(binary, release, probe);
    signal?.throwIfAborted();
    // Publish an already verified inode, preserving a concurrent installation.
    try {
      await link(binary, target);
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
      await verifyNative(target, release, probe);
    }
  } finally {
    await rm(temporary, { recursive: true, force: true });
  }
}
export async function probeClaudeRuntime(command) {
  const { stdout } = await run(command, ['--version'], { timeout: 120000, maxBuffer: 8192 });
  if (!/Claude Code/i.test(stdout)) throw Error('The Claude executable could not report its version.');
}
