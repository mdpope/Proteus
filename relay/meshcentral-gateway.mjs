// Proteus Remote Desktop gateway for a private MeshCentral service.
//
// Public listener (behind the TLS proxy): only Life-issued, single-use tickets
// open a viewer. A ticket becomes an HttpOnly cookie bound to exactly one
// MeshCentral device share. MeshCentral's own sign-in, console, account pages
// and control socket are never routed. Agents may reach agent.ashx and the relay.
//
// Admin listener (loopback only, never proxied): the Life service signs JSON
// requests to enroll a computer, open or end a session, and remove enrollment.
// The gateway alone holds the MeshCentral service account.
//
// Runs on Node 22+ with the `ws` package from the pinned MeshCentral image.
import http from 'node:http';
import net from 'node:net';
import fs from 'node:fs';
import {createHmac, randomBytes, timingSafeEqual} from 'node:crypto';
import {createRequire} from 'node:module';

// The pinned MeshCentral image ships Windows IDs 4 and 43. Proteus launches
// the executable with the explicit user-session connect command.
const ARCHITECTURES = Object.freeze({'darwin-arm64': 29, 'darwin-x64': 16, 'linux-x64': 6, 'win32-x64': 4, 'win32-arm64': 43});
const VIEWER_PREFIXES = ['/scripts/', '/styles/', '/images/', '/fonts/', '/favicon'];
const CONSENT = Object.freeze({prompt: 1 | 8 | 64, notify: 1 | 64});
const DESKTOP = 2;
const TICKET_SECONDS = 120;
const VIEW_SECONDS = 8 * 3600;

const b64 = value => Buffer.from(value).toString('base64url');
const sign = (secret, value) => createHmac('sha256', secret).update(value).digest('base64url');
const same = (a, b) => typeof a === 'string' && typeof b === 'string' && a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

export function seal(secret, payload) {
  const body = b64(JSON.stringify(payload));
  return body + '.' + sign(secret, body);
}

export function open(secret, token, now = Date.now()) {
  if (typeof token !== 'string' || token.length > 4096) return null;
  const [body, mac, extra] = token.split('.');
  if (!body || !mac || extra !== undefined || !same(mac, sign(secret, body))) return null;
  let value;
  try { value = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')); } catch { return null; }
  if (!value || typeof value.exp !== 'number' || value.exp * 1000 <= now) return null;
  return value;
}

function cookies(header = '') {
  return Object.fromEntries(header.split(';').map(part => part.trim().split('=')).filter(([k, v]) => k && v).map(([k, ...v]) => [k, v.join('=')]));
}

/** Classifies a public request. Pure so it can be tested without a network. */
export function route({method, path, query, cookie, upgrade}, {cookieSecret, now = Date.now()}) {
  const pathname = path.toLowerCase();
  if (upgrade) {
    if (pathname === '/agent.ashx') return {action: 'proxy'};
    // MeshCentral authenticates both relay ends with its own tunnel cookies.
    if (pathname === '/meshrelay.ashx') return {action: 'proxy'};
    return {action: 'deny'};
  }
  if (pathname === '/proteus/enter' && method === 'GET') return {action: 'enter'};
  if ((pathname === '/proteus/agent' || pathname === '/proteus/msh') && method === 'GET') return {action: pathname.slice(9)};
  if (pathname === '/proteus/health' && method === 'GET') return {action: 'health'};
  const view = open(cookieSecret, cookies(cookie).proteus_rd, now);
  if (!view || view.kind !== 'view' || method !== 'GET') return {action: 'deny'};
  if (pathname === '/sharing') return same(query.get('c'), view.c) ? {action: 'proxy'} : {action: 'deny'};
  if (VIEWER_PREFIXES.some(prefix => pathname.startsWith(prefix)) && !pathname.includes('..')) return {action: 'proxy'};
  return {action: 'deny'};
}

/** Minimal MeshCentral control-socket client using the service account. */
export class MeshControl {
  constructor({url, user, password, WebSocket}) {
    Object.assign(this, {url, user, password, WebSocket});
    this.pending = new Map();
    this.socket = null;
    this.ready = null;
  }
  connect() {
    if (this.ready) return this.ready;
    this.ready = new Promise((resolve, reject) => {
      const socket = new this.WebSocket(this.url, {headers: {'x-meshauth': Buffer.from(this.user).toString('base64') + ',' + Buffer.from(this.password).toString('base64')}});
      const fail = error => { this.ready = null; this.socket = null; for (const [, item] of this.pending) item.reject(error); this.pending.clear(); reject(error); };
      socket.on('open', () => { this.socket = socket; resolve(this); });
      socket.on('error', fail);
      socket.on('close', () => fail(Error('MeshCentral control connection closed.')));
      socket.on('message', data => {
        let message;
        try { message = JSON.parse(String(data)); } catch { return; }
        // Some MeshCentral replies (for example `meshes`) echo only the tag.
        const key = message.responseid || message.tag;
        const item = key && this.pending.get(key);
        if (!item) return;
        this.pending.delete(key);
        clearTimeout(item.timer);
        item.resolve(message);
      });
    });
    return this.ready;
  }
  async call(action, values = {}, timeout = 15000) {
    await this.connect();
    const responseid = randomBytes(12).toString('hex');
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { this.pending.delete(responseid); reject(Error('MeshCentral did not answer ' + action + '.')); }, timeout);
      this.pending.set(responseid, {resolve, reject, timer});
      this.socket.send(JSON.stringify({action, responseid, tag: responseid, ...values}));
    });
  }
  close() { this.socket?.close(); }
}

