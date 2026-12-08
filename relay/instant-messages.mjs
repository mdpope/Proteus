import { createHmac, timingSafeEqual } from 'node:crypto';

const account = /^[a-f0-9]{64}$/;
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const same = (a, b) => typeof a === 'string' && typeof b === 'string' && Buffer.byteLength(a) === Buffer.byteLength(b) && timingSafeEqual(Buffer.from(a), Buffer.from(b));

// Only opaque account and message identifiers cross the relay; it cannot decrypt content.
export function instantMessageRelay({ secret, origins, send }) {
  const enabled = typeof secret === 'string' && /^[a-f0-9]{64}$/.test(secret);
  const subscriptions = new Map();
  const deny = socket => socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
  function verify(ticket) {
    if (!enabled || typeof ticket !== 'string' || ticket.length > 1024) return null;
    const parts = ticket.split('.');
    if (parts.length !== 2 || !/^[A-Za-z0-9_-]+$/.test(parts[0]) || !/^[A-Za-z0-9_-]+$/.test(parts[1])) return null;
    const signature = createHmac('sha256', Buffer.from(secret, 'hex')).update(parts[0]).digest('base64url');
    if (!same(signature, parts[1])) return null;
    let payload; try { payload = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8')); } catch { return null; }
    const now = Math.floor(Date.now() / 1000);
    if (payload?.aud !== 'proteus-im' || !account.test(payload.sub || '') || !Number.isSafeInteger(payload.exp) || payload.exp <= now || payload.exp > now + 300) return null;
    return payload;
  }
  function upgrade(req, socket, head, wss) {
    if (!enabled || (req.headers.origin && !origins.has(req.headers.origin)) || wss.clients.size >= 64) return deny(socket);
    wss.handleUpgrade(req, socket, head, ws => {
      let authenticated = false; let identity; let expiry;
      ws.alive = true; ws.on('pong', () => { ws.alive = true; }); ws.on('error', () => {});
      const authTimeout = setTimeout(() => ws.close(1008, 'Authentication timed out'), 10_000);
      ws.on('message', bytes => {
        ws.alive = true;
        if (authenticated || bytes.length > 2048) { ws.close(1008, 'Invalid message'); return; }
        let input; try { input = JSON.parse(bytes); } catch { ws.close(1008, 'Invalid message'); return; }
        const ticket = input?.type === 'authenticate' ? verify(input.ticket) : null;
        if (!ticket) { ws.close(1008, 'Authentication failed'); return; }
        authenticated = true; identity = ticket.sub; clearTimeout(authTimeout);
        const listeners = subscriptions.get(identity) || new Set(); listeners.add(ws); subscriptions.set(identity, listeners);
        expiry = setTimeout(() => ws.close(1008, 'Authentication expired'), Math.max(1, ticket.exp * 1000 - Date.now()));
        send(ws, { type: 'ready' });
      });
      ws.on('close', () => { clearTimeout(authTimeout); clearTimeout(expiry); if (identity) { const listeners = subscriptions.get(identity); listeners?.delete(ws); if (!listeners?.size) subscriptions.delete(identity); } });
    });
  }
  function handle(req, res) {
    if (req.url !== '/im/publish') return false;
    res.setHeader('Cache-Control', 'no-store');
    if (!enabled || req.method !== 'POST' || !same(req.headers.authorization, `Bearer ${secret}`)) { res.writeHead(403).end(); return true; }
    const chunks = []; let total = 0; let rejected = false;
    req.on('data', chunk => { total += chunk.length; if (total > 4096) { rejected = true; } else chunks.push(chunk); });
    req.on('end', () => {
      if (rejected) { res.writeHead(413).end(); return; }
      let value; try { value = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { res.writeHead(400).end(); return; }
      if (!value || Object.keys(value).some(key => !['type','recipientId','cursor','conversationId','messageId','parentId','senderId','sourceDeviceId'].includes(key)) || !['im.message','im.updated','im.read'].includes(value.type) || !account.test(value.recipientId || '') || !account.test(value.senderId || '') || !/^[1-9][0-9]{0,19}$/.test(value.cursor || '') || !uuid.test(value.conversationId || '') || !uuid.test(value.messageId || '') || (value.parentId != null && !uuid.test(value.parentId)) || (value.sourceDeviceId != null && !uuid.test(value.sourceDeviceId))) { res.writeHead(400).end(); return; }
      const packet = { type:value.type, cursor:value.cursor, conversationId:value.conversationId, messageId:value.messageId, parentId:value.parentId ?? null, senderId:value.senderId, sourceDeviceId:value.sourceDeviceId ?? null };
      for (const ws of subscriptions.get(value.recipientId) || []) send(ws, packet);
      res.writeHead(204).end();
    });
    return true;
  }
  return { upgrade, handle };
}
