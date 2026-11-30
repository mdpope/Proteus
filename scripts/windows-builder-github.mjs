// One-time per-checkout Git Credential Manager routing for a designated Windows builder.
// Git manages the local include transaction. Credentials remain in the OS credential store.
import fs from 'node:fs/promises';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify, parseArgs } from 'node:util';
import { fileURLToPath } from 'node:url';
import builder from '../desktop/updates/windows-builder.cjs';

const exec = promisify(execFile);
const url = builder.repository;
const config =
  '[credential "' +
  url +
  '"]\n\thelper =\n\thelper = manager\n\tusername = proteus\n\tuseHttpPath = true\n';
export async function connectRepository({ git, source }) {
  if (process.platform !== 'win32')
    throw Error('Configure the repository credential route on the designated Windows builder.');
  if (!path.isAbsolute(git || '') || !path.isAbsolute(source || ''))
    throw Error('Select the builder’s existing Git executable and repository checkout.');
  const cwd = await fs.realpath(source),
    exe = await fs.realpath(git);
  const env = { ...process.env, GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'Never' };
  const read = async (args) =>
    (
      await exec(exe, args, {
        cwd,
        env,
        encoding: 'utf8',
        timeout: 20000,
        maxBuffer: 32768,
        windowsHide: true
      })
    ).stdout.trim();
  if ((await read(['remote', 'get-url', 'origin'])) !== url)
    throw Error('Select the checkout of the authorized Proteus repository.');
  try {
    await read(['credential-manager', '--version']);
  } catch {
    throw Error('Install Git Credential Manager with the existing Git for Windows installation.');
  }
  const overrides = [
    '-c',
    'credential.' + url + '.helper=',
    '-c',
    'credential.' + url + '.helper=manager',
    '-c',
    'credential.' + url + '.username=proteus',
    '-c',
    'credential.' + url + '.useHttpPath=true'
  ];
  const probe = ['ls-remote', '--exit-code', 'origin', 'HEAD'];
  async function verify(args) {
    let head;
    try {
      head = await read(args);
    } catch (error) {
      throw Error(builder.githubConnectionIssue(error).reason);
    }
    if (!/^[a-f0-9]{40,64}\s+HEAD$/.test(head))
      throw Error('The repository returned an unexpected HEAD.');
  }
  await verify([...overrides, ...probe]);
  const directory = await fs.realpath(
    await read(['rev-parse', '--path-format=absolute', '--git-common-dir'])
  );
  const include = path.join(directory, 'proteus-release-credentials.config').replaceAll('\\', '/');
  try {
    await fs.writeFile(include, config, { flag: 'wx', mode: 0o600 });
  } catch (error) {
    if (
      error.code !== 'EEXIST' ||
      !(await fs.lstat(include)).isFile() ||
      (await fs.readFile(include, 'utf8')) !== config
    )
      throw Error('Inspect the existing release credential include before configuring the repository.');
  }
  let entries = [];
  try {
    entries = (await read(['config', '--local', '--get-all', 'include.path'])).split('\n');
  } catch (error) {
    if (error.code !== 1) throw error;
  }
  if (!entries.includes(include)) await read(['config', '--local', '--add', 'include.path', include]);
  await verify(probe);
  return {
    repository: url,
    accountSelector: 'proteus',
    credentialHelper: 'manager',
    scope: 'repository',
    connected: true
  };
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { values } = parseArgs({ options: { source: { type: 'string' }, git: { type: 'string' } } });
  try {
    console.log(JSON.stringify(await connectRepository(values)));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