const meshName = deviceId => 'proteus:' + deviceId;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export class Gateway {
  constructor({control, lifeSecret, cookieSecret, publicOrigin, now = Date.now}) {
    Object.assign(this, {control, lifeSecret, cookieSecret, publicOrigin, now});
    this.usedNonces = new Map();
  }
  async mesh(deviceId) {
    const meshes = await this.control.call('meshes');
    return (meshes.meshes || []).find(item => item.name === meshName(deviceId)) || null;
  }
  async nodes(meshId) {
    const result = await this.control.call('nodes', {meshid: meshId});
    return (result.nodes?.[meshId] || []).map(node => ({id: node._id, name: node.name, online: (node.conn & 1) === 1}));
  }
  ticket(payload) { return seal(this.lifeSecret, {...payload, exp: Math.floor(this.now() / 1000) + TICKET_SECONDS, nonce: randomBytes(12).toString('hex')}); }
  async enroll({deviceId, name}) {
    if (!uuid.test(deviceId || '')) throw Object.assign(Error('Invalid device.'), {status: 422});
    let mesh = await this.mesh(deviceId);
    if (!mesh) {
      const created = await this.control.call('createmesh', {meshname: meshName(deviceId), meshtype: 2, desc: String(name || 'Proteus computer').slice(0, 120)});
      if (created.result !== 'ok') throw Error('MeshCentral could not prepare this computer: ' + created.result);
      mesh = {_id: created.meshid};
    }
    const nodes = await this.nodes(mesh._id);
    return {meshId: mesh._id, nodes, agentTicket: this.ticket({kind: 'agent', meshId: mesh._id})};
  }
  async status({deviceId}) {
    const mesh = await this.mesh(deviceId);
    return mesh ? {enrolled: true, nodes: await this.nodes(mesh._id)} : {enrolled: false, nodes: []};
  }
  async session({deviceId, guestName, attended, minutes = 60}) {
    const mesh = await this.mesh(deviceId);
    if (!mesh) throw Object.assign(Error('This computer is not enrolled for Remote Desktop.'), {status: 404});
    const nodes = await this.nodes(mesh._id);
    // One enrolled agent per Proteus computer. Anything else needs owner review.
    if (nodes.length !== 1) throw Object.assign(Error(nodes.length ? 'This computer has more than one Remote Desktop agent. Re-enroll it from its owner.' : 'The computer’s Remote Desktop service has not connected yet.'), {status: 409});
    if (!nodes[0].online) throw Object.assign(Error('The computer is offline or its Remote Desktop service is stopped.'), {status: 409});
    const share = await this.control.call('createDeviceShareLink', {nodeid: nodes[0].id, guestname: String(guestName || 'Proteus viewer').slice(0, 64), p: DESKTOP,
      consent: attended ? CONSENT.prompt : CONSENT.notify, expire: Math.max(5, Math.min(480, minutes))});
    if (share.result !== 'OK' || !share.publicid || !share.url) throw Error('MeshCentral could not open a session: ' + (share.result || 'unknown error'));
    const c = new URL(share.url).searchParams.get('c');
    return {publicId: share.publicid, nodeId: nodes[0].id, enterTicket: this.ticket({kind: 'enter', c, share: share.publicid}), enterUrl: this.publicOrigin + '/proteus/enter'};
  }
  async end({deviceId, publicId}) {
    const mesh = await this.mesh(deviceId);
    if (!mesh) return {ended: false};
    for (const node of await this.nodes(mesh._id)) {
      const result = await this.control.call('removeDeviceShare', {nodeid: node.id, publicid: publicId});
      if (result.result === 'OK' || result.removed) return {ended: true};
    }
    return {ended: true};
  }
  async remove({deviceId}) {
    const mesh = await this.mesh(deviceId);
    if (!mesh) return {removed: false};
    for (const node of await this.nodes(mesh._id)) await this.control.call('removedevices', {nodeids: [node.id]});
    await this.control.call('deletemesh', {meshid: mesh._id, meshname: meshName(deviceId)});
    return {removed: true};
  }
  redeem(token, kind) {
    const value = open(this.lifeSecret, token, this.now());
    if (!value || value.kind !== kind || typeof value.nonce !== 'string') return null;
    for (const [nonce, exp] of this.usedNonces) if (exp * 1000 <= this.now()) this.usedNonces.delete(nonce);
    if (kind === 'enter') {
      if (this.usedNonces.has(value.nonce)) return null;
      this.usedNonces.set(value.nonce, value.exp);
    }
    return value;
  }
  viewCookie({c, share}) {
    return seal(this.cookieSecret, {kind: 'view', c, share, exp: Math.floor(this.now() / 1000) + VIEW_SECONDS});
  }
}

