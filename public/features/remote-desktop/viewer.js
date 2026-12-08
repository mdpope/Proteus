// Installed in the private viewer. MeshCentral retains all input and session checks.
// Layout dimensions, including the pan offset, are part of its mouse coordinate mapping.
export function installRemoteDesktopViewer(origin, path = '/sharing', root = document, disconnect, palette = {}, {reconnectSession, setFullScreen, mobile = false, toolbarCollapsed} = {}) {
  if (window !== window.top || location.origin !== origin || location.pathname !== path) return;
  const viewport = root.querySelector('#DeskParent');
  const monitors = root.querySelector('#termdisplays');
  if (!viewport?.querySelector('canvas#Desk') || !monitors || root.querySelector('#proteus-desktop-controls')) return;
  const touchInput = mobile || navigator.maxTouchPoints > 0;
  if (mobile) {
    const pageViewport = document.querySelector('meta[name="viewport"]') || document.createElement('meta');
    pageViewport.name = 'viewport';
    pageViewport.content = 'width=device-width, initial-scale=1, minimum-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover';
    if (!pageViewport.isConnected) document.head.append(pageViewport);
    document.documentElement.style.webkitTextSizeAdjust = '100%';
  }
  if (touchInput) viewport.style.touchAction = 'none';

  const fallback = {panel:'#243128', text:'#edf2ec', border:'#3d4b40', accent:'#c2e8a0', control:'#2e3c31', hover:'#3b4c3e'};
  const color = key => /^#[0-9a-f]{6}$/i.test(palette[key] || '') ? palette[key] : fallback[key];
  const stage = viewport.parentElement;
  const lifetime = new AbortController(), signal = lifetime.signal;
  const toolbar = document.createElement('div');
  toolbar.id = 'proteus-desktop-controls';
  toolbar.setAttribute('role', 'toolbar');
  toolbar.setAttribute('aria-label', 'Remote Desktop controls');
  const compactControlHeight = matchMedia('(pointer: coarse)').matches ? 28 : 22;
  toolbar.style.cssText = 'position:absolute;z-index:3;inset:0 0 auto;display:flex;align-items:center;gap:3px;padding:2px 4px;font:12px system-ui;touch-action:manipulation';
  toolbar.style.backgroundColor = color('panel');
  toolbar.style.color = color('accent');
  function control(tag, label) {
    const item = document.createElement(tag);
    item.setAttribute('aria-label', label);
    item.title = label;
    item.style.cssText = 'box-sizing:border-box;margin:0;min-width:0;border:1px solid;border-radius:4px;font:inherit;padding:0 5px;white-space:nowrap;flex:0 0 auto';
    item.style.borderColor = color('border');
    item.style.backgroundColor = color('control');
    item.style.color = color('accent');
    item.style.height = compactControlHeight + 'px';
    toolbar.append(item);
    return item;
  }
  function button(label, title, action) {
    const item = control('button', label);
    item.type = 'button';
    item.textContent = title;
    item.onclick = action;
    return item;
  }
  const nativeConnect = root.querySelector('#connectbutton1');
  const connectContainer = root.querySelector('#connectbutton1span');
  const reconnect = nativeConnect && connectContainer ? button('Connect', 'Connect', () => {
    if (reconnectSession) {
      reconnect.disabled = true;
      reconnectSession();
    } else {
      nativeConnect.click();
    }
  }) : null;
  if (disconnect) button('Disconnect', 'Disconnect', disconnect);
  const monitor = control('select', 'Monitor');
  monitor.style.cssText += ';flex:0 1 auto;max-width:9em;text-overflow:ellipsis';
  monitor.onchange = () => {
    if (monitor.hidden || ![...monitors.options].some(option => option.value === monitor.value)) return;
    cancel();
    monitors.value = monitor.value;
    monitors.dispatchEvent(new Event('change', {bubbles: true}));
    fit();
  };
  let zoom = 1, left = 0, top = 0, gesture, canvas, frame, presentation;
  let trackpad = false, cursor;
  const holdMilliseconds = 500, touchSlop = 7;
  const cursorMarker = touchInput ? document.createElement('div') : null;
  if (cursorMarker) {
    cursorMarker.setAttribute('aria-hidden', 'true');
    cursorMarker.style.cssText = 'position:absolute;z-index:1;pointer-events:none;width:16px;height:22px;filter:drop-shadow(1px 1px 1px #0008)';
    const svg = 'http://www.w3.org/2000/svg';
    const arrow = document.createElementNS(svg, 'svg');
    arrow.setAttribute('viewBox', '0 0 16 22');
    const shape = document.createElementNS(svg, 'path');
    shape.setAttribute('d', 'M1 1V18L5.25 13.75 8.35 20.9 11.1 19.75 8 12.55H14Z');
    shape.setAttribute('fill', '#000');
    shape.setAttribute('stroke', '#fff');
    shape.setAttribute('stroke-width', '1.4');
    shape.setAttribute('stroke-linejoin', 'round');
    arrow.append(shape);
    cursorMarker.append(arrow);
    cursorMarker.hidden = true;
    viewport.append(cursorMarker);
  }
  const pan = button('Pan screen', 'Pan', () => {
    cancel();
    usePan(!panning());
  });
  function usePan(enabled) {
    pan.setAttribute('aria-pressed', String(enabled));
    pan.style.backgroundColor = color(enabled ? 'hover' : 'control');
    pan.style.borderColor = color(enabled ? 'accent' : 'border');
    if (canvas) syncCursor();
  }
  usePan(false);
  const panning = () => pan.getAttribute('aria-pressed') === 'true';
  const minus = button('Zoom out', '−', () => stepZoom(-10));
  const reset = button('Fit screen', 'Fit', () => fit());
  const plus = button('Zoom in', '+', () => stepZoom(10));
  reset.style.width = '3.6em';
  toolbar.append(pan);
  for (const control of [minus, plus]) control.style.width = '22px';
  const nativeType = mobile ? root.querySelector('#DeskType') : null;
  const directKeyboard = nativeType ? mountDirectKeyboard(document, signal) : null;
  function fitKeyboard() {
    const dialog = root.querySelector('#dialog:has(#d2typeText)');
    if (window.visualViewport && dialog && getComputedStyle(dialog).display !== 'none') {
      dialog.style.setProperty('--proteus-keyboard-viewport', window.visualViewport.height + 'px');
    }
  }
  const keyboard = nativeType ? button('Show keyboard', '⌨', () => {
    if (keyboard.hidden || nativeType.disabled || !allowsInput()) return;
    // WebKit can inject the page and isolated scripts in either order.
    if (document.documentElement.dataset.proteusRemoteKeyboard === 'ready') {
      directKeyboard.toggle();
      return;
    }
    nativeType.click();
    const field = root.querySelector('#d2typeText');
    if (field) {
      fitKeyboard();
      field.setAttribute('aria-label', 'Text to type on the remote computer');
      // Focus within the toolbar tap so iPadOS opens its software keyboard.
      field.focus({preventScroll: true});
    }
  }) : null;
  const keyboardStyles = keyboard && document.createElement('style');
  if (keyboard) {
    keyboard.style.width = '28px';
    keyboard.addEventListener('pointerdown', event => {
      if (keyboard.getAttribute('aria-pressed') === 'true') event.preventDefault();
    }, {signal});
    directKeyboard?.onFocusChange(active => {
      const label = active ? 'Hide keyboard' : 'Show keyboard';
      keyboard.setAttribute('aria-pressed', String(active));
      keyboard.setAttribute('aria-label', label);
      keyboard.title = label;
      keyboard.style.borderColor = color(active ? 'accent' : 'border');
    });
    keyboardStyles.textContent = `
      #dialog:has(#d2typeText) {
        position: fixed; inset: max(36px, env(safe-area-inset-top)) auto auto 50%;
        transform: translateX(-50%); margin: 0; box-sizing: border-box;
        width: min(400px, 100vw - 16px); max-height: calc(var(--proteus-keyboard-viewport, 100dvh) - 48px);
        overflow: auto; padding: 0; color: ${color('text')}; background: ${color('panel')};
        border: 1px solid ${color('border')}; border-radius: 8px; font: 14px system-ui;
      }
      #dialog:has(#d2typeText) #dialogHeader { background: ${color('control')}; color: inherit; }
      #d2typeText {
        display: block; box-sizing: border-box; height: clamp(44px, 20vh, 112px) !important;
        padding: 8px; font: 16px system-ui; color: ${color('text')}; background: ${color('control')};
        border: 1px solid ${color('border')}; border-radius: 4px;
      }
      #dialog:has(#d2typeText) :is(#idx_dlgOkButton, #idx_dlgCancelButton) {
        min-height: 32px; font: inherit; border: 1px solid ${color('border')};
        border-radius: 4px; color: ${color('accent')}; background: ${color('control')};
      }
    `;
    document.head.append(keyboardStyles);
    window.visualViewport?.addEventListener('resize', fitKeyboard, {signal});
  }
  stage.prepend(toolbar);

  const options = mountViewerOptions(root, toolbar, color, signal, compactControlHeight, !keyboard, touchInput ? {
    monitor, enabled: () => trackpad,
    setEnabled(value) {
      cancel();
      trackpad = value;
      if (trackpad) usePan(false);
      syncCursor();
    },
    available: allowsInput,
  } : null);
  const legacyStatus = root.querySelector('#deskstatus');
  const timer = root.querySelector('#DeskTimer');
  let connectionStatus;
  if (legacyStatus && timer) {
    connectionStatus = document.createElement('span');
    connectionStatus.setAttribute('role', 'status');
    connectionStatus.style.cssText = 'overflow:hidden;text-overflow:ellipsis;white-space:nowrap';
    toolbar.insertBefore(connectionStatus, toolbar.querySelector('details'));
  }
  function syncConnectionStatus() {
    if (!connectionStatus) return;
    connectionStatus.textContent = legacyStatus.textContent;
    connectionStatus.hidden = getComputedStyle(timer).display !== 'none';
  }
  let initialConnect = true;
  function syncConnect() {
    if (!reconnect) return;
    const ready = !nativeConnect.disabled && !nativeConnect.hidden && !connectContainer.hidden &&
      getComputedStyle(connectContainer).display !== 'none';
    reconnect.hidden = !ready;
    // The picker authorized one connection attempt. A dropped connection waits for the user.
    if (ready && initialConnect) {
      initialConnect = false;
      nativeConnect.click();
    }
  }
  const desktop = root.querySelector('#p11');
  const desktopArea = root.querySelector('#deskarea0');
  if (desktop && desktopArea && stage.id === 'deskarea3x') {
    desktopArea.style.height = '100%';
    stage.style.setProperty('height', '100%', 'important');
    stage.style.setProperty('max-height', 'none', 'important');
  }

  const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
  const pixels = value => Math.round(value) + 'px';
  function style(element, name, value) {
    if (element.style.getPropertyValue(name) !== value || element.style.getPropertyPriority(name) !== 'important') {
      element.style.setProperty(name, value, 'important');
    }
  }
  const headerInset = () => presentation?.pinned() === false ? 0 : toolbar.offsetTop + toolbar.offsetHeight;
  function center() {
    const rect = viewport.getBoundingClientRect();
    return {x: rect.left + rect.width / 2, y: rect.top + (rect.height + headerInset()) / 2};
  }
  function layout(cursorOffset) {
    canvas = viewport.querySelector('canvas#Desk');
    const w = viewport.clientWidth, h = viewport.clientHeight, inset = headerInset();
    if (!canvas?.width || !canvas.height || !w || h <= inset) return;
    const scale = Math.min(w / canvas.width, (h - inset) / canvas.height) * zoom;
    const width = Math.max(1, Math.round(canvas.width * scale));
    const height = Math.max(1, Math.round(canvas.height * scale));
    left = width > w ? clamp(left, w - width, 0) : (w - width) / 2;
    top = height > h - inset ? clamp(top, h - height, inset) : (h + inset - height) / 2;
    const notice = root.querySelector('#p11DeskConsoleMsg');
    if (notice) style(notice, 'top', pixels(inset + 6));
    style(viewport, 'overflow', 'hidden');
    style(canvas, 'position', 'absolute');
    style(canvas, 'margin', '0px');
    style(canvas, 'touch-action', 'none');
    style(canvas, 'left', pixels(left));
    style(canvas, 'top', pixels(top));
    style(canvas, 'width', pixels(width));
    style(canvas, 'height', pixels(height));
    if (cursorOffset) {
      const bounds = canvas.getBoundingClientRect();
      cursor = {x: bounds.left + cursorOffset.x, y: bounds.top + cursorOffset.y};
    }
    minus.disabled = zoom <= 1;
    plus.disabled = zoom >= 5;
    reset.textContent = zoom === 1 ? 'Fit' : Math.round(zoom * 100) + '%';
    pan.hidden = zoom === 1;
    if (pan.hidden && panning()) usePan(false);
    syncCursor();
  }
  function scheduleLayout() {
    if (frame) return;
    frame = requestAnimationFrame(() => { frame = 0; layout(); });
  }
  function fit() {
    zoom = 1;
    layout();
  }
  function stepZoom(points) {
    zoomAt((Math.round(zoom * 100) + points) / 100, center());
  }
  function zoomAt(next, point, previous = point) {
    const rect = viewport.getBoundingClientRect();
    const old = zoom;
    zoom = clamp(next, 1, 5);
    const ratio = zoom / old;
    left = point.x - rect.left - (previous.x - rect.left - left) * ratio;
    top = point.y - rect.top - (previous.y - rect.top - top) * ratio;
    layout();
  }
  let chooseFirstDisplay = !!reconnect;
  function syncMonitors() {
    const options = [...monitors.options];
    const available = options.length >= 2 && !monitors.hidden && getComputedStyle(monitors).display !== 'none';
    // MeshCentral uses 65535 for its combined view. Start on the first physical display.
    const first = options.find(option => option.value !== '65535');
    if (chooseFirstDisplay && available && first) {
      chooseFirstDisplay = false;
      if (monitors.value !== first.value) {
        monitors.value = first.value;
        monitors.dispatchEvent(new Event('change', {bubbles: true}));
      }
    }
    if (monitor.options.length !== options.length || options.some((option, index) =>
      option.value !== monitor.options[index].value || option.text !== monitor.options[index].text)) {
      monitor.replaceChildren(...options.map(option => new Option(option.text, option.value)));
    }
    if (monitor.value !== monitors.value) monitor.value = monitors.value;
    monitor.hidden = !available;
    scheduleLayout();
  }

  const point = event => ({x: event.clientX, y: event.clientY});
  const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const hit = event => canvas?.isConnected && event.target === canvas;
  function allowsInput() {
    const input = root.querySelector('#DeskControl');
    const label = root.querySelector('#DeskControlSpan');
    return input?.checked && !input.disabled && label && !label.hidden && getComputedStyle(label).display !== 'none';
  }
  function syncKeyboard() {
    if (!allowsInput()) cancel();
    if (keyboard) {
      keyboard.hidden = nativeType.disabled || nativeType.hidden ||
        getComputedStyle(nativeType).display === 'none' || !allowsInput();
      if (keyboard.hidden) directKeyboard?.hide();
    }
    syncCursor();
  }

  function visiblePoint(position, target = canvas) {
    const rect = target.getBoundingClientRect(), visible = viewport.getBoundingClientRect();
    const minX = Math.max(rect.left, visible.left), maxX = Math.min(rect.right, visible.right) - 1;
    const minY = Math.max(rect.top, visible.top + headerInset()), maxY = Math.min(rect.bottom, visible.bottom) - 1;
    if (maxX < minX || maxY < minY) return null;
    return {x: clamp(position?.x ?? (minX + maxX) / 2, minX, maxX),
      y: clamp(position?.y ?? (minY + maxY) / 2, minY, maxY)};
  }
  function syncCursor() {
    if (!cursorMarker) return;
    const position = trackpad && canvas?.isConnected && !panning() && allowsInput() ? visiblePoint(cursor) : null;
    cursorMarker.hidden = !position;
    if (!position) return;
    if (cursorMarker.parentElement !== viewport) viewport.append(cursorMarker);
    cursor = position;
    const bounds = viewport.getBoundingClientRect();
    cursorMarker.style.left = pixels(cursor.x - bounds.left);
    cursorMarker.style.top = pixels(cursor.y - bounds.top);
  }
  function moveCursor(from, to, dragging) {
    const bounds = canvas.getBoundingClientRect();
    const offset = {
      x: clamp(cursor.x - bounds.left + to.x - from.x, 0, bounds.width - 1),
      y: clamp(cursor.y - bounds.top + to.y - from.y, 0, bounds.height - 1),
    };
    if (zoom > 1) {
      // Aim to keep the pointer centered. Layout clamps the image at each edge.
      left = viewport.clientWidth / 2 - offset.x;
      top = (viewport.clientHeight + headerInset()) / 2 - offset.y;
      layout(offset);
    } else {
      cursor = {x: bounds.left + offset.x, y: bounds.top + offset.y};
      syncCursor();
    }
    mouse('mousemove', cursor, dragging ? 1 : 0);
  }
  function mouse(type, position, buttons = 0, button = 0, target = canvas) {
    if (!target?.isConnected || (type !== 'mouseup' && !allowsInput())) return;
    const location = visiblePoint(position, target);
    if (!location) return;
    target.dispatchEvent(new MouseEvent(type, {clientX: location.x, clientY: location.y, button, buttons, cancelable: true, bubbles: true}));
  }
  function wheel(position, delta) {
    if (!canvas?.isConnected || !allowsInput()) return;
    const location = visiblePoint(position);
    if (!location) return;
    // detail crosses WebKit and Chromium's isolated JavaScript worlds.
    const detail = -Math.sign(delta) * Math.max(1, Math.round(Math.abs(delta) / 40));
    canvas.dispatchEvent(new MouseEvent('mousewheel', {
      clientX: location.x, clientY: location.y, detail, cancelable: true, bubbles: true,
    }));
  }
  function release() {
    if (gesture?.dragging) mouse('mouseup', gesture.trackpad ? cursor : gesture.last, 0, 0, gesture.canvas);
  }
  function cancel() {
    release();
    gesture = null;
  }
  function pair(touches) {
    const [a, b] = [...touches].map(point);
    return {mid: midpoint(touches), span: Math.max(distance(a, b), 1)};
  }
  function midpoint(touches) {
    const sum = touches.reduce((total, touch) => ({x: total.x + touch.clientX, y: total.y + touch.clientY}), {x: 0, y: 0});
    return {x: sum.x / touches.length, y: sum.y / touches.length};
  }
  function desktopTouches(event) {
    return [...event.touches].filter(touch => touch.target === canvas || touch.target === viewport);
  }
  function movePair(touches) {
    const next = pair(touches), previous = gesture.pair;
    if (!gesture.mode) {
      const spread = Math.abs(next.span - previous.span);
      const travel = distance(next.mid, previous.mid);
      // Decide once per gesture so finger drift cannot turn a scroll into a zoom.
      if (spread >= Math.max(8, previous.span * 0.09) && spread > travel * 0.8) gesture.mode = 'pinch';
      else if (travel >= 9 && travel > spread * 1.1) gesture.mode = 'slide';
      else return;
    }
    if (gesture.mode === 'pinch') {
      zoomAt(zoom * next.span / previous.span, next.mid, previous.mid);
    } else if (!touchInput && zoom > 1) {
      zoomAt(zoom, next.mid, previous.mid);
    } else {
      gesture.scroll += next.mid.y - previous.mid.y;
      const steps = Math.trunc(gesture.scroll / 12);
      if (steps) {
        wheel(trackpad && cursor ? cursor : next.mid, steps * 40);
        gesture.scroll -= steps * 12;
      }
    }
    gesture.pair = next;
  }
  function touchStart(event) {
    const touches = desktopTouches(event);
    if (!gesture && !hit(event) &&
        !(event.target === viewport && ((trackpad && !panning()) || (touchInput && touches.length > 1)))) return;
    event.preventDefault();
    if (touches.length === 1 && !gesture) {
      const start = point(touches[0]);
      gesture = {start, last: start, at: performance.now(), canvas, trackpad: trackpad && !panning()};
    } else if (touches.length === 2) {
      release();
      gesture = {pair: pair(touches), scroll: 0};
    } else if (touchInput && touches.length === 3) {
      release();
      gesture = {panCenter: midpoint(touches)};
    } else if (touches.length > 2) cancel();
  }
  function touchMove(event) {
    if (!gesture) return;
    event.preventDefault();
    const touches = desktopTouches(event);
    if (gesture.pair && touches.length === 2) {
      movePair(touches);
    } else if (gesture.panCenter && touches.length === 3) {
      const next = midpoint(touches);
      zoomAt(zoom, next, gesture.panCenter);
      gesture.panCenter = next;
    } else if (gesture.start && touches.length === 1) {
      const next = point(touches[0]);
      if (panning()) zoomAt(zoom, next, gesture.last);
      else if (gesture.trackpad && cursor && allowsInput()) {
        if (!gesture.moved) {
          if (distance(gesture.start, next) <= touchSlop) return;
          gesture.moved = true;
          // A stationary long press still right-clicks. Moving after the hold picks up at the pointer.
          if (performance.now() - gesture.at >= holdMilliseconds) {
            mouse('mousemove', cursor);
            mouse('mousedown', cursor, 1);
            gesture.dragging = true;
          }
        }
        moveCursor(gesture.last, next, gesture.dragging);
      } else if (!gesture.trackpad) {
        if (!gesture.dragging && distance(gesture.start, next) > touchSlop && allowsInput()) {
          mouse('mousemove', gesture.start);
          mouse('mousedown', gesture.start, 1);
          gesture.dragging = true;
        }
        if (gesture.dragging) mouse('mousemove', next, 1);
      }
      gesture.last = next;
    }
  }
  function touchEnd(event) {
    if (!gesture) return;
    event.preventDefault();
    if (gesture.start && !gesture.dragging && !gesture.moved && !panning() && event.changedTouches.length &&
        distance(gesture.start, point(event.changedTouches[0])) <= touchSlop && allowsInput()) {
      const end = gesture.trackpad ? cursor : point(event.changedTouches[0]);
      const secondary = performance.now() - gesture.at >= holdMilliseconds;
      mouse('mousemove', end);
      mouse('mousedown', end, secondary ? 2 : 1, secondary ? 2 : 0);
      mouse('mouseup', end, 0, secondary ? 2 : 0);
    }
    cancel();
  }
  if (setFullScreen) {
    presentation = mountViewerPresentation({
      toolbar, viewport, color, button, signal, compactControlHeight, setFullScreen, mobile, toolbarCollapsed,
      resize: scheduleLayout, focusDesktop() {
        if (!canvas) return;
        canvas.tabIndex = -1;
        canvas.focus({preventScroll: true});
      },
    });
  }
  for (const [type, handler] of [['touchstart', touchStart], ['touchmove', touchMove], ['touchend', touchEnd], ['touchcancel', cancel]]) {
    viewport.addEventListener(type, handler, {passive: false, signal});
  }
  let trackpadPointer;
  root.addEventListener('pointermove', event => {
    if (event.pointerType === 'mouse') trackpadPointer = point(event);
  }, {capture: true, signal});
  root.addEventListener('pointerout', event => {
    if (event.pointerType === 'mouse' && !event.relatedTarget) trackpadPointer = undefined;
  }, {capture: true, signal});
  root.addEventListener('proteus-desktop-trackpad-pinch', event => {
    const {scale, x, y} = event.detail || {};
    if (!Number.isFinite(scale) || scale <= 0 || !Number.isFinite(x) || !Number.isFinite(y)) return;
    // A trackpad transform has no touch points. Fall back to the latest pointer position if UIKit supplies no location.
    const anchor = x === 0 && y === 0 ? trackpadPointer ?? center() : {x, y};
    // UIKit reports the fingers' full scale. A smaller logarithmic gain keeps a pinch close to desktop zoom.
    if (viewport.contains(document.elementFromPoint(anchor.x, anchor.y))) zoomAt(zoom * Math.cbrt(scale), anchor);
  }, {signal});
  let pointerPan, wheelRemainder = 0;
  viewport.addEventListener('pointerdown', event => {
    if (!hit(event) || event.pointerType !== 'mouse' || event.button !== 0 || !panning()) return;
    event.preventDefault();
    pointerPan = {id: event.pointerId, point: point(event)};
    viewport.setPointerCapture(event.pointerId);
  }, {capture: true, signal});
  viewport.addEventListener('pointermove', event => {
    if (event.pointerId !== pointerPan?.id) return;
    const next = point(event);
    zoomAt(zoom, next, pointerPan.point);
    pointerPan.point = next;
  }, {signal});
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    viewport.addEventListener(type, event => {
      if (event.pointerId === pointerPan?.id) pointerPan = null;
    }, {signal});
  }
  viewport.addEventListener('wheel', event => {
    if (!hit(event) || !event.deltaY) return;
    // Chromium may deliver its legacy alias to the canvas. Stop at the
    // viewport and forward one event to the vendor's wheel handler.
    event.stopImmediatePropagation();
    event.preventDefault();
    if (event.ctrlKey || event.metaKey) zoomAt(zoom * Math.exp(-event.deltaY / 250), point(event));
    else {
      const units = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? viewport.clientHeight : 1;
      wheelRemainder += clamp(-event.deltaY * units, -240, 240);
      const steps = Math.trunc(wheelRemainder / 40);
      if (steps) {
        const delta = steps * 40;
        wheel(point(event), delta);
        wheelRemainder -= delta;
      }
    }
  }, {passive: false, capture: true, signal});
  function pause() { cancel(); pointerPan = null; directKeyboard?.hide(); }
  window.addEventListener('blur', pause, {signal});
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); }, {signal});
  document.addEventListener('proteus-desktop-pause', pause, {signal});
  monitors.addEventListener('change', syncMonitors, {signal});
  const monitorChanges = new MutationObserver(syncMonitors);
  monitorChanges.observe(monitors, {childList: true, subtree: true, attributes: true});
  const canvasChanges = new MutationObserver(records => {
    if (canvas && records.some(record => record.target === viewport && record.type === 'childList') &&
        canvas !== viewport.querySelector('canvas#Desk')) cancel();
    if (records.some(record => record.target === viewport || record.target === canvas)) scheduleLayout();
  });
  canvasChanges.observe(viewport, {childList: true, attributes: true, subtree: true, attributeFilter: ['style', 'width', 'height']});
  const resize = new ResizeObserver(scheduleLayout);
  resize.observe(viewport);
  resize.observe(toolbar);
  const statusChanges = new MutationObserver(syncConnectionStatus);
  if (connectionStatus) {
    statusChanges.observe(legacyStatus, {childList:true, characterData:true, subtree:true});
    statusChanges.observe(timer, {attributes:true, attributeFilter:['class','style','hidden']});
  }
  const keyboardChanges = new MutationObserver(syncKeyboard);
  if (keyboard) {
    const input = root.querySelector('#DeskControl');
    const inputLabel = root.querySelector('#DeskControlSpan');
    keyboardChanges.observe(nativeType, {attributes:true, attributeFilter:['disabled','style','hidden','class']});
    if (inputLabel) keyboardChanges.observe(inputLabel, {attributes:true, attributeFilter:['style','hidden','class']});
    if (input) {
      keyboardChanges.observe(input, {attributes:true, attributeFilter:['disabled','checked']});
      input.addEventListener('change', syncKeyboard, {signal});
    }
    syncKeyboard();
  }
  const connectChanges = new MutationObserver(syncConnect);
  if (reconnect) {
    connectChanges.observe(nativeConnect, {attributes: true, attributeFilter: ['disabled', 'hidden']});
    connectChanges.observe(connectContainer, {attributes: true, attributeFilter: ['style', 'class', 'hidden']});
    syncConnect();
  }
  syncMonitors();
  syncConnectionStatus();
  layout();
  return {
    pause,
    dispose() {
      pause();
      lifetime.abort();
      monitorChanges.disconnect();
      statusChanges.disconnect();
      keyboardChanges.disconnect();
      keyboardStyles?.remove();
      connectChanges.disconnect();
      canvasChanges.disconnect();
      resize.disconnect();
      cancelAnimationFrame(frame);
      options?.dispose();
      presentation?.dispose();
      cursorMarker?.remove();
      directKeyboard?.remove();
      toolbar.remove();
    },
  };
}

