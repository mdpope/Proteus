import {installRemoteDesktopViewer} from './viewer.js';

// Local demo uses the same canvas and monitor controls as a real viewer.
export function mountDemoViewer(host, disconnect, setFullScreen) {
  host.innerHTML = `<div data-demo-frame role="region" aria-label="Remote Desktop Demo">
      <div id="DeskParent"><canvas id="Desk" width="1440" height="900"></canvas></div>
    </div>
    <div id="deskarea4">
      <label id="DeskControlSpan"><input id="DeskControl" type="checkbox" checked> Input</label>
      <span role="status" data-demo-status>Synthetic desktop · Monitor 1</span>
      <select id="termdisplays" aria-label="Demo monitor source"><option value="1">Monitor 1</option><option value="2">Monitor 2</option></select>
    </div>`;
  const frame = host.querySelector('[data-demo-frame]');
  frame.style.cssText = 'position:relative;width:100%;height:100%;background:#121923';
  const parent = host.querySelector('#DeskParent');
  parent.style.cssText = 'position:absolute;inset:0';
  const canvas = host.querySelector('canvas'), ctx = canvas.getContext('2d');
  const select = host.querySelector('#termdisplays'), status = host.querySelector('[data-demo-status]');
  select.style.position = 'absolute';
  select.style.clipPath = 'inset(50%)';
  select.tabIndex = -1;
  select.setAttribute('aria-hidden', 'true');
  const input = host.querySelector('#DeskControl');
  let cursor, action = '';

  function paint() {
    const w = canvas.width, h = canvas.height;
    ctx.fillStyle = select.value === '1' ? '#2b425e' : '#462b53';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#171d2e';
    ctx.fillRect(0, 0, w, 56);
    ctx.fillRect(64, 120, w - 128, h - 210);
    ctx.fillStyle = '#c0cce2';
    ctx.font = '24px system-ui';
    ctx.fillText('Proteus Demo', 24, 36);
    ctx.font = '44px system-ui';
    ctx.fillText(select.options[select.selectedIndex].text, 110, 205);
    ctx.font = '30px system-ui';
    ctx.fillText('Tap or click to mark a point. Drag to move the marker.', 110, 270);
    ctx.fillText('Try zooming or switching monitors.', 110, 324);
    if (!cursor) return;
    ctx.fillStyle = '#ffdd8c';
    ctx.beginPath();
    ctx.arc(cursor.x, cursor.y, 15, 0, Math.PI * 2);
    ctx.fill();
  }

  select.onchange = () => {
    canvas.width = select.value === '1' ? 1440 : 1120;
    canvas.height = select.value === '1' ? 900 : 1000;
    cursor = null;
    action = '';
    status.textContent = 'Synthetic desktop · ' + select.options[select.selectedIndex].text;
    paint();
  };
  for (const type of ['mousedown', 'mousemove', 'mouseup', 'mousewheel']) {
    canvas.addEventListener(type, event => {
      if (!input.checked || (type === 'mousemove' && !event.buttons)) return;
      const box = canvas.getBoundingClientRect();
      cursor = {x: Math.round((event.clientX - box.left) * canvas.width / box.width), y: Math.round((event.clientY - box.top) * canvas.height / box.height)};
      action = {mousedown: event.button === 2 ? 'Right click' : 'Press', mousemove: 'Drag', mouseup: 'Release', mousewheel: 'Scroll'}[type];
      status.textContent = action + ' · ' + cursor.x + ', ' + cursor.y;
      paint();
    });
  }
  canvas.oncontextmenu = event => event.preventDefault();
  paint();
  const style = getComputedStyle(document.body);
  const palette = Object.fromEntries(['panel', 'text', 'border', 'accent', 'control', 'hover'].map(key => [key, style.getPropertyValue('--palette-' + key).trim()]));
  const controls = installRemoteDesktopViewer(location.origin, location.pathname, host, disconnect, palette, {setFullScreen});
  return {
    pause: () => controls?.pause(),
    dispose() {
      controls?.dispose();
      host.replaceChildren();
    },
  };
}
