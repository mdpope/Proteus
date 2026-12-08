import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac, randomBytes, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import WebSocket from 'ws';
import { startRelay } from '../relay/server.js';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

test('relay image includes and loads its IM module and keeps its channel disabled without a secret', async t => {
  const dockerfile=fs.readFileSync(new URL('../relay/Dockerfile', import.meta.url), 'utf8');
  assert.match(dockerfile, /COPY[^\n]*instant-messages\.mjs/);
  assert.match(dockerfile, /COPY[^\n]*account-admission\.mjs/);
  assert.match(fs.readFileSync(new URL('../relay/compose.yaml', import.meta.url), 'utf8'), /IM_RELAY_SECRET:\s*\$\{IM_RELAY_SECRET:-\}/);
  const directory=fs.mkdtempSync(path.join(os.tmpdir(),'proteus-relay-package-'));t.after(()=>fs.rmSync(directory,{recursive:true,force:true}));
  for(const name of ['transport.mjs','release-bulk.mjs','instant-messages.mjs','account-admission.mjs'])fs.copyFileSync(new URL(`../relay/${name}`,import.meta.url),path.join(directory,name));
  fs.copyFileSync(new URL('../relay/server.js',import.meta.url),path.join(directory,'server.mjs'));
  fs.symlinkSync(path.resolve('node_modules'),path.join(directory,'node_modules'),'dir');
  assert.equal(typeof (await import(pathToFileURL(path.join(directory,'server.mjs')).href)).startRelay,'function');
});

test('Life tickets isolate opaque live events and the publisher authenticates', async t => {
  const secret = randomBytes(32).toString('hex');
  const relay = await startRelay({port:0,token:randomBytes(32).toString('hex'),instantMessageSecret:secret});
  t.after(() => relay.close());
  const first = 'a'.repeat(64), second = 'b'.repeat(64);
  const ticket = sub => {
    const payload = Buffer.from(JSON.stringify({sub,aud:'proteus-im',exp:Math.floor(Date.now()/1000)+60})).toString('base64url');
    return `${payload}.${createHmac('sha256',Buffer.from(secret,'hex')).update(payload).digest('base64url')}`;
  };
  async function connect(sub) {
    const ws = new WebSocket(`ws://127.0.0.1:${relay.port}/im/socket`);
    await once(ws,'open'); const ready = once(ws,'message');
    ws.send(JSON.stringify({type:'authenticate',ticket:ticket(sub)}));
    assert.equal(JSON.parse((await ready)[0]).type,'ready');
    return ws;
  }
  const recipient = await connect(first), unrelated = await connect(second);
  const rejected = new WebSocket(`ws://127.0.0.1:${relay.port}/im/socket`);
  await once(rejected,'open'); const rejection = once(rejected,'close');
  rejected.send(JSON.stringify({type:'authenticate',ticket:ticket(first)+'x'}));
  assert.equal((await rejection)[0],1008);
  let unrelatedMessages = 0; unrelated.on('message',()=>unrelatedMessages++);
  const message = {type:'im.message',recipientId:first,cursor:'17',conversationId:randomUUID(),messageId:randomUUID(),parentId:null,senderId:second,sourceDeviceId:randomUUID()};
  const url = `http://127.0.0.1:${relay.port}/im/publish`;
  assert.equal((await fetch(url,{method:'POST',headers:{authorization:'Bearer wrong'},body:JSON.stringify(message)})).status,403);
  assert.equal((await fetch(url,{method:'POST',headers:{authorization:`Bearer ${secret}`},body:JSON.stringify({...message,body:'secret'})})).status,400);
  const delivered = once(recipient,'message');
  assert.equal((await fetch(url,{method:'POST',headers:{authorization:`Bearer ${secret}`},body:JSON.stringify(message)})).status,204);
  assert.deepEqual(JSON.parse((await delivered)[0]),{type:'im.message',cursor:message.cursor,conversationId:message.conversationId,messageId:message.messageId,parentId:null,senderId:second,sourceDeviceId:message.sourceDeviceId});
  await new Promise(resolve=>setTimeout(resolve,30)); assert.equal(unrelatedMessages,0);
  recipient.close(); unrelated.close();
});
