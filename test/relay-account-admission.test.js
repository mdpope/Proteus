import assert from 'node:assert/strict';
import { generateKeyPairSync, randomUUID, sign } from 'node:crypto';
import { once, EventEmitter } from 'node:events';
import test from 'node:test';
import { WebSocket } from 'ws';
import { relayAccountAdmission, relayAccountProtocol } from '../relay/account-admission.mjs';
import { startRelay } from '../relay/server.js';
import { BrowserRemoteClient, importKey } from '../src/services/remote/remote-client.js';
import { seal, unseal } from '../src/services/remote/remote-crypto.js';

const issuer = 'https://life.example.test';
const audience = 'wss://relay.example.test';
const host = randomUUID();
const sub = 'a'.repeat(64);
const { publicKey, privateKey } = generateKeyPairSync('ed25519');
const account = { issuer, audience, publicKey:publicKey.export({format:'jwk'}).x };
const now = () => Math.floor(Date.now() / 1000);
function grant(overrides = {}) {
  const iat = now();
  const encoded = Buffer.from(JSON.stringify({v:1,iss:issuer,aud:audience,sub,host,role:'client',channel:randomUUID(),jti:randomUUID(),iat,exp:iat+180,...overrides})).toString('base64url');
  return encoded + '.' + sign(null, Buffer.from(encoded), privateKey).toString('base64url');
}
const protocols = ticket => [relayAccountProtocol, 'ticket.' + ticket];
const headers = ticket => ({headers:{'sec-websocket-protocol':protocols(ticket).join(', ')}});

test('account tickets require a valid signature, issuer, audience, role, host, lifetime and one-time ID', () => {
  assert.throws(() => relayAccountAdmission({...account,publicKey:''}), /public key/);
  const admission = relayAccountAdmission(account);
  const ticket = grant();
  assert.equal(admission.admit({headers:{}}, 'client', host), null);
  assert.equal(admission.admit(headers(ticket), 'host', host), null);
  assert.equal(admission.admit(headers(ticket), 'client', randomUUID()), null);
  for (const claims of [{aud:'wss://other.example.test'}, {iss:'https://other.example.test'}, {iat:now()-181,exp:now()-1}, {exp:now()+181}, {iat:now()+20,exp:now()+180}]) {
    assert.equal(admission.admit(headers(grant(claims)), 'client', host), null);
  }
  const altered = (ticket[0] === 'A' ? 'B' : 'A') + ticket.slice(1);
  assert.equal(admission.admit(headers(altered), 'client', host), null);
  assert.equal(admission.admit(headers(ticket), 'client', host).sub, sub);
  assert.equal(admission.admit(headers(ticket), 'client', host), null);
});

test('renewal stays in the relay and requires the original account and channel', () => {
  const admission = relayAccountAdmission(account);
  for (const mismatch of [{sub:'b'.repeat(64)}, {channel:randomUUID()}, {role:'host'}, {host:randomUUID()}]) {
    const channel = randomUUID();
    const initial = admission.admit(headers(grant({channel,exp:now()+60})), 'client', host);
    const socket = new EventEmitter();
    const closes = [];
    socket.close = (...args) => closes.push(args);
    const renew = admission.lease(socket, 'client', host, initial);
    assert.equal(renew({type:'data'}), false);
    assert.equal(renew({type:'relay.renew',ticket:grant({channel,exp:now()+90})}), true);
    assert.deepEqual(closes, []);
    assert.equal(renew({type:'relay.renew',ticket:grant({channel,...mismatch})}), true);
    assert.deepEqual(closes, [[4003,'Relay account authorization ended']]);
    socket.emit('close');
  }
});

test('the shared client refuses an internet connection before sending WebSocket traffic without an account grant', async () => {
  const calls = [];
  const saved = {hostId:host,relay:audience,label:'Synthetic computer',deviceId:randomUUID()};
  const client = new BrowserRemoteClient(saved,{socketFactory:(...input)=>calls.push(input)});
  await assert.rejects(client.connect(), /sign in.*private relay/i);
  assert.deepEqual(calls, []);
  assert.equal(client.host.deviceId, saved.deviceId);

  const socket = new EventTarget();
  socket.close = () => {};
  const valid = new BrowserRemoteClient(saved, {
    relayGrant: async binding => {
      assert.deepEqual({...binding,channel:undefined}, {relay:audience,role:'client',host,channel:undefined});
      return {ticket:grant({channel:binding.channel})};
    },
    socketFactory:(...input) => { calls.push(input); queueMicrotask(() => socket.dispatchEvent(new Event('error'))); return socket; },
  });
  await assert.rejects(valid.connect(), /could not reach the relay/i);
  assert.match(calls[0][0], /\/socket\?role=client&host=/);
  assert.equal(calls[0][1][0], relayAccountProtocol);
  assert.match(calls[0][1][1], /^ticket\./);
  assert.ok(!calls[0][0].includes(calls[0][1][1]));
});

