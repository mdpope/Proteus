import fs from 'node:fs/promises';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { randomUUID } from 'node:crypto';
import {
  exportTransfer,
  prepareTransfer,
  transferRoot,
  releasePin,
  artifactHash
} from '../src/services/updates/release-transfer.js';
import { packSource, activateSource } from '../src/services/updates/source-checkout.js';

const [action, ...args] = process.argv.slice(2);
const options = Object.fromEntries(
  [
    'home',
    'pin',
    'peer',
    'direction',
    'file',
    'destination',
    'checkout',
    'commit',
    'kind',
    'version'
  ].map((key) => [key, { type: 'string' }])
);
const { values: v } = parseArgs({ args, options });
let result;
if (action === 'pack') {
  const kind = v.kind || 'source-bundle';
  if (!['source-bundle', 'builder-changes'].includes(kind)) throw Error('Select a source package kind.');
  result = releasePin({
    ...(await packSource({ checkout: v.checkout, sourceCommit: v.commit, output: v.file })),
    kind,
    transferId: randomUUID()
  });
  await fs.writeFile(v.pin, JSON.stringify(result, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
} else if (action === 'pin') {
  if (!['source-archive', 'native-package', 'publisher-payload'].includes(v.kind))
    throw Error('Choose the kind of the reviewed release artifact.');
  if (!path.isAbsolute(v.file || '')) throw Error('Choose the exact release artifact by absolute path.');
  const before = await fs.lstat(v.file);
  if (!before.isFile()) throw Error('Choose a regular release file.');
  result = releasePin({
    transferId: randomUUID(),
    kind: v.kind,
    version: v.version,
    sourceCommit: v.commit,
    bytes: before.size,
    sha256: await artifactHash(v.file)
  });
  const after = await fs.lstat(v.file);
  if (
    before.dev !== after.dev ||
    before.ino !== after.ino ||
    before.size !== after.size ||
    before.mtimeMs !== after.mtimeMs
  )
    throw Error('The release artifact changed during pinning.');
  await fs.writeFile(v.pin, JSON.stringify(result, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
} else {
  const pin = releasePin(JSON.parse(await fs.readFile(v.pin, 'utf8')));
  if (action === 'activate')
    result = await activateSource({ archive: v.file, pin, destination: v.destination });
  else {
    if (!path.isAbsolute(v.home || ''))
      throw Error('Select the owning installation’s actual private data home.');
    const root = transferRoot(v.home);
    if (action === 'prepare')
      result = await prepareTransfer(root, pin, { peer: v.peer, direction: v.direction, file: v.file });
    else if (action === 'export')
      result = await exportTransfer(root, {
        transferId: pin.transferId,
        peer: v.peer,
        destination: v.destination
      });
    else throw Error('Choose pack, pin, prepare, export or activate.');
  }
}
console.log(JSON.stringify(result, null, 2));
