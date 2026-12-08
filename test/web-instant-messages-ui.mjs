// Run against built Vite assets, real browser sessions, and an isolated Life database.
import assert from 'node:assert/strict';
import {execFileSync, spawn} from 'node:child_process';
import {createHash, randomBytes, X509Certificate} from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import tls from 'node:tls';
import os from 'node:os';
import path from 'node:path';
import {chromium} from 'playwright';
import {startRelay} from '../relay/server.js';

const web = path.resolve(import.meta.dirname, '../web');
const home = fs.mkdtempSync(path.join(os.tmpdir(), 'proteus-im-web-'));
const storage = path.join(home, 'storage');
const db = path.join(home, 'fixture.sqlite');
const keyring = path.join(home, 'keyring.json');
let server, browser, relay, tlsProxy;
const proxyConnections = new Set();
try {
    for (const dir of ['framework/sessions','framework/cache/data','framework/views','logs']) {
        fs.mkdirSync(path.join(storage, dir), {recursive:true});
    }
    fs.writeFileSync(db, '', {mode:0o600});
    fs.writeFileSync(keyring, JSON.stringify({active:'test',keys:{test:randomBytes(32).toString('base64')}}), {mode:0o600});
    const socket = net.createServer();
    await new Promise(resolve => socket.listen(0, '127.0.0.1', resolve));
    const port = socket.address().port;
    await new Promise(resolve => socket.close(resolve));
    const origin = 'http://127.0.0.1:' + port;
    const relaySecret = randomBytes(32).toString('hex');
    relay = await startRelay({port:0, token:randomBytes(32).toString('hex'), instantMessageSecret:relaySecret, allowedClientOrigins:[origin]});
    const certificate = path.join(home,'fixture.cert'), privateKey = path.join(home,'fixture.key');
    const certConfig = path.join(home,'fixture.cnf');
    fs.writeFileSync(certConfig,'[req]\ndistinguished_name=dn\nx509_extensions=testcert\nprompt=no\n[dn]\nCN=localhost\n[testcert]\nsubjectAltName=IP:127.0.0.1,DNS:localhost\nbasicConstraints=critical,CA:TRUE\n');
    execFileSync('openssl',['req','-x509','-newkey','rsa:2048','-config',certConfig,'-nodes','-days','1','-keyout',privateKey,'-out',certificate],{stdio:'pipe'});
    const cert = fs.readFileSync(certificate);
    const pin = createHash('sha256').update(new X509Certificate(cert).publicKey.export({format:'der',type:'spki'})).digest('base64');
    tlsProxy = tls.createServer({key:fs.readFileSync(privateKey),cert}, socket => {
        const backend = net.connect(relay.port,'127.0.0.1');
        proxyConnections.add(socket);
        socket.on('close',()=>{backend.destroy();proxyConnections.delete(socket);});
        backend.on('error',()=>socket.destroy());
        socket.on('error',()=>backend.destroy());
        socket.pipe(backend).pipe(socket);
    });
    await new Promise(resolve => tlsProxy.listen(0,'127.0.0.1',resolve));
    const env = {...process.env, APP_ENV:'testing', APP_DEBUG:'false', APP_URL:origin,
        APP_KEY:'base64:'+randomBytes(32).toString('base64'), DB_CONNECTION:'sqlite', DB_DATABASE:db, DB_URL:'',
        LARAVEL_STORAGE_PATH:storage, SESSION_DRIVER:'file', CACHE_STORE:'array', QUEUE_CONNECTION:'sync', MAIL_MAILER:'array',
        IM_SERVICE_ENABLED:'true', IM_KEY_PROVIDER:'keyring', IM_KEYRING_PATH:keyring, IM_RELAY_SECRET:relaySecret,
        IM_RELAY_URL:'wss://127.0.0.1:'+tlsProxy.address().port};
    execFileSync('php', ['artisan','migrate','--force','--no-interaction'], {cwd:web,env,stdio:'pipe'});
    const seed = String.raw`require 'vendor/autoload.php'; $app=require 'bootstrap/app.php'; $app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
        foreach (['sender','recipient'] as $name) {
            $workspace=App\Models\Workspace::factory()->create();
            $user=App\Models\User::factory()->create(['name'=>$name,'email'=>$name.'@example.test','password'=>'Synthetic-passphrase1!',
                'current_workspace_id'=>$workspace->id,'two_factor_confirmed_at'=>now(),'two_factor_secret'=>encrypt('JBSWY3DPEHPK3PXP'),
                'two_factor_recovery_codes'=>encrypt(json_encode(['first-fixture-code','second-fixture-code']))]);
            App\Models\Membership::create(['workspace_id'=>$workspace->id,'user_id'=>$user->id,'role'=>'owner']);
        }`;
    execFileSync('php', ['-r',seed], {cwd:web,env,stdio:'pipe'});
    server = spawn('php', ['-d','curl.cainfo='+certificate,'-d','openssl.cafile='+certificate,'-S','127.0.0.1:'+port,'-t','.',path.join(web,'vendor/laravel/framework/src/Illuminate/Foundation/resources/server.php')], {cwd:path.join(web,'public'),env,stdio:'ignore'});
    for (let i=0; i<100; i++) {
        if (await fetch(origin+'/up').then(r=>r.ok).catch(()=>false)) break;
        await new Promise(resolve=>setTimeout(resolve,50));
    }
    browser = await chromium.launch({args:['--ignore-certificate-errors-spki-list='+pin]});
    const errors=[];
    async function login(name, code='first-fixture-code') {
        const page = await browser.newPage();
        page.setDefaultTimeout(15000);
        page.on('pageerror',error=>errors.push(error.message));
        await page.goto(origin+'/life/features');
        await page.getByLabel('Email',{exact:true}).fill(name+'@example.test');
        await page.getByLabel('Password',{exact:true}).fill('Synthetic-passphrase1!');
        await page.getByRole('button',{name:'Continue with password'}).click();
        await page.getByText('Use a recovery code',{exact:true}).click();
        await page.getByLabel('Recovery code',{exact:true}).fill(code);
        await page.getByRole('button',{name:'Verify and sign in'}).click();
        await page.locator('#shell-tabs').waitFor({state:'attached'});
        await page.goto(origin+'/life/features');
        return page;
    }
    const sender = await login('sender'), recipient = await login('recipient');
    for (const page of [sender,recipient]) {
        assert.equal(await page.locator('[data-shell-nav="instant-messages"]').count(),0);
        await page.getByRole('checkbox',{name:'Instant Messages'}).check();
        await page.locator('[data-shell-nav="instant-messages"]').click();
    }
    await sender.getByLabel('Invite a friend by email').fill('recipient@example.test');
    await sender.getByRole('button',{name:'Send invitation'}).click();
    await sender.getByText('If the address is eligible', {exact:false}).waitFor();
    await recipient.getByLabel('Refresh inbox').click();
    await recipient.locator('[data-accept-friend]').click();
    await recipient.locator('[data-direct]').waitFor();
    await sender.getByLabel('Refresh inbox').click();
    await sender.locator('[data-direct]').click();
    await recipient.evaluate(()=>{ window.receivedIM=[]; window.addEventListener('proteus-im-delivery',event=>window.receivedIM.push(event.detail)); });
    await sender.getByLabel('Message',{exact:true}).fill('Synthetic end-to-end message');
    await sender.getByRole('button',{name:'Send message',exact:true}).click();
    await sender.getByText('Synthetic end-to-end message',{exact:true}).waitFor();
    await recipient.waitForFunction(()=>window.receivedIM.some(event=>event.conversationId && event.messageId));
    assert.equal(await recipient.evaluate(()=>window.receivedIM.length),1);
    const event=await recipient.evaluate(()=>window.receivedIM[0]);
    const target=new URL('/remote',recipient.url());
    target.search=new URLSearchParams({view:'instant-messages',account:event.accountId,conversation:event.conversationId,message:event.messageId});
    await recipient.goto(target.href);
    await recipient.getByText('Synthetic end-to-end message',{exact:true}).waitFor();
    await recipient.close();
    const fresh=await login('recipient','second-fixture-code');
    await fresh.locator('#shell-add-menu summary').click();
    await fresh.locator('[data-shell-create="instant-messages"]').click();
    await fresh.locator('[data-open]').click();
    await fresh.getByText('Synthetic end-to-end message',{exact:true}).waitFor();
    assert.equal(await fresh.locator('#shell-tabs .selected a').textContent(),'Instant Messages');
    await fresh.reload();
    await fresh.getByText('Synthetic end-to-end message',{exact:true}).waitFor();
    await sender.locator('[data-upload-input]').setInputFiles({name:'fixture.md',mimeType:'text/markdown',buffer:Buffer.from('**Synthetic attachment**')});
    await sender.locator('[data-preview-file]').filter({hasText:'fixture.md'}).waitFor();
    await sender.getByRole('button',{name:'Send message',exact:true}).click();
    const attachment=fresh.locator('.im-sent-file').filter({hasText:'fixture.md'});
    await attachment.getByText('30 days remaining').waitFor();
    await attachment.locator('[data-inline] strong').filter({hasText:'Synthetic attachment'}).waitFor();
    if (process.env.PROTEUS_IM_PROFILE_IDLE === '1') {
        const session=await fresh.context().newCDPSession(fresh);
        await session.send('Performance.enable');
        const metrics=async()=>Object.fromEntries((await session.send('Performance.getMetrics')).metrics.map(({name,value})=>[name,value]));
        let requests=0;
        const countRequest=()=>{requests++;};
        fresh.on('request',countRequest);
        const before=await metrics();
        await new Promise(resolve=>setTimeout(resolve,20000));
        const after=await metrics();
        const elapsed=after.Timestamp-before.Timestamp;
        console.log(JSON.stringify({fixture:'open-idle-web-conversation',seconds:elapsed,
            rendererTaskMilliseconds:Math.round((after.TaskDuration-before.TaskDuration)*1000),
            scriptMilliseconds:Math.round((after.ScriptDuration-before.ScriptDuration)*1000),
            heapChangeBytes:after.JSHeapUsedSize-before.JSHeapUsedSize,requests}));
        fresh.off('request',countRequest);
        await session.detach();
    }
    assert.deepEqual(errors,[]);
    console.log('PASS: two browser sign-ins, invitation, direct send, TLS relay delivery, notification deep link, history after fresh sign-in, and an inline Markdown upload with 30-day expiry.');
} finally {
    await browser?.close();
    for (const socket of proxyConnections) socket.destroy();
    if (tlsProxy?.listening) await new Promise(resolve=>tlsProxy.close(resolve));
    if (relay) await relay.close();
    if (server && server.exitCode === null) {
        const stopped = new Promise(resolve=>server.once('close',resolve));
        server.kill(); await stopped;
    }
    fs.rmSync(home,{recursive:true,force:true});
}
