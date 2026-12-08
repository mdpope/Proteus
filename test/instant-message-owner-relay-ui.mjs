// Disposable Electron owner, local TLS proxy and real relay. No Life account or live app data.
import assert from 'node:assert/strict';import fs from 'node:fs';import path from 'node:path';import https from 'node:https';import net from 'node:net';
import {execFileSync} from 'node:child_process';import {createHmac,randomBytes,randomUUID} from 'node:crypto';
import {_electron} from 'playwright';import {startRelay} from '../relay/server.js';import {sidebarFixture} from './preview-sidebar-fixture.mjs';
const fixture=await sidebarFixture(),secret=randomBytes(32).toString('hex'),account='a'.repeat(64),sender='b'.repeat(64),relay=await startRelay({port:0,token:randomBytes(32).toString('hex'),instantMessageSecret:secret});
const key=path.join(fixture.temporary,'test-key.pem'),cert=path.join(fixture.temporary,'test-cert.pem');
execFileSync('openssl',['req','-x509','-newkey','rsa:2048','-nodes','-keyout',key,'-out',cert,'-days','1','-subj','/CN=localhost'],{stdio:'ignore'});
const server=https.createServer({key:fs.readFileSync(key),cert:fs.readFileSync(cert)});
server.on('upgrade',(request,client,head)=>{const upstream=net.connect(relay.port,'127.0.0.1',()=>{const lines=[`${request.method} ${request.url} HTTP/${request.httpVersion}`];for(let i=0;i<request.rawHeaders.length;i+=2)lines.push(request.rawHeaders[i]+': '+request.rawHeaders[i+1]);upstream.write(lines.join('\r\n')+'\r\n\r\n');if(head.length)upstream.write(head);client.pipe(upstream).pipe(client);});upstream.on('error',()=>client.destroy());client.on('error',()=>upstream.destroy());});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));let app;
try{
 app=await _electron.launch({args:['.','--use-mock-keychain','--user-data-dir='+fixture.locations.userData],env:{...process.env,PROTEUS_DESKTOP_PREVIEW:'1',PROTEUS_PREVIEW_HOME:fixture.locations.root,PROTEUS_HOME:fixture.locations.home,CODEX_HOME:fixture.auth,PORT:'0',NODE_TLS_REJECT_UNAUTHORIZED:'0'}});
 const page=await app.firstWindow();await page.locator('#topbar-home').waitFor();
 const payload=Buffer.from(JSON.stringify({sub:account,aud:'proteus-im',exp:Math.floor(Date.now()/1000)+60})).toString('base64url'),ticket=payload+'.'+createHmac('sha256',Buffer.from(secret,'hex')).update(payload).digest('base64url');
 await app.evaluate(({app},{account,ticket,port})=>{const service=process.mainModule.require(app.getAppPath()+'/desktop/main.cjs').getService();service.life.api.identity=()=>({accountId:account,workspaceId:'synthetic',origin:'https://synthetic.invalid',sessionId:'test'});service.life.api.instantMessages=async command=>{if(command!=='relay.ticket')throw Error('Unexpected request');return {url:`wss://127.0.0.1:${port}/im/socket`,ticket};};},{account,ticket,port:server.address().port});
 const channelId=randomUUID();await page.evaluate(async id=>{window.fixtureRelay=[];window.fixtureRelayUnsubscribe=window.desktop.onInstantMessageRelay(row=>window.fixtureRelay.push(row));await window.desktop.instantMessageRelay({action:'start',channelId:id});},channelId);
 await page.waitForFunction(id=>window.fixtureRelay.some(row=>row.channelId===id&&row.event?.type==='ready'),channelId,{timeout:20000});
 const message={type:'im.message',recipientId:account,cursor:'1',conversationId:randomUUID(),messageId:randomUUID(),parentId:null,senderId:sender,sourceDeviceId:randomUUID()};
 const response=await fetch(`http://127.0.0.1:${relay.port}/im/publish`,{method:'POST',headers:{authorization:`Bearer ${secret}`},body:JSON.stringify(message)});assert.equal(response.status,204);
 await page.waitForFunction(id=>window.fixtureRelay.some(row=>row.event?.messageId===id),message.messageId,{timeout:10000});
 const received=await page.evaluate(()=>window.fixtureRelay);assert.doesNotMatch(JSON.stringify(received),new RegExp(ticket));
 await page.evaluate(async id=>{await window.desktop.instantMessageRelay({action:'stop',channelId:id});window.fixtureRelayUnsubscribe();},channelId);
 await page.evaluate(async account=>{const {startDesktopInstantMessageDelivery}=await import('/features/instant-messages/desktop-delivery.js');window.fixtureFeed=[];window.fixtureDeliveryEvents=[];window.fixtureAdapterReady=false;window.fixtureAdapterObserver=window.desktop.onInstantMessageRelay(row=>{if(row.event?.type==='ready')window.fixtureAdapterReady=true;});window.addEventListener('proteus-im-delivery',event=>window.fixtureDeliveryEvents.push(event.detail));window.fixtureDelivery=startDesktopInstantMessageDelivery({accountId:account,request:async(command,input)=>command==='settings.read'?{enabled:true,available:true}:command==='events.list'?{items:window.fixtureFeed.filter(row=>Number(row.cursor)>Number(input.after))}:{}});},account);
 await page.waitForFunction(()=>window.fixtureAdapterReady,null,{timeout:10000});
 const next={...message,cursor:'2',messageId:randomUUID()};await page.evaluate(row=>window.fixtureFeed.push(row),next);
 assert.equal((await fetch(`http://127.0.0.1:${relay.port}/im/publish`,{method:'POST',headers:{authorization:`Bearer ${secret}`},body:JSON.stringify(next)})).status,204);
 await page.waitForFunction(id=>window.fixtureDeliveryEvents.some(row=>row.messageId===id),next.messageId,{timeout:10000});
 await page.evaluate(()=>{window.fixtureDelivery.stop();window.fixtureAdapterObserver();});
 console.log('PASS desktop owner authenticates real relay and forwards opaque events');
}finally{if(app)await app.close();server.closeAllConnections?.();await new Promise(resolve=>server.close(resolve));await relay.close();await fixture.cleanup();}