test('a relay lease expires without a successful renewal and ends its related channels', async () => {
  const admission = relayAccountAdmission(account);
  const ticket = grant({exp:now()+2});
  const initial = admission.admit(headers(ticket), 'client', host);
  const socket = new EventEmitter();
  socket.close = (...args) => socket.emit('ended', ...args);
  let relatedEnded = false;
  admission.lease(socket, 'client', host, initial, () => {relatedEnded = true;});
  const holding = setTimeout(() => {}, 2500);
  try {
    assert.deepEqual(await once(socket,'ended'), [4003,'Relay account authorization ended']);
    assert.equal(relatedEnded,true);
  } finally { clearTimeout(holding); socket.emit('close'); }
});

test('private WebSocket relay requires account admission and still protects host registration and browser origins', async t => {
  const registration = 'c'.repeat(64);
  const relay = await startRelay({port:0,token:registration,account,allowedClientOrigins:[issuer]});
  t.after(() => relay.close());
  const url = (role, id = host) => `ws://127.0.0.1:${relay.port}/socket?role=${role}&host=${id}`;
  async function open(role, ticket, requestHeaders = {}, id = host) {
    const options = {headers:requestHeaders,handshakeTimeout:5000};
    const socket = new WebSocket(url(role,id), ticket ? protocols(ticket) : [], options);
    await once(socket,'open');
    return socket;
  }
  const hostHeaders = {Authorization:'Bearer '+registration};
  await assert.rejects(open('host',null,hostHeaders), /403/);
  await assert.rejects(open('host',grant({role:'host'})), /403/);
  await assert.rejects(open('host',grant(),hostHeaders), /403/);
  const owner = await open('host',grant({role:'host'}),hostHeaders);
  assert.equal(owner.protocol,relayAccountProtocol);
  await assert.rejects(open('client',null), /403/);
  await assert.rejects(open('client',grant(),{Origin:'https://other.example.test'}), /403/);
  await assert.rejects(open('client',grant(),{},randomUUID()), /403/);
  const ticket = grant({sub:'b'.repeat(64)});
  const joining = once(owner,'message');
  const client = await open('client',ticket,{Origin:issuer});
  assert.equal(client.protocol,relayAccountProtocol);
  const [received] = await joining;
  const routed = JSON.parse(received);
  assert.equal(routed.type,'connect');
  assert.deepEqual(Object.keys(routed).sort(), ['clientId','type']);
  await assert.rejects(open('client',ticket,{Origin:issuer}), /403/);
  const [message] = await (async () => {
    const routed = once(owner,'message');
    client.send(JSON.stringify({type:'auth',box:'encrypted pairing proof'}));
    return routed;
  })();
  assert.equal(JSON.parse(message).packet.box,'encrypted pairing proof');
  const closed = once(client,'close');
  client.send(JSON.stringify({type:'relay.renew',ticket:grant()}));
  assert.equal((await closed)[0],4003);
  assert.equal(owner.readyState,WebSocket.OPEN);

  const key = 'e'.repeat(64);
  const deviceId = randomUUID();
  const challenge = 'f'.repeat(64);
  const paired = new BrowserRemoteClient({hostId:host,relay:audience,deviceId,key:await importKey(key)},{
    relayGrant:async binding=>({ticket:grant({channel:binding.channel})}),
    socketFactory:(_url, options)=>new WebSocket(url('client'),options),
  });
  t.after(() => paired.close());
  owner.on('message', raw => {
    const input = JSON.parse(raw);
    if (input.type === 'connect') {
      owner.send(JSON.stringify({clientId:input.clientId,packet:{type:'challenge',challenge}}));
    } else if (input.type === 'message' && input.packet.type === 'auth') {
      assert.equal(input.packet.deviceId, deviceId);
      const {nonce} = unseal(key, input.packet.box, challenge + ':auth');
      const box = seal(key, {protocol:1}, `${challenge}:${nonce}:ready`);
      owner.send(JSON.stringify({clientId:input.clientId,packet:{type:'ready',box}}));
    }
  });
  await paired.connect();
  assert.equal(paired.status, 'online');
});
