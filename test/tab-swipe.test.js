import test from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import recognizer from '../desktop/windows/tab-swipe-preload.cjs';
import host from '../desktop/windows/tab-swipe.cjs';
import {SettingsStore} from '../src/services/settings/settings.js';
import {navigationPreferences, navigationTools} from '../src/services/settings/navigation.js';

function gesture(delay = 100) {
  let now = 5000, selected = 'first', scheduled, cue;
  const actions = [];
  const input = recognizer.createTabSwipe({
    selection:() => selected, available:() => true, pause:() => delay, clock:() => now,
    navigate:dir => actions.push(dir), draw:value => { cue = value; },
    later(fn,ms) { scheduled = {fn,at:now+ms}; return scheduled; },
    clearTimer(token) { if (token === scheduled) scheduled = undefined; }
  });
  return {input, actions, get cue() { return cue; },
    wait(ms) {
      const end = now+ms;
      while (scheduled && scheduled.at <= end) {
        const {fn,at} = scheduled; scheduled = undefined; now = at; fn();
      }
      now = end;
    },
    move:(dx,dy=0) => input.wheel(dx,dy,now),
    select(value) { selected = value; input.checkSelection(); }
  };
}

test('a real lift commits once at the configured duration in both directions', () => {
  for (const ms of [50,100,137,400]) for (const sign of [-1,1]) {
    const g = gesture(ms);
    g.input.boundary('begin'); g.move(139*sign); g.wait(ms);
    assert.equal(g.cue.stage,'pull');
    g.move(sign); g.wait(ms-1); assert.equal(g.cue.stage,'pause');
    g.wait(1); assert.equal(g.cue.stage,'lift'); assert.deepEqual(g.actions,[]);
    g.input.boundary('end',ms); g.input.boundary('end',ms);
    assert.deepEqual(g.actions,[sign < 0 ? 'back' : 'forward']);
    g.input.boundary('begin'); g.move(200*sign); g.wait(ms); g.input.boundary('end',ms);
    assert.equal(g.actions.length,1);
  }
});

test('quick contact release, delayed delivery, short travel and renewed motion keep the tab', () => {
  const scenarios = [
    g => { g.move(-140); g.wait(99); g.input.boundary('end',99); },
    g => { g.move(-150); g.wait(700); g.input.boundary('end',42); },
    g => { g.move(-139); g.wait(700); g.input.boundary('end',700); },
    g => { g.move(-150); g.wait(150); g.move(-4); g.wait(20); g.input.boundary('end',150); },
    g => { g.move(-150); g.move(2); g.move(1); g.wait(101); g.input.boundary('end',101); },
    g => { g.move(-150); g.move(1,8); g.wait(101); g.input.boundary('end',101); },
    g => { g.move(-150); g.wait(101); g.input.boundary('cancel'); g.input.boundary('end',101); },
    g => { g.move(-150); g.select('second'); g.select('first'); g.move(-180); g.wait(101); g.input.boundary('end',101); }
  ];
  for (const scenario of scenarios) {
    const g = gesture(); g.input.boundary('begin'); scenario(g);
    assert.deepEqual(g.actions,[]); assert.equal(g.input.pending(),false);
  }
});

test('a delayed native begin preserves its own first wheel event and discards an older attempt', () => {
  const g = gesture(); g.move(-140); g.wait(12);
  g.input.boundary('begin',0,5000); g.wait(100); g.input.boundary('end',112);
  assert.deepEqual(g.actions,['back']);
  const old = gesture(); old.move(-180); old.wait(200);
  old.input.boundary('begin',0,5200); old.wait(150); old.input.boundary('end',150);
  assert.deepEqual(old.actions,[]);
});

test('phase-less input accepts Enter during the visible confirmation, and inactivity never navigates', () => {
  const g = gesture();
  g.move(170); g.wait(99); assert.equal(g.input.enter(),false);
  g.move(170); g.wait(100); assert.equal(g.cue.stage,'nudge'); assert.deepEqual(g.actions,[]);
  g.wait(1500); assert.ok(!g.input.enter()); assert.deepEqual(g.actions,[]);
  g.move(170); g.wait(100); assert.equal(g.input.enter(),true);
  assert.deepEqual(g.actions,['forward']);
  g.wait(900); g.input.boundary('begin'); g.move(170); g.wait(100);
  assert.ok(!g.input.enter()); g.input.boundary('cancel'); assert.equal(g.actions.length,1);
});

