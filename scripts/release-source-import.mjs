import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { pipeline } from 'node:stream/promises';
import { parseArgs } from 'node:util';
import { pathToFileURL } from 'node:url';
import { t as list, x as extract } from 'tar';
import { artifactHash } from '../src/services/updates/release-transfer.js';
import { allowedSourceFile } from './package-source.mjs';

const digestTree = (rows) =>
  createHash('sha256')
    .update(JSON.stringify(rows.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))))
    .digest('hex');
const fullCommit = /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/;
function draft(repository, draftId, assetId) {
  if (repository !== 'mdpope/Proteus' || ![draftId, assetId].every((id) => /^[1-9]\d{0,19}$/.test(id)))
    throw Error('Select the authorized repository and exact private draft and asset IDs.');
  return { repository, draftId: String(draftId), assetId: String(assetId) };
}
export async function pinSourceArchive({ checkout, sourceCommit, file, repository, draftId, assetId }) {
  if (!fullCommit.test(sourceCommit)) throw Error('Select the complete source commit.');
  const git = (args) =>
    execFileSync('git', args, {
      cwd: checkout,
      encoding: 'utf8',
      maxBuffer: 32 * 1024 * 1024
    }).trimEnd();
  if (git(['rev-parse', '--verify', sourceCommit + '^{commit}']) !== sourceCommit)
    throw Error('Unknown source commit.');
  const rows = git(['ls-tree', '-rz', sourceCommit])
    .split('\0')
    .filter(Boolean)
    .flatMap((row) => {
      const i = row.indexOf('\t'),
        file = row.slice(i + 1);
      if (!allowedSourceFile(file)) return [];
      const [mode, type, id] = row.slice(0, i).split(' ');
      if (type !== 'blob' || !['100755', '100644'].includes(mode))
        throw Error('Non-regular file in source projection.');
      return [[file, mode, id]];
    });
  return {
    ...draft(repository, draftId, assetId),
    version: JSON.parse(git(['show', sourceCommit + ':package.json'])).version,
    sourceCommit,
    treeDigest: digestTree(rows),
    bytes: (await fs.promises.stat(file)).size,
    sha256: await artifactHash(file)
  };
}
function safeName(name) {
  return (
    !name.includes('\\') &&
    !name.startsWith('/') &&
    !name.includes(':') &&
    name
      .split('/')
      .every(
        (part) =>
          part &&
          part !== '.' &&
          part !== '..' &&
          !/[.\s]$/.test(part) &&
          !/^(\.git|con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(part) &&
          !/[\x00-\x1f]/.test(part)
      )
  );
}
export async function importSourceArchive({ file, destination, pin, repository, draftId, assetId }) {
  const observed = draft(repository, draftId, assetId);
  if (
    !Object.entries(observed).every(([key, val]) => pin[key] === val) ||
    !fullCommit.test(pin.sourceCommit) ||
    !/^\d+\.\d+\.\d+$/.test(pin.version) ||
    ![pin.treeDigest, pin.sha256].every((hash) => /^[a-f0-9]{64}$/.test(hash)) ||
    !Number.isSafeInteger(pin.bytes) ||
    pin.bytes < 1 ||
    pin.bytes > 4 * 1024 ** 3
  )
    throw Error('The selected private draft or asset differs from the owner pin.');
  if (!path.isAbsolute(destination) || fs.existsSync(destination))
    throw Error('Select an unused isolated build directory.');
  const stat = await fs.promises.lstat(file);
  if (!stat.isFile() || stat.size !== pin.bytes)
    throw Error('Source download size differs from the owner pin.');
  const temporary = await fs.promises.mkdtemp(path.join(path.dirname(destination), '.source-import-'));
  const archive = path.join(temporary, 'download'),
    prefix = 'Proteus-' + pin.version + '-source',
    root = path.join(temporary, prefix);
  try {
    await pipeline(
      fs.createReadStream(file),
      fs.createWriteStream(archive, { flags: 'wx', mode: 0o600 })
    );
    if ((await artifactHash(archive)) !== pin.sha256)
      throw Error('Source download digest differs from the owner pin.');
    let invalid = false,
      expanded = 0;
    const names = new Set(),
      files = [],
      modes = new Map();
    await list({
      file: archive,
      strict: true,
      onReadEntry: (entry) => {
        const name = entry.path.replace(/\/$/, ''),
          key = name.normalize('NFC').toLowerCase();
        expanded += entry.size;
        if (
          !safeName(name) ||
          (name !== prefix && !name.startsWith(prefix + '/')) ||
          names.has(key) ||
          names.size >= 50000 ||
          !['File', 'Directory'].includes(entry.type) ||
          expanded > 2 * 1024 ** 3
        ) {
          invalid = true;
          return;
        }
        names.add(key);
        if (entry.type === 'File') {
          const rel = name.slice(prefix.length + 1);
          if (
            (rel !== 'SOURCE-MANIFEST.json' && !allowedSourceFile(rel)) ||
            entry.size > 256 * 1024 ** 2 ||
            (rel === 'SOURCE-MANIFEST.json' && entry.size > 8 * 1024 ** 2)
          ) {
            invalid = true;
            return;
          }
          files.push(rel);
          modes.set(rel, entry.mode & 0o111 ? '100755' : '100644');
        }
      }
    });
    if (invalid || !files.includes('SOURCE-MANIFEST.json'))
      throw Error('Invalid source archive layout.');
    await extract({ file: archive, cwd: temporary, strict: true, preserveOwner: false, noMtime: true });
    const manifest = JSON.parse(
      await fs.promises.readFile(path.join(root, 'SOURCE-MANIFEST.json'), 'utf8')
    );
    const sourceFiles = files.filter((file) => file !== 'SOURCE-MANIFEST.json');
    if (
      manifest.version !== pin.version ||
      manifest.sourceCommit !== pin.sourceCommit ||
      Object.keys(manifest.files || {}).length !== sourceFiles.length ||
      manifest.generatedRuntimeFiles?.length
    )
      throw Error('Source manifest differs from the selected Git commit.');
    const rows = [];
    for (const name of sourceFiles) {
      const src = path.join(root, name),
        size = (await fs.promises.stat(src)).size,
        sha = createHash('sha256'),
        blob = createHash(pin.sourceCommit.length === 40 ? 'sha1' : 'sha256').update(
          'blob ' + size + '\0'
        );
      for await (const bytes of fs.createReadStream(src)) {
        sha.update(bytes);
        blob.update(bytes);
      }
      if (sha.digest('hex') !== manifest.files[name])
        throw Error('A source file differs from its manifest.');
      rows.push([name, modes.get(name), blob.digest('hex')]);
    }
    if (
      digestTree(rows) !== pin.treeDigest ||
      JSON.parse(await fs.promises.readFile(path.join(root, 'package.json'), 'utf8')).version !==
        pin.version
    )
      throw Error('Source contents differ from the pinned Git tree.');
    await fs.promises.rename(root, destination);
    return {
      transferVerified: true,
      sourceVerified: true,
      sourceCommit: pin.sourceCommit,
      sha256: pin.sha256,
      files: rows.length,
      nativeBuild: false
    };
  } finally {
    await fs.promises.rm(temporary, { recursive: true, force: true });
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const [action, ...args] = process.argv.slice(2);
  const { values: v } = parseArgs({
    args,
    options: Object.fromEntries(
      ['checkout', 'commit', 'file', 'destination', 'pin', 'repository', 'draft-id', 'asset-id'].map(
        (key) => [key, { type: 'string' }]
      )
    )
  });
  const input = { ...v, sourceCommit: v.commit, draftId: v['draft-id'], assetId: v['asset-id'] };
  if (action === 'pin')
    await fs.promises.writeFile(v.pin, JSON.stringify(await pinSourceArchive(input), null, 2) + '\n', {
      flag: 'wx',
      mode: 0o600
    });
  else if (action === 'import')
    console.log(
      JSON.stringify(
        await importSourceArchive({
          ...input,
          pin: JSON.parse(await fs.promises.readFile(v.pin, 'utf8'))
        })
      )
    );
  else throw Error('Choose pin or import.');
}