/** Life → gateway requests carry an HMAC over the timestamp, path and body. */
export function verifyAdmin(secret, {path, timestamp, signature, body}, now = Date.now()) {
  if (!/^\d{10}$/.test(timestamp || '') || Math.abs(now / 1000 - Number(timestamp)) > 60) return false;
  return same(signature, sign(secret, timestamp + '\n' + path + '\n' + body));
}

function pipeUpgrade(req, socket, head, upstream, forwardedFor) {
  const target = net.connect(upstream.port, upstream.host);
  const lines = [`${req.method} ${req.url} HTTP/1.1`];
  for (let i = 0; i < req.rawHeaders.length; i += 2) {
    const name = req.rawHeaders[i];
    if (/^(x-forwarded-for|x-forwarded-proto|x-forwarded-host|host|cookie)$/i.test(name)) continue;
    lines.push(name + ': ' + req.rawHeaders[i + 1]);
  }
  lines.push('Host: ' + upstream.publicHost, 'X-Forwarded-For: ' + forwardedFor, 'X-Forwarded-Proto: https', 'X-Forwarded-Host: ' + upstream.publicHost);
  target.on('connect', () => { target.write(lines.join('\r\n') + '\r\n\r\n'); if (head?.length) target.write(head); socket.pipe(target).pipe(socket); });
  const close = () => { socket.destroy(); target.destroy(); };
  target.on('error', close); socket.on('error', close);
}

function proxyHttp(req, res, upstream, forwardedFor, path = req.url) {
  const headers = {...req.headers, host: upstream.publicHost, 'x-forwarded-for': forwardedFor, 'x-forwarded-proto': 'https', 'x-forwarded-host': upstream.publicHost};
  delete headers.cookie;
  const outbound = http.request({host: upstream.host, port: upstream.port, method: req.method, path, headers}, response => {
    const out = {...response.headers};
    delete out['set-cookie'];
    res.writeHead(response.statusCode, out);
    response.pipe(res);
  });
  outbound.on('error', () => { if (!res.headersSent) res.writeHead(502); res.end(); });
  req.pipe(outbound);
}

function clientAddress(req) {
  // Apache appends the real peer address last; earlier entries are client-supplied.
  return String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',').pop().trim();
}