function mountDirectKeyboard(root, signal) {
  const field = root.createElement('textarea');
  field.id = 'proteus-remote-keyboard';
  field.setAttribute('aria-label', 'Type on the remote computer');
  field.setAttribute('autocorrect', 'off');
  field.autocapitalize = 'off';
  field.autocomplete = 'off';
  field.spellcheck = false;
  field.maxLength = 2049;
  field.style.cssText = 'position:fixed;top:2px;left:2px;width:8px;height:8px;min-height:0;margin:0;padding:0;border:0;outline:0;resize:none;background:transparent;color:transparent;caret-color:transparent;pointer-events:none;font-size:16px';
  field.tabIndex = -1;
  field.hidden = true;
  root.body.append(field);

  // Give WebKit something to erase when the software keyboard delivers only beforeinput.
  const marker = '\u200b';
  const editingKeys = new Set(['Backspace', 'Tab', 'Enter', 'ArrowLeft', 'ArrowUp', 'ArrowRight', 'ArrowDown', 'Delete']);
  const inputKeys = {deleteContentBackward: 'Backspace', deleteContentForward: 'Delete',
    insertLineBreak: 'Enter', insertParagraph: 'Enter'};
  let composing = false;
  function reset() {
    field.value = marker;
    field.setSelectionRange(1, 1);
  }
  function send(type, value) {
    if (value && root.activeElement === field) {
      field.dispatchEvent(new CustomEvent('proteus-remote-keyboard-input', {
        bubbles: true, cancelable: true, detail: type + value,
      }));
    }
  }
  function flush() {
    const value = field.value.startsWith(marker) ? field.value.slice(1) : field.value;
    send('t', value);
    reset();
  }
  function vendorKey(event) {
    return event.altKey || event.ctrlKey || event.metaKey || ['Alt', 'Control', 'Meta', 'Shift'].includes(event.key);
  }
  field.addEventListener('keydown', event => {
    if (!composing && !event.isComposing && vendorKey(event)) return;
    event.stopPropagation();
    if (composing || event.isComposing) return;
    if (event.key === 'Escape' || editingKeys.has(event.key)) {
      event.preventDefault();
      if (event.key === 'Escape') field.blur();
      else send('k', event.key);
    }
  }, {signal});
  for (const type of ['keyup', 'keypress']) {
    field.addEventListener(type, event => {
      if (composing || event.isComposing || !vendorKey(event)) event.stopPropagation();
    }, {signal});
  }
  field.addEventListener('beforeinput', event => {
    const key = inputKeys[event.inputType];
    if (!key || composing || event.isComposing || !event.cancelable) return;
    event.preventDefault();
    send('k', key);
  }, {signal});
  field.addEventListener('input', event => {
    if (!composing && !event.isComposing) flush();
  }, {signal});
  field.addEventListener('compositionstart', () => { composing = true; }, {signal});
  field.addEventListener('compositionend', () => { composing = false; flush(); }, {signal});
  field.addEventListener('blur', () => {
    composing = false;
    reset();
    field.hidden = true;
  }, {signal});
  reset();
  return {
    toggle() {
      if (root.activeElement === field) field.blur();
      else {
        field.hidden = false;
        field.focus({preventScroll: true});
      }
    },
    hide() { field.blur(); },
    remove() { field.remove(); },
    onFocusChange(callback) {
      field.addEventListener('focus', () => callback(true), {signal});
      field.addEventListener('blur', () => callback(false), {signal});
    },
  };
}

