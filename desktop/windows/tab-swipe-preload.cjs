// A single isolated-world recognizer runs in app tabs and top-level website pages.
// DOM wheel events establish distance and scroll boundaries. Silence only changes
// the cue. A lift, a deliberate continuation after pausing, or Enter confirms.
function createTabSwipe({selection, available, navigate, draw, pause, clock, later, clearTimer}) {
  let attempt = null, timer, contact = false, blocked = false, cooldown = 0;
  const threshold = 140;
  const clear = () => {
    clearTimer(timer);
    if (attempt) draw(null);
    attempt = null;
  };
  function cancel() { clear(); blocked = contact; }
  function valid() {
    return attempt && selection() === attempt.origin && available(attempt.direction);
  }
  function feedback() {
    if (!valid()) { cancel(); return; }
    const ready = attempt.amount >= threshold && clock() - attempt.lastMotion >= pause();
    draw({direction:attempt.direction, progress:Math.min(1,attempt.amount / threshold),
      stage:attempt.amount < threshold ? 'pull' : !ready ? 'pause' : contact ? 'lift' : 'nudge'});
  }
  function updateTimer() {
    clearTimer(timer);
    if (attempt.amount < threshold) {
      if (!contact) timer = later(clear,150);
      return;
    }
    const due = attempt.lastMotion + pause();
    const showReady = () => {
      if (!attempt) return;
      // Timers can fire at a fractional millisecond before the requested deadline.
      if (clock() < due) { timer = later(showReady,Math.ceil(due-clock())); return; }
      feedback();
      if (!contact && attempt) timer = later(clear,1400);
    };
    timer = later(showReady,Math.max(0,Math.ceil(due-clock())));
  }
  function wheel(dx, dy, at) {
    if (clock() < cooldown || blocked || (!dx && !dy)) return false;
    if (Math.abs(dx) < Math.abs(dy) * 1.5) {
      if (attempt && Math.abs(dy) >= 3) cancel();
      return false;
    }
    if (attempt && !valid()) { cancel(); return false; }
    if (!attempt) {
      const direction = dx < 0 ? 'back' : 'forward';
      if (Math.abs(dx) < 3 || !available(direction)) return false;
      attempt = {origin:selection(),direction,amount:0,startedAt:at,lastMotion:at,jitter:0,reverse:0};
    }
    const step = attempt.direction === 'back' ? -dx : dx;
    attempt.reverse = step < 0 ? attempt.reverse - step : 0;
    if (attempt.reverse >= 3) { cancel(); return false; }
    const wasArmed = attempt.amount >= threshold;
    // Windows, Linux and remote input bridges can deliver wheel packets without
    // contact phases. A fresh same-direction nudge is the user's confirmation.
    const quietMs = at-attempt.lastMotion;
    if (!contact && wasArmed && step >= 3 && quietMs >= pause() && quietMs <= pause()+1400) {
      return confirm(quietMs);
    }
    attempt.amount += step;
    attempt.jitter += Math.abs(dx) + Math.abs(dy);
    if (!wasArmed || attempt.jitter >= 3) { attempt.lastMotion = at; attempt.jitter = 0; }
    feedback();
    if (attempt) updateTimer();
    return true;
  }
  function confirm(quietMs) {
    const accepted = valid() && attempt.amount >= threshold && quietMs >= pause() && clock()-attempt.lastMotion >= pause();
    const direction = attempt?.direction;
    clear();
    if (accepted) { cooldown = clock()+900; navigate(direction); }
    return Boolean(accepted);
  }
  return {
    wheel, cancel,
    pending:() => Boolean(attempt),
    checkSelection:() => { if (attempt && !valid()) cancel(); },
    suppress:() => { cancel(); cooldown = clock()+900; },
    boundary(phase, quietMs, beganAt) {
      if (phase === 'begin') {
        const sameInput = !contact && valid() && Number.isFinite(beganAt) && attempt.startedAt >= beganAt-2;
        if (!sameInput) clear();
        contact = true; blocked = false;
        if (sameInput) { feedback(); updateTimer(); }
        return;
      }
      if (phase === 'end' && contact && !blocked) confirm(quietMs);
      else clear();
      contact = false; blocked = false;
    },
    enter() {
      return !contact && !blocked && attempt && confirm(clock()-attempt.lastMotion);
    }
  };
}

function canScroll(elements, dx) {
  return elements.some(el => {
    const max = el.scrollWidth-el.clientWidth;
    if (max <= 1) return false;
    const style = getComputedStyle(el);
    if (el !== document.scrollingElement && !/auto|scroll|overlay/.test(style.overflowX)) return false;
    return style.direction === 'rtl' ? (dx < 0 ? el.scrollLeft > -max+1 : el.scrollLeft < -1)
      : (dx < 0 ? el.scrollLeft > 1 : el.scrollLeft < max-1);
  });
}