export function startGateway(config, {WebSocket}) {
  const control = new MeshControl({url: config.meshControlUrl, user: config.meshUser, password: config.meshPassword, WebSocket});
  const gateway = new Gateway({control, lifeSecret: config.lifeSecret, cookieSecret: config.cookieSecret, publicOrigin: config.publicOrigin});
  const upstream = {host: config.meshHost || '127.0.0.1', port: config.meshPort || 14418, publicHost: new URL(config.publicOrigin).host};
  const deny = res => { res.writeHead(403, {'content-type': 'text/plain', 'cache-control': 'no-store'}); res.end('Forbidden'); };

  const publicServer = http.createServer((req, res) => {
    const url = new URL(req.url, 'https://' + upstream.publicHost);
    const decision = route({method: req.method, path: url.pathname, query: url.searchParams, cookie: req.headers.cookie}, {cookieSecret: config.cookieSecret});
    if (decision.action === 'health') { res.writeHead(200, {'content-type': 'text/plain'}); return res.end('ok'); }
    if (decision.action === 'enter') {
      const ticket = gateway.redeem(url.searchParams.get('t'), 'enter');
      if (!ticket) return deny(res);
      res.writeHead(302, {location: '/sharing?c=' + encodeURIComponent(ticket.c), 'cache-control': 'no-store', 'referrer-policy': 'no-referrer',
        'set-cookie': 'proteus_rd=' + gateway.viewCookie(ticket) + '; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=' + VIEW_SECONDS});
      return res.end();
    }
    if (decision.action === 'agent' || decision.action === 'msh') {
      const ticket = gateway.redeem(url.searchParams.get('t'), 'agent');
      const arch = ARCHITECTURES[url.searchParams.get('arch')];
      if (!ticket || (decision.action === 'agent' && !arch)) return deny(res);
      const path = decision.action === 'agent' ? '/meshagents?id=' + arch : '/meshsettings?id=' + encodeURIComponent(ticket.meshId.split('/').pop());
      return proxyHttp(req, res, upstream, clientAddress(req), path);
    }
    if (decision.action !== 'proxy') return deny(res);
    res.setHeader('referrer-policy', 'no-referrer');
    return proxyHttp(req, res, upstream, clientAddress(req));
  });
  publicServer.on('upgrade', (req, socket, head) => {
    const url = new URL(req.url, 'https://' + upstream.publicHost);
    const decision = route({method: req.method, path: url.pathname, query: url.searchParams, cookie: req.headers.cookie, upgrade: true}, {cookieSecret: config.cookieSecret});
    if (decision.action !== 'proxy') { socket.end('HTTP/1.1 403 Forbidden\r\n\r\n'); return; }
    pipeUpgrade(req, socket, head, upstream, clientAddress(req));
  });

  const adminServer = http.createServer(async (req, res) => {
    const respond = (status, value) => { res.writeHead(status, {'content-type': 'application/json', 'cache-control': 'no-store'}); res.end(JSON.stringify(value)); };
    try {
      if (req.method !== 'POST' || req.headers['x-forwarded-for']) return respond(404, {error: 'Not found.'});
      const chunks = []; let size = 0;
      for await (const chunk of req) { size += chunk.length; if (size > 16384) return respond(413, {error: 'Too large.'}); chunks.push(chunk); }
      const body = Buffer.concat(chunks).toString('utf8');
      if (!verifyAdmin(config.lifeSecret, {path: req.url, timestamp: req.headers['x-proteus-timestamp'], signature: req.headers['x-proteus-signature'], body})) return respond(401, {error: 'Unauthorized.'});
      const input = JSON.parse(body || '{}');
      const handlers = {'/admin/enroll': 'enroll', '/admin/status': 'status', '/admin/session': 'session', '/admin/end': 'end', '/admin/remove': 'remove'};
      if (!handlers[req.url]) return respond(404, {error: 'Not found.'});
      return respond(200, await gateway[handlers[req.url]](input));
    } catch (error) {
      return respond(error.status || 502, {error: error.message});
    }
  });
  publicServer.listen(config.publicPort || 14419, '127.0.0.1');
  adminServer.listen(config.adminPort || 14420, '127.0.0.1');
  return {publicServer, adminServer, gateway, close() { publicServer.close(); adminServer.close(); control.close(); }};
}

if (import.meta.url === 'file://' + process.argv[1]) {
  const config = JSON.parse(fs.readFileSync(process.env.PROTEUS_GATEWAY_CONFIG || '/etc/proteus-gateway/config.json', 'utf8'));
  const require = createRequire(config.wsModule || '/opt/meshcentral/node_modules/');
  const WebSocket = require('ws');
  startGateway(config, {WebSocket});
  console.log('Proteus MeshCentral gateway listening on 127.0.0.1:' + (config.publicPort || 14419) + ' and admin 127.0.0.1:' + (config.adminPort || 14420));
}