function mountViewerOptions(root, toolbar, color, signal, controlHeight, showType, mobileControls) {
  const sourcePanels = [...root.querySelectorAll('#deskarea1, #deskarea4')];
  if (!sourcePanels.length) return;
  const find = selector => root.querySelector(selector);
  const available = item => item && !item.hidden && getComputedStyle(item).display !== 'none';
  // Leave the original controls in place for MeshCentral. Only its presentation is replaced.
  const restore = sourcePanels.map(node => {
    const value = node.style.getPropertyValue('display'), priority = node.style.getPropertyPriority('display');
    node.style.setProperty('display', 'none', 'important');
    return () => node.style.setProperty('display', value, priority);
  });
  const options = document.createElement('details');
  options.style.cssText = 'position:static;flex:0 0 auto;margin-left:auto';
  const summary = document.createElement('summary');
  summary.setAttribute('aria-label', 'Remote Desktop options');
  summary.textContent = '⋯';
  summary.style.cssText = 'display:grid;place-items:center;list-style:none;cursor:pointer;box-sizing:border-box;width:34px;border:1px solid;border-radius:5px;font:16px/1 system-ui';
  summary.style.height = controlHeight + 'px';
  summary.style.borderColor = color('border');
  summary.style.backgroundColor = color('control');
  const panel = document.createElement('div');
  panel.className = 'proteus-desktop-options';
  panel.setAttribute('role', 'group');
  panel.setAttribute('aria-label', 'Desktop options');
  panel.style.cssText = 'position:absolute;inset:calc(100% + 5px) 4px auto auto;display:grid;gap:2px;box-sizing:border-box;width:272px;max-width:calc(100% - 8px);max-height:65vh;overflow:auto;overscroll-behavior:contain;padding:5px;border:1px solid;border-radius:9px;box-shadow:0 8px 24px #0008;font:inherit';
  panel.style.borderColor = color('border');
  panel.style.backgroundColor = color('panel');
  panel.style.color = color('text');
  const rowHeight = matchMedia('(any-pointer: coarse)').matches ? 42 : 34;
  function menuControl(tag) {
    const control = document.createElement(tag);
    control.style.cssText = 'box-sizing:border-box;min-width:0;margin:0;padding:5px 8px;border:1px solid;border-radius:5px;-webkit-appearance:none;appearance:none;font:inherit;text-align:start;cursor:pointer';
    const surface = color(tag === 'label' ? 'panel' : 'control');
    control.style.backgroundColor = surface;
    control.style.color = color('text');
    control.style.borderColor = color(tag === 'label' ? 'panel' : 'border');
    control.style.minHeight = rowHeight + 'px';
    control.addEventListener('pointerenter', () => { if (!control.disabled) control.style.backgroundColor = color('hover'); }, {signal});
    control.addEventListener('pointerleave', () => { control.style.backgroundColor = surface; }, {signal});
    return control;
  }
  const input = find('#DeskControl'), inputSource = find('#DeskControlSpan');
  const inputRow = menuControl('label');
  inputRow.style.cssText += ';align-items:center;justify-content:space-between;gap:8px';
  const toggle = document.createElement('input');
  toggle.type = 'checkbox';
  toggle.style.cssText = 'width:17px;height:17px;margin:0';
  toggle.style.accentColor = color('accent');
  inputRow.append('Remote input', toggle);
  toggle.onchange = () => {
    if (available(inputSource) && !input.disabled && input.checked !== toggle.checked) input.click();
    toggle.checked = input.checked;
  };
  if (input && inputSource) panel.append(inputRow);
  let trackpadRow, trackpadToggle, singleDisplay;
  if (mobileControls) {
    trackpadRow = menuControl('label');
    trackpadRow.style.cssText += ';align-items:center;justify-content:space-between;gap:8px';
    trackpadToggle = toggle.cloneNode();
    trackpadToggle.onchange = () => mobileControls.setEnabled(trackpadToggle.checked);
    trackpadRow.append('Trackpad mode', trackpadToggle);
    panel.append(trackpadRow);
    const display = mobileControls.monitor;
    display.style.cssText += ';max-width:none;width:100%;text-align:start';
    singleDisplay = document.createElement('small');
    singleDisplay.style.cssText = 'padding:5px 9px';
    singleDisplay.textContent = 'One display available from host';
    panel.append(display, singleDisplay);
  }
  const actions = [
    ...(showType ? [['Type text', '#DeskType']] : []), ['Clipboard', '#DeskClip'],
    ['Save screenshot', '#DeskSaveImageButton', 'img'], ['Stream settings', '#deskActionsSettings'],
  ].flatMap(([label, selector, child]) => {
    const source = find(selector), target = child ? source?.querySelector(child) : source;
    if (!target) return [];
    const action = menuControl('button');
    action.type = 'button';
    action.textContent = label;
    action.onclick = () => { options.open = false; target.click(); };
    panel.append(action);
    return [{source, action}];
  });
  const keySource = find('#deskkeys'), sendSource = find('#DeskWD');
  const keyRow = document.createElement('div');
  keyRow.style.cssText = 'gap:4px;padding:4px;border-top:1px solid';
  keyRow.style.borderColor = color('border');
  const shortcuts = menuControl('select');
  shortcuts.style.flex = '1';
  shortcuts.style.paddingInlineEnd = '24px';
  shortcuts.style.backgroundImage = `linear-gradient(45deg, transparent 50%, ${color('text')} 50%),linear-gradient(135deg,${color('text')} 50%, transparent 50%)`;
  shortcuts.style.backgroundPosition = 'right 13px center, right 9px center';
  shortcuts.style.backgroundSize = '4px 4px';
  shortcuts.style.backgroundRepeat = 'no-repeat';
  shortcuts.setAttribute('aria-label', 'Keyboard shortcut');
  shortcuts.append(new Option('Choose shortcut', ''));
  if (keySource && sendSource) {
    shortcuts.append(...[...keySource.options].map(item => new Option(item.text, item.value)));
    const send = menuControl('button');
    send.type = 'button';
    send.textContent = 'Send';
    send.disabled = true;
    shortcuts.onchange = () => { send.disabled = !shortcuts.value; };
    send.onclick = () => {
      keySource.value = shortcuts.value;
      sendSource.click();
      shortcuts.value = '';
      send.disabled = true;
      options.open = false;
    };
    keyRow.append(shortcuts, send);
    panel.append(keyRow);
  }
  const status = document.createElement('small');
  status.style.cssText = 'padding:8px 9px 5px;border-top:1px solid;line-height:1.4';
  status.style.borderColor = color('border');
  status.style.color = color('text');
  const statusSources = ['#deskstatus', '#DeskLatency', '#DeskTimer', '#p11power'].map(find);
  panel.append(status);
  function sync() {
    inputRow.style.display = available(inputSource) ? 'flex' : 'none';
    if (input) { toggle.checked = input.checked; toggle.disabled = input.disabled; }
    if (mobileControls) {
      trackpadRow.style.display = mobileControls.available() ? 'flex' : 'none';
      trackpadToggle.checked = mobileControls.enabled();
      singleDisplay.hidden = !mobileControls.monitor.hidden || !available(find('#DeskTimer'));
    }
    for (const {source, action} of actions) {
      action.hidden = !available(source);
      action.disabled = !!source.disabled;
    }
    keyRow.style.display = available(keySource) && available(sendSource) && !sendSource.disabled ? 'flex' : 'none';
    status.textContent = statusSources.filter(available).map(item => item.textContent.trim().replace(/,$/, '')).filter(Boolean).join(' · ');
    status.hidden = !status.textContent;
  }
  options.addEventListener('toggle', sync, {signal});
  options.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || !options.open) return;
    event.preventDefault();
    event.stopPropagation();
    options.open = false;
    summary.focus();
  }, {signal});
  root.addEventListener('pointerdown', event => {
    if (options.open && !options.contains(event.target)) options.open = false;
  }, {capture:true, signal});
  options.append(summary, panel);
  toolbar.append(options);
  sync();
  const changes = new MutationObserver(() => { if (options.open) sync(); });
  for (const source of sourcePanels) changes.observe(source, {subtree:true, childList:true, characterData:true,
    attributes:true, attributeFilter:['style','hidden','disabled','checked','class']});
  return {dispose() { changes.disconnect(); restore.forEach(show => show()); }};
}