test('a wheel-only trackpad or remote horizontal wheel can confirm without a keyboard in both directions', () => {
  for (const sign of [-1,1]) {
    const g = gesture();
    g.move(sign*120); g.move(sign*120); g.wait(98);
    g.move(sign*12); g.wait(99); assert.deepEqual(g.actions,[]);
    g.wait(1); g.move(sign*4); g.move(sign*120); assert.deepEqual(g.actions,[sign<0?'back':'forward']);
    const trackpad = gesture();
    trackpad.input.boundary('begin'); trackpad.move(sign*150); trackpad.wait(150);
    trackpad.move(sign*8); trackpad.input.boundary('end',0); assert.deepEqual(trackpad.actions,[]);
  }
});

test('each session installs once, saved pauses reach loaded views, and lifts stay with their original page', () => {
  class Contents extends EventEmitter {
    sent = [];
    send(...args) { this.sent.push(args); }
    getURL() { return ''; }
    isDestroyed() { return false; }
  }
  const shell = new Contents(), first = new Contents(), second = new Contents();
  const window = Object.assign(new EventEmitter(),{webContents:shell,isFocused:() => true,isDestroyed:() => false,getNativeWindowHandle:() => Buffer.alloc(8)});
  let current = first, contact, stopped = false, preloads = [];
  const input = new host.TabSwipeInput({pauseMs:100,native:{watch(_handle,fn) { contact = fn; return () => { stopped = true; }; }}});
  const session = {registerPreloadScript:value => preloads.push(value)};
  input.registerSession(session); input.registerSession(session);
  assert.equal(preloads.length,1); assert.equal(preloads[0].type,'frame');
  input.watchWindow(window,() => current); input.attach(first); input.attach(second); input.attach(first);
  first.emit('dom-ready'); assert.deepEqual(first.sent,[['proteus:tab-swipe-pause',100]]);
  input.setPause(210); assert.deepEqual(first.sent.at(-1),['proteus:tab-swipe-pause',210]);
  contact('begin'); current = second; contact('end',300);
  assert.equal(first.sent.at(-1)[1].phase,'cancel'); assert.equal(second.sent.at(-1)[1],210);
  contact('begin'); window.emit('blur'); contact('end',300); assert.equal(second.sent.at(-1)[1].phase,'cancel');
  contact('begin'); contact('end',212); assert.deepEqual(second.sent.at(-1)[1],{phase:'end',quietMs:212});
  second.emit('destroyed'); input.setPause(300); assert.equal(second.sent.at(-1)[1].phase,'end');
  first.emit('dom-ready'); assert.deepEqual(first.sent.at(-1),['proteus:tab-swipe-pause',300]);
  window.emit('closed'); assert.equal(stopped,true);
});

test('Engine Room and the agent tool share a bounded, revision-checked owner preference', async t => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(),'proteus-navigation-'));
  t.after(() => fs.rmSync(home,{recursive:true,force:true}));
  const store = new SettingsStore(home,home);
  const initial = store.get();
  store.save({...initial,preferences:{clickedLinks:'in-app'}},initial.revision);
  const updates = []; store.on('tab-swipe-pause',ms => updates.push(ms));
  const [tool] = navigationTools(request => navigationPreferences(store,request));
  const get = () => navigationPreferences(store,{action:'get'});
  const set = (value,revision=get().revision) => tool.handler({action:'set',tabSwipePauseMs:value,expectedRevision:revision});
  const legacy = JSON.parse(await tool.handler({action:'get'}));
  assert.equal(legacy.tabSwipePauseMs,100); assert.equal(legacy.minMs,50); assert.equal(legacy.maxMs,400);
  for (const invalid of [undefined,null,'100',NaN,49,401,50.5]) await assert.rejects(set(invalid),/whole number/);
  assert.deepEqual(updates,[]);
  for (const value of [50,137,400,400]) assert.equal(JSON.parse(await set(value)).tabSwipePauseMs,value);
  await assert.rejects(set(220,legacy.revision),/changed outside/);
  await assert.rejects(tool.handler({action:'set',tabSwipePauseMs:100}),/changed outside/);
  assert.deepEqual(updates,[50,137,400]);
  assert.deepEqual(new SettingsStore(home,home).get().preferences,{clickedLinks:'in-app',tabSwipePauseMs:400});
  const saved = store.get();
  assert.throws(() => store.save({...saved,preferences:{tabSwipePauseMs:0}},saved.revision),/whole number/);
});
