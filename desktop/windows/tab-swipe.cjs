const path = require('node:path');

// AppKit owns finger contact. The receiving renderer owns hit testing, scroll boundaries
// and tab selection. Never deliver a release to a page opened midway through a gesture.
class TabSwipeInput {
  constructor({pauseMs, native}) {
    this.pauseMs = pauseMs;
    this.native = native;
    this.sessions = new WeakSet();
    this.contents = new Set();
  }
  registerSession(session) {
    if (this.sessions.has(session)) return;
    session.registerPreloadScript({type:'frame', filePath:path.join(__dirname,'tab-swipe-preload.cjs')});
    this.sessions.add(session);
  }
  attach(contents) {
    if (this.contents.has(contents)) return;
    this.contents.add(contents);
    const configure = () => contents.send('proteus:tab-swipe-pause',this.pauseMs);
    contents.on('dom-ready',configure);
    contents.once('destroyed',() => this.contents.delete(contents));
    if (contents.getURL()) configure();
  }
  setPause(ms) {
    this.pauseMs = ms;
    for (const contents of this.contents) {
      if (!contents.isDestroyed()) contents.send('proteus:tab-swipe-pause',ms);
    }
  }
  watchWindow(window, visiblePage) {
    this.attach(window.webContents);
    if (!this.native) return;
    let original = [];
    const targets = () => [window.webContents,visiblePage()].filter(wc => wc && !wc.isDestroyed());
    const send = (wc,phase,quietMs,beganAt) => {
      if (!wc.isDestroyed()) wc.send('proteus:tab-swipe-contact',{phase,quietMs,...(beganAt ? {beganAt} : {})});
    };
    function cancel() {
      for (const wc of original) send(wc,'cancel',0);
      original = [];
    }
    const onContact = (phase,quietMs,beganAt) => {
      if (window.isDestroyed() || !window.isFocused() || phase === 'cancel') { cancel(); return; }
      const current = targets();
      if (phase === 'begin') {
        cancel(); original = current;
        for (const wc of original) send(wc,'begin',0,beganAt);
      } else if (phase === 'end') {
        for (const wc of original) send(wc,current.includes(wc) ? 'end' : 'cancel',quietMs);
        original = [];
      }
    };
    let stop;
    try { stop = this.native.watch(window.getNativeWindowHandle(),onContact); }
    catch (error) { console.warn('Using wheel confirmation for this window.',error.message); return; }
    window.on('blur',cancel);
    window.once('closed',() => { original = []; stop(); });
  }
}

function macScrollContact(app) {
  if (process.platform !== 'darwin') return null;
  const file = app.isPackaged
    ? path.resolve(process.resourcesPath,'../Frameworks/ProteusScrollContact.node')
    : path.join(app.getAppPath(),'.runtime','native',process.arch,'ProteusScrollContact.node');
  try { return require(file); }
  catch (error) { console.warn('Native trackpad contact unavailable. Using wheel confirmation.',error.message); return null; }
}
module.exports = {TabSwipeInput, macScrollContact};
