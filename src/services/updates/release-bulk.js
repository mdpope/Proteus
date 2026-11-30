// Release-only sockets carry a single pinned artifact. The paired control channel
// delivers a fresh encryption key and a separate, single-use relay admission ticket.
import { createCipheriv, createDecipheriv, randomBytes, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { WebSocket, createWebSocketStream } from 'ws';
import { releaseStream } from '../../../relay/transport.mjs';

export const newReleaseChannel = () => ({
  session: randomUUID(), ticket: randomBytes(32).toString('hex'), key: randomBytes(32).toString('hex')
});

export async function connectReleaseChannel(relay, hostId, descriptor, owner) {
  if (!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(descriptor?.session)
      || !/^[a-f0-9]{64}$/.test(descriptor?.key) || !/^[a-f0-9]{64}$/.test(descriptor?.ticket))
    throw Error('Invalid release channel identity.');
  // The relay origin always comes from the existing pairing or owner settings.
  const url = new URL('/socket', relay);
  url.search = new URLSearchParams({ role: owner ? 'release-owner' : 'release-peer', host: hostId, session: descriptor.session });
  const headers = { Authorization: 'Bearer ' + (owner ? owner.registration : descriptor.ticket) };
  if (owner) Object.assign(headers, {
    'x-proteus-pair': owner.client, 'x-proteus-ticket': descriptor.ticket,
    'x-proteus-direction': owner.direction, 'x-proteus-bytes': String(owner.bytes)
  });
  const ws = new WebSocket(url, { headers, maxPayload: releaseStream.chunkBytes + 16, handshakeTimeout: 10_000, perMessageDeflate: false });
  const stream = createWebSocketStream(ws, { readableObjectMode: true, readableHighWaterMark: 2 });
  stream.on('error', () => {}); // The handshake can fail before the stream is consumed.
  const input = stream.iterator({ destroyOnReturn: false });
  await once(ws, 'open');
  return { ws, input };
}

function frameNonce(offset, receipt) {
  // Offsets only repeat on a new attempt, which has an independently generated key.
  const nonce = Buffer.alloc(12);
  nonce[0] = receipt ? 1 : 0;
  nonce.writeBigUInt64BE(BigInt(offset), 4);
  return nonce;
}
function encrypt(key, pin, offset, data, receipt = false) {
  const cipher = createCipheriv('aes-256-gcm', key, frameNonce(offset, receipt));
  cipher.setAAD(Buffer.from(pin.sha256, 'hex'));
  return Buffer.concat([cipher.update(data), cipher.final(), cipher.getAuthTag()]);
}
function decrypt(key, pin, offset, data, receipt = false) {
  const cipher = createDecipheriv('aes-256-gcm', key, frameNonce(offset, receipt));
  cipher.setAAD(Buffer.from(pin.sha256, 'hex'));
  cipher.setAuthTag(data.subarray(-16));
  return Buffer.concat([cipher.update(data.subarray(0, -16)), cipher.final()]);
}
const send = (ws, frame) => new Promise((resolve, reject) => ws.send(frame, err => err ? reject(err) : resolve()));
async function nextFrame(input, bytes) {
  const { value } = await input.next();
  if (!Buffer.isBuffer(value) || value.length !== bytes) throw Error('Incomplete release channel frame. Resume from the verified receiver offset.');
  return value;
}

export async function streamRelease({ channel, descriptor, state, offset, command, grant }) {
  const { ws, input } = channel;
  const { pin, direction } = state;
  const key = Buffer.from(descriptor.key, 'hex');
  try {
    if ((await input.next()).value !== 'ready') throw Error('The release channel did not connect.');
    while (offset < pin.bytes) {
      grant();
      const bytes = Math.min(releaseStream.chunkBytes, pin.bytes - offset);
      if (direction === 'send') {
        const row = await command({ action: 'read', offset });
        if (!Buffer.isBuffer(row.data) || row.data.length !== bytes) throw Error('The pinned release changed during transfer.');
        grant();
        await send(ws, encrypt(key, pin, offset, row.data));
      } else {
        const frame = await nextFrame(input, bytes + 16);
        const data = decrypt(key, pin, offset, frame);
        const row = await command({ action: 'write', offset, data });
        if (row.offset !== offset + bytes) throw Error('The release offset changed. Check the receiver before resuming.');
      }
      offset += bytes;
    }
    grant();
    if (direction === 'receive') {
      const result = await command({ action: 'finish' });
      if (!result.verified || result.offset !== pin.bytes) throw Error('The receiver could not verify the release.');
      grant();
      await send(ws, encrypt(key, pin, offset, Buffer.alloc(0), true));
      // The relay closes both endpoints after it forwards the verified receipt.
      const end = await input.next();
      if (!end.done) throw Error('Unexpected extra release content.');
    } else {
      const receipt = await nextFrame(input, 16);
      decrypt(key, pin, offset, receipt, true);
      grant();
    }
  } finally {
    key.fill(0);
    if (ws.readyState === WebSocket.OPEN) ws.close();
  }
}