function mountViewerPresentation({toolbar, viewport, color, button, signal, compactControlHeight, setFullScreen, mobile, toolbarCollapsed, resize, focusDesktop}) {
  let fullScreen = false, revealed = false, hideTimer;
  const pins = {tab: true, screen: false};
  const mode = () => fullScreen ? 'screen' : 'tab';
  const pinned = () => pins[mode()];
  const grip = document.createElement('button');
  grip.type = 'button';
  grip.setAttribute('aria-label', 'Show Remote Desktop controls');
  grip.setAttribute('aria-controls', toolbar.id);
  grip.style.cssText = 'position:absolute;z-index:2;inset:0 auto auto 50%;transform:translateX(-50%);display:grid;place-items:center;width:84px;min-height:0;margin:0;padding:0;border:1px solid;border-top:0;border-radius:0 0 6px 6px;cursor:pointer;touch-action:none';
  const chevron = document.createElement('span');
  chevron.setAttribute('aria-hidden', 'true');
  chevron.style.cssText = 'width:6px;height:6px;box-sizing:border-box;border:solid currentColor;border-width:0 1.5px 1.5px 0;transform:translateY(-2px) rotate(45deg);pointer-events:none';
  grip.append(chevron);
  grip.style.height = compactControlHeight === 28 ? '24px' : '14px';
  grip.style.backgroundColor = color('panel');
  grip.style.color = color('accent');
  grip.style.borderColor = color('border');
  toolbar.after(grip);
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    toolbar.style.transition = 'transform 140ms ease-out';
  }

  const expand = button('Full Screen', 'Full Screen', () => {
    fullScreen = !fullScreen;
    revealed = false;
    setFullScreen(fullScreen);
    update();
    focusDesktop();
    resize();
  });
  const pin = button('Pin toolbar', 'Pin', () => {
    pins[mode()] = !pinned();
    revealed = true;
    update();
    focusDesktop();
    resize();
  });
  const options = toolbar.querySelector('details');
  if (options) toolbar.append(options);

  function update() {
    const shown = pinned() || revealed;
    // A collapsed toolbar also clears the system inset so no strip remains behind the status bar.
    const top = mobile && fullScreen ? 'env(safe-area-inset-top, 0px)' : '0px';
    toolbar.style.transform = shown ? 'translateY(0)' : `translateY(calc(-100% - ${top}))`;
    toolbar.style.pointerEvents = shown ? '' : 'none';
    toolbar.style.top = top;
    grip.style.top = top;
    toolbar.inert = !shown;
    grip.style.display = pinned() || toolbarCollapsed ? 'none' : 'grid';
    toolbarCollapsed?.(!shown);
    grip.setAttribute('aria-expanded', String(shown));
    const label = fullScreen ? 'Exit Full Screen' : 'Full Screen';
    expand.textContent = label;
    expand.title = label;
    expand.setAttribute('aria-label', label);
    pin.textContent = pinned() ? 'Unpin' : 'Pin';
    pin.setAttribute('aria-pressed', String(pinned()));
    pin.title = pinned() ? 'Unpin toolbar' : 'Pin toolbar';
  }
  function reveal() {
    clearTimeout(hideTimer);
    revealed = true;
    update();
  }
  function dismiss() {
    clearTimeout(hideTimer);
    revealed = false;
    if (!pinned()) toolbar.querySelector('details')?.removeAttribute('open');
    update();
  }
  function scheduleDismiss() {
    clearTimeout(hideTimer);
    hideTimer = setTimeout(() => {
      if (!toolbar.matches(':hover') && !grip.matches(':hover') && !toolbar.contains(document.activeElement)) dismiss();
    }, 160);
  }
  grip.addEventListener('pointerenter', event => { if (event.pointerType !== 'touch') reveal(); }, {signal});
  grip.addEventListener('touchstart', event => {
    event.preventDefault();
    reveal();
  }, {passive: false, signal});
  grip.addEventListener('click', () => { reveal(); expand.focus(); }, {signal});
  document.addEventListener('proteus-desktop-reveal-toolbar', reveal, {signal});
  grip.addEventListener('pointerleave', event => { if (event.pointerType !== 'touch') scheduleDismiss(); }, {signal});
  toolbar.addEventListener('pointerenter', () => clearTimeout(hideTimer), {signal});
  toolbar.addEventListener('pointerleave', event => { if (event.pointerType !== 'touch') scheduleDismiss(); }, {signal});
  toolbar.addEventListener('focusout', scheduleDismiss, {signal});
  viewport.addEventListener('pointerdown', dismiss, {signal, capture: true});
  update();
  return {
    pinned,
    dispose() { clearTimeout(hideTimer); grip.remove(); },
  };
}
