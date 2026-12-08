import fs from 'node:fs';
import {
  open,
  readFile,
  rename,
  stat,
  lstat,
  rm,
  mkdtemp,
  writeFile,
  link,
  statfs
} from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { pipeline } from 'node:stream/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { ensurePrivateHome } from '../../shared/private-paths.cjs';
import { remoteTransportLimits, releaseStream } from '../../../relay/transport.mjs';
import { connectReleaseChannel, newReleaseChannel, streamRelease } from './release-bulk.js';

const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const chunkSize = releaseStream.chunkBytes;
// Leave a quarter of each connection's byte budget for interactive traffic.
const releaseWireBytesPerMs =
  (0.75 * remoteTransportLimits.clientWindowBytes) / remoteTransportLimits.windowMs;
const base64Bytes = length => 4 * Math.ceil(length / 3);
const kinds = [
  'source-bundle',
  'source-archive',
  'builder-changes',
  'native-package',
  'publisher-payload'
];
export function releasePin(value) {
  if (
    !uuid.test(value?.transferId) ||
    !kinds.includes(value.kind) ||
    !/^\d+\.\d+\.\d+$/.test(value.version) ||
    !/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(value.sourceCommit) ||
    !/^[a-f0-9]{64}$/.test(value.sha256) ||
    !Number.isSafeInteger(value.bytes) ||
    value.bytes < 1 ||
    value.bytes > releaseStream.maxBytes
  )
    throw Error('Invalid release transfer pin.');
  return Object.fromEntries(
    ['transferId', 'version', 'sourceCommit', 'kind', 'bytes', 'sha256'].map((key) => [key, value[key]])
  );
}
export function transferRoot(home) {
  const owner = fs.realpathSync(home),
    id = createHash('sha256').update(owner).digest('hex').slice(0, 24);
  return path.join(path.dirname(owner), 'Proteus Release Transfers', id);
}
export async function artifactHash(file) {
  const hash = createHash('sha256');
  for await (const chunk of fs.createReadStream(file)) hash.update(chunk);
  return hash.digest('hex');
}
function directory(root, id) {
  if (!uuid.test(id)) throw Error('Choose an exact release transfer ID.');
  return path.join(root, id);
}
async function localTicket(root, id, peer) {
  const dir = directory(root, id);
  const ticket = JSON.parse(
    await readFile(path.join(dir, 'ticket.json'), 'utf8').catch(() => {
      throw Error('Prepare this exact transfer on the owning computer first.');
    })
  );
  const pin = releasePin(ticket);
  if (
    pin.transferId !== id ||
    ticket.peer !== peer ||
    !uuid.test(peer) ||
    !['send', 'receive'].includes(ticket.direction)
  )
    throw Error('This ticket belongs to a different release connection.');
  return { dir, pin, direction: ticket.direction };
}
async function state({ dir, pin, direction }) {
  // A receiver promotes partial to artifact atomically. Look in that order so
  // a status poll overlapping the rename can always find one of the two.
  if (direction === 'receive') {
    try {
      const offset = (await stat(path.join(dir, 'partial'))).size;
      if (offset > pin.bytes) throw Error('The partial artifact exceeds its release pin.');
      return { pin, direction, verified: false, offset };
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
  }
  const offset = (await stat(path.join(dir, 'artifact'))).size;
  if (offset !== pin.bytes) throw Error('The staged artifact needs owner inspection.');
  return { pin, direction, verified: true, offset };
}

// Only a local release operator provisions a ticket. The authenticated peer
// protocol below accepts an ID and offset, never a path or a new offer.
export async function prepareTransfer(root, pinValue, { peer, direction, file }) {
  const pin = releasePin(pinValue);
  if (
    !uuid.test(peer) ||
    !['send', 'receive'].includes(direction) ||
    Boolean(file) !== (direction === 'send')
  )
    throw Error('Bind one peer and transfer direction.');
  ensurePrivateHome(path.dirname(root));
  ensurePrivateHome(root);
  const final = directory(root, pin.transferId);
  if (fs.existsSync(final)) {
    const prior = await localTicket(root, pin.transferId, peer);
    if (prior.direction !== direction || JSON.stringify(prior.pin) !== JSON.stringify(pin))
      throw Error('This transfer ID already has a different binding.');
    return state(prior);
  }
  const space = await statfs(root, { bigint: true });
  if (space.bavail * space.bsize < BigInt(pin.bytes) + 64n * 1024n * 1024n)
    throw Error('Insufficient private staging space.');
  const tmp = await mkdtemp(path.join(root, '.prepare-'));
  try {
    if (direction === 'send') {
      if (
        !path.isAbsolute(file) ||
        !(await lstat(file)).isFile() ||
        (await stat(file)).size !== pin.bytes
      )
        throw Error('Choose the pinned regular release artifact.');
      const copy = path.join(tmp, 'artifact');
      await pipeline(
        fs.createReadStream(file),
        fs.createWriteStream(copy, { flags: 'wx', mode: 0o600 })
      );
      if ((await stat(copy)).size !== pin.bytes || (await artifactHash(copy)) !== pin.sha256)
        throw Error('The staged release differs from the supplied pin.');
    } else await writeFile(path.join(tmp, 'partial'), Buffer.alloc(0), { flag: 'wx', mode: 0o600 });
    await writeFile(path.join(tmp, 'ticket.json'), JSON.stringify({ ...pin, peer, direction }), {
      flag: 'wx',
      mode: 0o600
    });
    await rename(tmp, final);
  } finally {
    await rm(tmp, { recursive: true, force: true });
  }
  return state({ dir: final, pin, direction });
}

// Receive tickets are prepared by the local owner, in its existing private
// transfer store. A pairing name is only a convenience when it is unique.
export async function prepareOwnerReceive(store, devices, { peerId, peerName, pin }) {
  if (!!peerId === !!peerName) throw Error('Choose one paired computer by ID or exact name.');
  const matches = devices.filter(device => !device.scope && (peerId ? device.id === peerId : device.name === peerName));
  if (matches.length !== 1) throw Error('Choose one uniquely matched paired computer.');
  const device = matches[0];
  if (device.releaseAccess !== true) throw Error('Enable release package transfers for this pairing in Connections.');
  const result = await prepareTransfer(store.root, pin, { peer: device.id, direction: 'receive' });
  return { ...result, peer: { id: device.id, name: device.name } };
}
export class ReleaseTransfers {
  constructor(root, { wait = delay } = {}) {
    this.root = root;
    this.wait = wait;
    this.writing = new Set();
    this.active = new Map();
    this.chunkReady = new Map();
    this.bulkSessions = new Map();
  }

  waitForChunk(peer, bytes) {
    // Both the binary data and the encrypted envelope use base64. Include their
    // headers when spacing chunks, regardless of which side is sending.
    const wireBytes = base64Bytes(base64Bytes(bytes) + 512) + 128;
    const spacingMs = Math.ceil(wireBytes / releaseWireBytesPerMs);
    const ready = this.chunkReady.get(peer) ?? Promise.resolve();
    const next = ready.then(() => this.wait(spacingMs));
    this.chunkReady.set(peer, next);
    next.then(() => {
      if (this.chunkReady.get(peer) === next) this.chunkReady.delete(peer);
    });
    return ready;
  }
  async command(peer, { action, transferId, offset, data }, grant = () => {}, binary = false) {
    grant();
    const ticket = await localTicket(this.root, transferId, peer),
      { dir, pin, direction } = ticket;
    grant();
    if (action === 'status') return state(ticket);
    if (action === 'read') {
      if (direction !== 'send' || !Number.isSafeInteger(offset) || offset < 0 || offset >= pin.bytes)
        throw Error('Invalid release read.');
      const fd = await open(path.join(dir, 'artifact'), 'r');
      try {
        const bytes = Buffer.alloc(Math.min(chunkSize, pin.bytes - offset));
        const result = await fd.read(bytes, 0, bytes.length, offset);
        if (result.bytesRead !== bytes.length) throw Error('The release artifact changed.');
        grant();
        return { offset, data: binary ? bytes : bytes.toString('base64') };
      } finally {
        await fd.close();
      }
    }
    if (direction !== 'receive' || !['write', 'finish'].includes(action) || this.writing.has(transferId))
      throw Error('This release ticket is unavailable for writing.');
    this.writing.add(transferId);
    try {
      const current = await state(ticket),
        partial = path.join(dir, 'partial');
      grant();
      if (action === 'finish') {
        if (current.verified) return current;
        if (current.offset !== pin.bytes || (await artifactHash(partial)) !== pin.sha256)
          throw Error('Incomplete or incorrect release artifact. Keep the original pin for recovery.');
        grant();
        const fd = await open(partial, 'r+');
        try {
          await fd.sync();
        } finally {
          await fd.close();
        }
        grant();
        await rename(partial, path.join(dir, 'artifact'));
        return state(ticket);
      }
      if (
        !Number.isSafeInteger(offset) ||
        offset < 0 ||
        offset >= pin.bytes ||
        (binary ? !Buffer.isBuffer(data) : typeof data !== 'string') ||
        !data.length || data.length > (binary ? chunkSize : (chunkSize * 4) / 3)
      )
        throw Error('Invalid release chunk.');
      const bytes = binary ? data : Buffer.from(data, 'base64');
      if (
        (!binary && bytes.toString('base64') !== data) ||
        bytes.length !== Math.min(chunkSize, pin.bytes - offset) ||
        offset > current.offset
      )
        throw Error('Inconsistent release chunk.');
      const fd = await open(
        path.join(dir, current.verified ? 'artifact' : 'partial'),
        current.verified ? 'r' : 'r+'
      );
      try {
        grant();
        // Reconcile an interrupted write by comparing its stored prefix.
        const existing = Math.min(bytes.length, current.offset - offset);
        if (existing) {
          const prefix = Buffer.alloc(existing);
          if (
            (await fd.read(prefix, 0, existing, offset)).bytesRead !== existing ||
            !prefix.equals(bytes.subarray(0, existing))
          )
            throw Error('A retry changed an already received chunk.');
        }
        let count = existing;
        while (count < bytes.length) {
          grant();
          const wrote = await fd.write(bytes, count, bytes.length - count, offset + count);
          if (!wrote.bytesWritten) throw Error('Release write made no progress.');
          count += wrote.bytesWritten;
        }
      } finally {
        await fd.close();
      }
      return { offset: Math.max(current.offset, offset + bytes.length) };
    } finally {
      this.writing.delete(transferId);
    }
  }
  cancelBulk(peer) {
    for (const session of this.bulkSessions.values()) {
      if (session.peer === peer) {
        session.cancelled = true;
        session.channel?.ws.terminate();
      }
    }
  }

  async openBulk(peer, { transferId, offset }, transport, grant) {
    const status = await this.command(peer, { transferId, action: 'status' }, grant);
    const remaining = status.pin.bytes - offset;
    if (!Number.isSafeInteger(offset) || offset < 0 || remaining <= 0
        || (status.direction === 'receive' && offset !== status.offset)
        || this.bulkSessions.has(transferId))
      throw Error('This release channel is busy or the receiver offset changed.');
    const descriptor = newReleaseChannel();
    const session = { peer };
    this.bulkSessions.set(transferId, session);
    const stillGranted = () => {
      if (session.cancelled) throw Error('Release transfer approval changed.');
      grant();
    };
    try {
      stillGranted();
      session.channel = await connectReleaseChannel(transport.relay, transport.hostId, descriptor, {
        ...transport, direction: status.direction, bytes: remaining
      });
      stillGranted();
      const command = args => this.command(peer, { ...args, transferId }, stillGranted, true);
      void streamRelease({ channel: session.channel, descriptor, state: status, offset, command, grant: stillGranted })
        .catch(() => session.channel.ws.terminate())
        .finally(() => this.bulkSessions.delete(transferId));
      return descriptor;
    } catch (error) {
      session.channel?.ws.terminate();
      this.bulkSessions.delete(transferId);
      throw error;
    }
  }

  async exchange(peer, transferId, remote, bulk) {
    const args = { transferId },
      local = await this.command(peer, { ...args, action: 'status' }),
      other = await remote({ ...args, action: 'status' });
    if (
      JSON.stringify(local.pin) !== JSON.stringify(releasePin(other.pin)) ||
      local.direction === other.direction ||
      !['send', 'receive'].includes(other.direction)
    )
      throw Error('Both computers must prepare matching release pins in opposite directions.');
    const push = local.direction === 'send';
    const sender = push ? (value) => this.command(peer, value) : remote;
    const receiver = push ? remote : (value) => this.command(peer, value);
    let { offset, verified } = push ? other : local;
    if (
      !Number.isSafeInteger(offset) ||
      offset < 0 ||
      offset > local.pin.bytes ||
      (verified && offset !== local.pin.bytes)
    )
      throw Error('Invalid peer release offset.');
    if (offset < local.pin.bytes && other.transport === releaseStream.capability && bulk) {
      const connection = bulk();
      connection.grant();
      const descriptor = await remote({ ...args, action: 'open-bulk', offset });
      connection.grant();
      const channel = await connectReleaseChannel(connection.relay, peer, descriptor);
      const command = value => this.command(peer, { ...args, ...value }, connection.grant, true);
      await streamRelease({ channel, descriptor, state: local, offset, command, grant: connection.grant });
      offset = local.pin.bytes;
    }
    while (offset < local.pin.bytes) {
      await this.waitForChunk(peer, Math.min(chunkSize, local.pin.bytes - offset));
      const chunk = await sender({ ...args, action: 'read', offset });
      if (
        chunk.offset !== offset ||
        typeof chunk.data !== 'string' ||
        chunk.data.length !== 4 * Math.ceil(Math.min(chunkSize, local.pin.bytes - offset) / 3)
      )
        throw Error('Unexpected release chunk response.');
      const ack = await receiver({ ...args, action: 'write', offset, data: chunk.data }),
        next = offset + Math.min(chunkSize, local.pin.bytes - offset);
      if (ack.offset !== next)
        throw Error('The release offset changed. Resume from the receiver’s status.');
      offset = next;
    }
    const result = await receiver({ ...args, action: 'finish' });
    if (
      !result.verified ||
      result.offset !== local.pin.bytes ||
      JSON.stringify(releasePin(result.pin)) !== JSON.stringify(local.pin)
    )
      throw Error('The receiver has not verified the pinned artifact.');
    return { transferId, bytes: result.offset, sha256: local.pin.sha256, verified: true };
  }
  async coordinate(peers, { hostId, transferId, action }) {
    if (action === 'transfer-status') {
      // Completion can arrive during either read. A terminal phase must only
      // accompany endpoint observations collected after completion.
      const { phase = 'idle', error } = this.active.get(transferId) || {};
      const local = await this.command(hostId, { transferId, action: 'status' });
      const remote = await peers.request(hostId, 'release.artifact', { transferId, action: 'status' });
      return { local, remote, phase, error };
    }
    await this.command(hostId, { transferId, action: 'status' });
    const active = this.active.get(transferId);
    if (active?.phase === 'running') return { transferId, phase: active.phase };
    const task = { phase: 'running' };
    this.active.set(transferId, task);
    for (const [id, previous] of this.active) {
      if (this.active.size <= 32) break;
      if (previous.phase !== 'running') this.active.delete(id);
    }
    this.exchange(hostId, transferId, (args) =>
      peers.request(hostId, 'release.artifact', args, { timeoutMs: 120000 }),
      peers.releaseConnection ? () => peers.releaseConnection(hostId) : undefined
    ).then(
      () => {
        task.phase = 'verified';
      },
      (error) => {
        task.phase = 'interrupted';
        task.error = error.message;
      }
    );
    return { transferId, phase: task.phase };
  }
}
export async function receivedSource(root, { transferId, peer, version, sourceCommit }) {
  const ticket = await localTicket(root, transferId, peer);
  if (
    ticket.direction !== 'receive' ||
    ticket.pin.kind !== 'source-bundle' ||
    ticket.pin.version !== version ||
    ticket.pin.sourceCommit !== sourceCommit ||
    !(await state(ticket)).verified
  )
    throw Error('The builder requires a verified incoming source package for this version and commit.');
  return { archive: path.join(ticket.dir, 'artifact'), pin: ticket.pin };
}
export async function exportTransfer(root, { transferId, peer, destination }) {
  const ticket = await localTicket(root, transferId, peer),
    { dir, pin } = ticket;
  if (ticket.direction !== 'receive' || !path.isAbsolute(destination) || !(await state(ticket)).verified)
    throw Error('Select a verified incoming release and an unused destination.');
  const source = path.join(dir, 'artifact');
  if ((await artifactHash(source)) !== pin.sha256)
    throw Error('The received release no longer matches its pin.');
  // Stage in the destination volume, so no partial export or existing file can be selected for building.
  const temp = await mkdtemp(path.join(path.dirname(destination), '.release-export-'));
  try {
    const copy = path.join(temp, 'artifact');
    await pipeline(
      fs.createReadStream(source),
      fs.createWriteStream(copy, { flags: 'wx', mode: 0o600 })
    );
    if ((await artifactHash(copy)) !== pin.sha256) throw Error('The release changed during export.');
    await link(copy, destination);
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
  return { transferId, bytes: pin.bytes, sha256: pin.sha256, exported: true };
}
