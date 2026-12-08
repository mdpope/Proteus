import assert from 'node:assert/strict';
import {test} from 'node:test';
import {randomUUID} from 'node:crypto';
import {ScreenshotShare} from '../desktop/features/screenshot-share/bridge.cjs';
import {installMacRegionCapture,offerScreenRecordingSettings,screenRecordingReset} from '../desktop/features/screenshot-share/mac-capture.cjs';

export const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jC1YAAAAASUVORK5CYII=', 'base64');

test('a first denied capture offers native keyboard actions and cancellation leaves System Settings closed', async () => {
  const urls=[],prompts=[];
  let response=1;
  const parent={};
  const dialog={async showMessageBox(window,options){assert.equal(window,parent);prompts.push(options);return {response};}};
  const shell={async openExternal(url){urls.push(url);}};
  const capture=installMacRegionCapture({registerShortcut:false,systemPreferences:{getMediaAccessStatus:()=> 'not-determined'},
    receive:()=>assert.fail('A denied capture cannot receive an image'),report:()=>assert.fail('A working dialog does not fall back to a toast'),
    requestPermission:()=>offerScreenRecordingSettings({dialog,shell,parent})});
  await Promise.all([capture.capture(),capture.capture()]);
  assert.equal(prompts.length,1);
  assert.equal(prompts[0].buttons[prompts[0].defaultId],'Open System Settings');
  assert.equal(prompts[0].buttons[prompts[0].cancelId],'Not Now');
  assert.match(prompts[0].detail,/already shows as enabled, remove that entry and add the installed Proteus app again/);
  assert.deepEqual(urls,[]);
  response=0;
  await capture.capture();
  assert.deepEqual(urls,['x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture']);
});

test('a not-determined capture asks macOS to register this signed build before guiding the user', async () => {
  const order=[],urls=[];
  const dialog={async showMessageBox(options){order.push('dialog');assert.match(options.detail,/now lists Proteus/);return {response:options.cancelId};}};
  await offerScreenRecordingSettings({dialog,shell:{openExternal:async url=>urls.push(url)},status:'not-determined',requestAccess:async()=>{order.push('request');}});
  assert.deepEqual(order,['request','dialog']);
  assert.deepEqual(urls,[]);
});

test('a stale Screen Recording entry can be reset for only the Proteus bundle, then requested again', async () => {
  const calls=[],urls=[];let relaunched=0;
  const reset=screenRecordingReset('org.proteusapp.proteus.desktop',async(file,args)=>{calls.push([file,...args]);});
  assert.equal(screenRecordingReset('bad id; rm -rf'),null);
  const dialog={async showMessageBox(options){
    assert.deepEqual(options.buttons,['Open System Settings','Reset Proteus Access','Quit and Reopen','Not Now']);
    assert.equal(options.cancelId,3);
    return {response:1};
  }};
  await offerScreenRecordingSettings({dialog,shell:{openExternal:async url=>urls.push(url)},status:'denied',resetAccess:reset,requestAccess:async()=>calls.push(['request']),relaunch:()=>relaunched++});
  assert.deepEqual(calls,[['/usr/bin/tccutil','reset','ScreenCapture','org.proteusapp.proteus.desktop'],['request']]);
  assert.deepEqual(urls,['x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture']);
  assert.equal(relaunched,0);
});

test('Mac Share receives without a chat, deduplicates replay, keeps original bytes and rejects browser access', async () => {
  const updates = [];
  const share = new ScreenshotShare({thumbnail:()=> 'data:image/png;base64,'+png.toString('base64'),onChange:(items,received)=>updates.push({items,received})});
  const {version,port,token} = await share.start();
  const endpoint='http://127.0.0.1:'+port+'/screenshot';
  const authorization = 'Bearer '+token;
  const send=(id=randomUUID(),extra={},body=png)=>fetch(endpoint,{method:'POST',headers:{authorization,'x-proteus-screenshot':id,'content-type':'image/png',...extra},body});
  const id=randomUUID();
  try {
    assert.equal(version,2);
    assert.equal((await send(id,{authorization:''})).status,403);
    assert.equal((await send(id,{origin:'http://localhost'})).status,403);
    assert.equal((await send(id,{},Buffer.alloc(16))).status,422);
    assert.deepEqual(share.list(),[]);
    assert.deepEqual(await (await send(id)).json(),{received:true});
    assert.deepEqual(await (await send(id)).json(),{received:true});
    assert.equal(updates.length,1);
    assert.equal(updates[0].received,true);
    assert.equal(share.list()[0].id,id);
    assert.deepEqual(share.get(id).bytes,png);
    share.remove(id);
    assert.deepEqual(await (await send(id)).json(),{received:true});
    assert.deepEqual(share.list(),[]);
    assert.throws(()=>share.get(id),/no longer/);
    assert.equal(updates.at(-1).received,false);
  } finally { share.close(); }
});