function swipeCue(shell, label) {
  let host, bubble, ring, arrow, caption, frame, pending;
  function paint() {
    frame = null;
    if (!host) {
      host = document.createElement('div');
      host.setAttribute('aria-hidden','true');
      host.style.cssText = 'all:initial;position:fixed;top:45%;z-index:2147483647;pointer-events:none;';
      const shadow = host.attachShadow({mode:'closed'});
      bubble = document.createElement('div');
      bubble.style.cssText = 'display:flex;align-items:center;gap:8px;border-radius:24px;padding:5px 12px 5px 5px;background:var(--panel,#25342b);color:var(--ink,#eff5eb);border:1px solid var(--line,#526255);box-shadow:0 2px 14px #0005;font:600 13px system-ui;white-space:nowrap;';
      ring = document.createElement('span');
      ring.style.cssText = 'display:grid;place-items:center;border-radius:50%;width:32px;height:32px;';
      arrow = document.createElement('span');
      arrow.style.cssText = 'display:grid;place-items:center;border-radius:50%;width:26px;height:26px;background:var(--panel,#25342b);font-size:18px;';
      caption = document.createElement('span'); ring.append(arrow); bubble.append(ring,caption); shadow.append(bubble);
      document.documentElement.append(host);
    }
    const {direction,progress,stage} = pending;
    const back = direction === 'back';
    host.style.left = back ? ((shell ? document.querySelector('#main')?.getBoundingClientRect().left || 0 : 0)+12)+'px' : 'auto';
    host.style.right = back ? 'auto' : '12px';
    arrow.textContent = back ? '←' : '→';
    ring.style.background = 'conic-gradient(var(--accent,#bfe4a8) '+(progress*100)+'%,var(--line,#526255) 0)';
    caption.textContent = ({pull:'Pull for ',pause:'Pause for ',lift:'Lift for ',nudge:'Nudge for '})[stage]+label(direction);
  }
  return state => {
    if (!state) { cancelAnimationFrame(frame); frame = null; host?.remove(); host = null; return; }
    pending = state;
    if (!frame) frame = requestAnimationFrame(paint);
  };
}

function installSwipe({ipcRenderer, shell, selection, available, navigate, label, pause}) {
  const editable = 'input,textarea,select,[contenteditable]:not([contenteditable="false"]),[role="textbox"],.terminal-canvas,.terminal-host';
  const allowed = () => !document.hidden && !document.fullscreenElement && !document.querySelector('dialog[open]') && (window.visualViewport?.scale || 1) <= 1.01;
  const input = createTabSwipe({selection, available:dir => allowed() && available(dir), navigate,
    draw:swipeCue(shell,label), pause, clock:() => performance.now(), later:setTimeout, clearTimer:clearTimeout});
  const modified = e => e.ctrlKey || e.shiftKey || e.altKey || e.metaKey;
  window.addEventListener('wheel',e => {
    if (!e.isTrusted || !pause()) return;
    if (e.momentum || modified(e)) { input.cancel(); return; }
    if (!input.pending() && (!e.deltaX || Math.abs(e.deltaX) < Math.abs(e.deltaY)*1.5)) return;
    const elements = e.composedPath().filter(el => el instanceof Element);
    if (!allowed() || elements.some(el => el.matches(editable)) || (shell && !elements.some(el => el.id === 'main')) ||
        (e.deltaX && canScroll(elements,e.deltaX))) { if (input.pending()) input.cancel(); return; }
    const line = e.deltaMode === 1 ? parseFloat(getComputedStyle(elements[0] || document.documentElement).lineHeight) || 16 : 1;
    const dx = e.deltaX * (e.deltaMode === 2 ? window.innerWidth : line);
    const dy = e.deltaY * (e.deltaMode === 2 ? window.innerHeight : line);
    if (input.wheel(dx,dy,e.timeStamp) && shell && e.cancelable) e.preventDefault();
  }, {capture:true,passive:!shell});
  window.addEventListener('keydown',e => {
    if (!e.isTrusted || !input.pending()) return;
    if (e.key === 'Enter' && !e.repeat && !modified(e) && !e.composedPath().some(el => el instanceof Element &&
        el.matches(editable+',button,a[href],summary,[role="button"]')) && input.enter()) {
      e.preventDefault(); e.stopImmediatePropagation();
    } else input.cancel();
  },true);
  window.addEventListener('pointerdown',input.cancel,true);
  for (const name of ['blur','pagehide']) window.addEventListener(name,input.cancel);
  document.addEventListener('visibilitychange',() => { if (document.hidden) input.cancel(); });
  ipcRenderer.on('proteus:tab-swipe-contact',(_e,{phase,quietMs,beganAt}) => input.boundary(phase,quietMs,beganAt-performance.timeOrigin));
  ipcRenderer.on('proteus:gesture-reset',input.suppress);
  ipcRenderer.on('proteus:pinch-boundary',input.cancel);
  return input;
}

if (process.isMainFrame) {
  const {contextBridge,ipcRenderer} = require('electron');
  let pauseMs, input;
  const pause = () => pauseMs;
  ipcRenderer.on('proteus:tab-swipe-pause',(_e,ms) => {
    if (ms !== pauseMs) { input?.cancel(); pauseMs = ms; }
  });
  if (process.argv.some(arg => arg.startsWith('--proteus-window-id='))) {
    contextBridge.exposeInMainWorld('proteusTabSwipe',{
      install(handlers) {
        input ??= installSwipe({...handlers,shell:true,ipcRenderer,pause});
        return {suppress:input.suppress,checkSelection:input.checkSelection};
      }
    });
  } else {
    // Only managed website views receive history. Extension popups and subframes
    // share the partition but have no application navigation or exposed page API.
    let history = {};
    ipcRenderer.on('proteus:browser-history',(_e,value) => {
      history = value;
      input ??= installSwipe({shell:false,ipcRenderer,pause,selection:() => location.href,
        available:dir => dir === 'back' || history.forward || history.reopen,
        label:dir => dir === 'back' ? (history.back ? 'Back' : 'Close tab') : (history.forward ? 'Forward' : 'Reopen tab'),
        navigate:dir => ipcRenderer.send('proteus:browser-gesture',dir)});
    });
    ipcRenderer.on('proteus:swipe-reopen',(_e,enabled) => { history.reopen = enabled === true; });
  }
} else if (typeof module !== 'undefined') module.exports = {createTabSwipe};
