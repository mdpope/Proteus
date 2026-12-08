// A registered owner admits one artifact on an authenticated pairing. The relay
// sees opaque frames and the remaining size. Normal RPC never enters this socket.
import { timingSafeEqual } from 'node:crypto';
import { WebSocket, WebSocketServer, createWebSocketStream } from 'ws';
import { releaseStream } from './transport.mjs';

const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const secret = /^[a-f0-9]{64}$/;
const matches = (left, right) => typeof left === 'string' && typeof right === 'string'
  && secret.test(left) && secret.test(right) && timingSafeEqual(Buffer.from(left), Buffer.from(right));
const send = (ws, value) => new Promise((resolve, reject) => ws.send(value, err => err ? reject(err) : resolve()));
function input(ws) {
  const stream = createWebSocketStream(ws, { readableObjectMode: true, readableHighWaterMark: 2 });
  // A disconnect may arrive before a consumer attaches, or after it finished.
  stream.on('error', () => {});
  return stream.iterator({ destroyOnReturn: false });
}

export function releaseRelay({ hosts, clients }) {
  const sockets = new WebSocketServer({ noServer: true, maxPayload: releaseStream.chunkBytes + 16, perMessageDeflate: false });
  const sessions = new Map();
  function finish(session, success = false) {
    if (sessions.get(session.id) !== session) return;
    sessions.delete(session.id);
    clearTimeout(session.timer);
    for (const endpoint of [session.owner, session.peer]) {
      if (!endpoint) continue;
      if (success) endpoint.close(1000);
      else endpoint.terminate();
    }
  }
  async function forward(session) {
    const [source, destination] = session.sending ? [session.owner, session.peer] : [session.peer, session.owner];
    const data = session.sending ? session.ownerInput : session.peerInput;
    const receipts = session.sending ? session.peerInput : session.ownerInput;
    await Promise.all([send(source, 'ready'), send(destination, 'ready')]);
    let remaining = session.bytes;
    await Promise.all([
      (async () => {
        while (remaining) {
          const { value } = await data.next();
          const length = Math.min(remaining, releaseStream.chunkBytes);
          if (!Buffer.isBuffer(value) || value.length !== length + 16) throw Error('Invalid release frame.');
          remaining -= length;
          await send(destination, value);
          session.timer.refresh();
        }
      })(),
      (async () => {
        const { value } = await receipts.next();
        if (remaining || !Buffer.isBuffer(value) || value.length !== 16) throw Error('Invalid release receipt.');
        await send(source, value);
      })()
    ]);
  }
  function upgrade(req, socket, head, url) {
    const reject = () => { socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n'); };
    const host = url.searchParams.get('host'), id = url.searchParams.get('session');
    const owner = url.searchParams.get('role') === 'release-owner';
    const credential = /^Bearer ([a-f0-9]{64})$/.exec(req.headers.authorization || '')?.[1];
    if (req.headers.origin || !uuid.test(host || '') || !uuid.test(id || '') || hosts.get(host)?.readyState !== WebSocket.OPEN) return reject();
    let session = sessions.get(id);
    if (owner) {
      const client = req.headers['x-proteus-pair'], interactive = clients.get(client);
      const ticket = req.headers['x-proteus-ticket'], bytes = Number(req.headers['x-proteus-bytes']);
      const direction = req.headers['x-proteus-direction'];
      if (!matches(credential, hosts.get(host)?.releaseAdmission) || !interactive?.authenticated || interactive.ws.readyState !== WebSocket.OPEN || interactive.hostId !== host
          || session || sessions.size >= 8 || [...sessions.values()].filter(row => row.host === host).length >= 2
          || !secret.test(ticket || '') || !Number.isSafeInteger(bytes) || bytes < 1 || bytes > releaseStream.maxBytes
          || !['send', 'receive'].includes(direction)) return reject();
      session = { id, host, client, ticket, bytes, sending: direction === 'send' };
    } else if (!session || session.host !== host || session.peer || !matches(credential, session.ticket)) return reject();
    sockets.handleUpgrade(req, socket, head, ws => {
      ws.on('error', () => finish(session));
      ws.once('close', () => finish(session));
      if (owner) {
        sessions.set(id, session);
        session.owner = ws;
        session.ownerInput = input(ws);
        session.timer = setTimeout(() => finish(session), 30_000).unref();
      } else {
        session.ticket = null;
        session.peer = ws;
        session.peerInput = input(ws);
        clearTimeout(session.timer);
        session.timer = setTimeout(() => finish(session), 300_000).unref();
        forward(session).then(() => finish(session, true), () => finish(session));
      }
    });
  }
  return {
    upgrade,
    disconnected(host, client) {
      for (const session of sessions.values()) if (session.host === host && (!client || session.client === client)) finish(session);
    },
    close() {
      for (const session of sessions.values()) finish(session);
      sockets.close();
    }
  };
}
