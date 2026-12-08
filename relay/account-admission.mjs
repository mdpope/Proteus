import { createPublicKey, verify } from 'node:crypto';

export const relayAccountProtocol = 'proteus-relay.v1';
const relayTicketPrefix = 'ticket.';
const opaqueId = /^[a-f0-9]{64}$/;
const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;
const ticketPattern = /^([A-Za-z0-9_-]{1,900})\.([A-Za-z0-9_-]{86})$/;
const validOrigin = (value, protocol) => {
  try { const url = new URL(value); return url.origin === value && url.protocol === protocol; }
  catch { return false; }
};

export function relayAccountAdmission({ issuer, audience, publicKey }) {
  if (!validOrigin(issuer, 'https:') || !validOrigin(audience, 'wss:') || !/^[A-Za-z0-9_-]{43}$/.test(publicKey || '') || Buffer.from(publicKey, 'base64url').toString('base64url') !== publicKey) {
    throw new Error('Set the exact HTTPS account issuer, WSS relay audience and Ed25519 account public key.');
  }
  const key = createPublicKey({ key: { kty: 'OKP', crv: 'Ed25519', x: publicKey }, format: 'jwk' });
  const used = new Map();

  function consume(ticket, role, host, session) {
    const match = typeof ticket === 'string' && ticketPattern.exec(ticket);
    if (!match) return null;
    const [, encoded, signature] = match;
    if (!verify(null, Buffer.from(encoded), key, Buffer.from(signature, 'base64url'))) return null;
    let grant;
    try { grant = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')); }
    catch { return null; }
    const now = Math.floor(Date.now() / 1000);
    if (!grant || grant.v !== 1 || grant.iss !== issuer || grant.aud !== audience || grant.role !== role || grant.host !== host ||
      !opaqueId.test(grant.sub || '') || !uuid.test(grant.channel || '') || !uuid.test(grant.jti || '') ||
      !Number.isSafeInteger(grant.iat) || !Number.isSafeInteger(grant.exp) || grant.iat > now + 10 ||
      grant.exp <= now || grant.exp <= grant.iat || grant.exp - grant.iat > 180 ||
      (session && (grant.sub !== session.sub || grant.channel !== session.channel || grant.exp <= session.exp))) return null;
    for (const [id, expires] of used) if (expires <= now) used.delete(id);
    if (used.has(grant.jti) || used.size >= 8192) return null;
    used.set(grant.jti, grant.exp);
    return grant;
  }

  return {
    admit(req, role, host) {
      const offered = req.headers['sec-websocket-protocol'];
      if (typeof offered !== 'string' || offered.length > 1024) return null;
      const protocols = offered.split(',').map(protocol => protocol.trim());
      if (protocols.length !== 2 || protocols[0] !== relayAccountProtocol || !protocols[1].startsWith(relayTicketPrefix)) return null;
      return consume(protocols[1].slice(relayTicketPrefix.length), role, host);
    },
    lease(ws, role, host, initialGrant, onEnd = () => {}) {
      let grant = initialGrant;
      let timer;
      let ended = false;
      const close = () => {
        if (ended) return;
        ended = true; clearTimeout(timer);
        ws.close(4003, 'Relay account authorization ended');
        onEnd();
      };
      function startExpiry() {
        clearTimeout(timer);
        timer = setTimeout(close, Math.max(1, grant.exp * 1000 - Date.now())).unref();
      }
      startExpiry();
      ws.once('close', () => clearTimeout(timer));
      return message => {
        if (ended) return true;
        if (grant.exp * 1000 <= Date.now()) { close(); return true; }
        if (message?.type !== 'relay.renew') return false;
        const renewal = consume(message.ticket, role, host, grant);
        if (!renewal) { close(); return true; }
        grant = renewal;
        startExpiry();
        return true;
      };
    },
  };
}
