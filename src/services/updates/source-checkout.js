// An owner-selected Git commit and its tree suffice for a native release
// checkout. The pack omits parent commits, other branches and working files.
import fs from 'node:fs';
import path from 'node:path';
import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import { pipeline } from 'node:stream/promises';
import { mkdtemp, rm, rename, readFile, writeFile, lstat, stat } from 'node:fs/promises';
import { artifactHash, releasePin } from './release-transfer.js';

const exec = promisify(execFile);
const commitPattern = /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/;
const gitEnv = (env) => ({
  ...env,
  GIT_TERMINAL_PROMPT: '0',
  GCM_INTERACTIVE: 'Never',
  GIT_NO_REPLACE_OBJECTS: '1'
});
async function gitRun(git, cwd, args, env) {
  return (
    await exec(git, args, {
      cwd,
      env: gitEnv(env),
      encoding: 'utf8',
      windowsHide: true,
      maxBuffer: 32 * 1024 * 1024,
      timeout: 120000
    })
  ).stdout;
}
async function packStream(git, args, { cwd, env, input, output }) {
  const child = spawn(git, args, {
    cwd,
    env: gitEnv(env),
    windowsHide: true,
    stdio: ['pipe', output ? 'pipe' : 'ignore', 'ignore']
  });
  const exit = new Promise((resolve, reject) => {
    child.once('error', reject);
    child.once('close', (code) =>
      code === 0 ? resolve() : reject(Error('Git could not verify or transfer the selected objects.'))
    );
  });
  try {
    await Promise.all([
      exit,
      pipeline(input, child.stdin),
      ...(output ? [pipeline(child.stdout, output)] : [])
    ]);
  } finally {
    if (child.exitCode === null) child.kill();
  }
}
export async function packSource({ checkout, sourceCommit, output, git = 'git', env = process.env }) {
  if (!commitPattern.test(sourceCommit) || !path.isAbsolute(output) || fs.existsSync(output))
    throw Error('Select an exact clean source commit and an unused output file.');
  const head = (await gitRun(git, checkout, ['rev-parse', '--verify', 'HEAD^{commit}'], env)).trim();
  if (
    head !== sourceCommit ||
    (await gitRun(git, checkout, ['status', '--porcelain', '--untracked-files=normal'], env)).trim()
  )
    throw Error('The release checkout must be clean at the exact commit.');
  const tree = (await gitRun(git, checkout, ['rev-parse', head + '^{tree}'], env)).trim();
  const listing = await gitRun(git, checkout, ['ls-tree', '-r', '-t', '-z', head], env);
  const objects = new Set([head, tree]);
  for (const row of listing.split('\0').filter(Boolean)) {
    const match = /^(?:100644|100755|040000|120000) (?:blob|tree) ([a-f0-9]+)\t/.exec(row);
    if (!match) throw Error('This release tree contains an unsupported Git object.');
    objects.add(match[1]);
  }
  const tmp = await mkdtemp(path.join(path.dirname(output), '.release-pack-')),
    file = path.join(tmp, 'source.pack');
  try {
    await packStream(git, ['pack-objects', '--stdout'], {
      cwd: checkout,
      env,
      input: [Buffer.from([...objects].join('\n') + '\n')],
      output: fs.createWriteStream(file, { flags: 'wx', mode: 0o600 })
    });
    const result = {
      version: JSON.parse(await readFile(path.join(checkout, 'package.json'), 'utf8')).version,
      sourceCommit,
      kind: 'source-bundle',
      sha256: await artifactHash(file),
      bytes: (await stat(file)).size
    };
    await fs.promises.link(file, output);
    return result;
  } finally {
    await rm(tmp, { recursive: true, force: true });
  }
}
export async function activateSource({
  archive,
  pin: input,
  destination,
  git = 'git',
  env = process.env
}) {
  const pin = releasePin(input);
  if (
    !['source-bundle', 'builder-changes'].includes(pin.kind) ||
    !path.isAbsolute(destination) ||
    fs.existsSync(destination)
  )
    throw Error('Choose an unused isolated checkout for this release source.');
  const tmp = await mkdtemp(path.join(path.dirname(destination), '.release-checkout-')),
    repo = path.join(tmp, 'checkout'),
    copy = path.join(tmp, 'source.pack');
  try {
    const info = await lstat(archive);
    if (!info.isFile() || info.size !== pin.bytes)
      throw Error('The source package size differs from its pin.');
    await pipeline(
      fs.createReadStream(archive),
      fs.createWriteStream(copy, { flags: 'wx', mode: 0o600 })
    );
    if ((await artifactHash(copy)) !== pin.sha256)
      throw Error('The source package digest differs from its pin.');
    await gitRun(
      git,
      tmp,
      [
        'init',
        '--quiet',
        '--template=',
        '--object-format=' + (pin.sourceCommit.length === 40 ? 'sha1' : 'sha256'),
        repo
      ],
      env
    );
    await packStream(git, ['index-pack', '--stdin'], {
      cwd: repo,
      env,
      input: fs.createReadStream(copy)
    });
    if ((await gitRun(git, repo, ['cat-file', '-t', pin.sourceCommit], env)).trim() !== 'commit')
      throw Error('The source package does not contain the pinned commit.');
    await writeFile(path.join(repo, '.git', 'shallow'), pin.sourceCommit + '\n', { flag: 'wx' });
    await gitRun(git, repo, ['fsck', '--strict', '--no-reflogs', pin.sourceCommit], env);
    const version = JSON.parse(
      await gitRun(git, repo, ['show', pin.sourceCommit + ':package.json'], env)
    ).version;
    if (version !== pin.version) throw Error('The Git source version differs from the transfer pin.');
    await gitRun(git, repo, ['config', 'core.autocrlf', 'false'], env);
    await gitRun(
      git,
      repo,
      ['-c', 'advice.detachedHead=false', 'checkout', '--quiet', '--detach', pin.sourceCommit],
      env
    );
    if (
      (await gitRun(git, repo, ['rev-parse', 'HEAD'], env)).trim() !== pin.sourceCommit ||
      (await gitRun(git, repo, ['status', '--porcelain'], env)).trim()
    )
      throw Error('The isolated checkout failed source verification.');
    await rename(repo, destination);
    return {
      transferId: pin.transferId,
      sourceCommit: pin.sourceCommit,
      version,
      sha256: pin.sha256,
      sourceVerified: true
    };
  } finally {
    await rm(tmp, { recursive: true, force: true });
  }
}
