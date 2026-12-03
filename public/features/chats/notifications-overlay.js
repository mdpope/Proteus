export const notificationBell = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/></svg>';

export function notificationButton(before) {
  const button = before.ownerDocument.createElement('button');
  button.type = 'button';
  button.id = 'app-notifications';
  button.className = before.className;
  button.title = 'Notifications';
  button.setAttribute('aria-label', 'Notifications');
  button.setAttribute('aria-haspopup', 'dialog');
  button.setAttribute('aria-expanded', 'false');
  button.innerHTML = notificationBell;
  before.before(button);
  return button;
}

export function notificationClears(storage, key) {
  let clears = new Set();
  function refresh() {
    try {
      const saved = JSON.parse(storage.getItem(key));
      if (Array.isArray(saved)) clears = new Set(saved);
    } catch {}
  }
  refresh();
  return {
    key,
    refresh,
    has: id => clears.has(id),
    add(id) {
      refresh();
      clears.add(id);
      try { storage.setItem(key, JSON.stringify([...clears].slice(-4000))); } catch {}
    }
  };
}

export function notificationPanel(document, {close, choose, clear, history}) {
  const element = (tag, text, classname) => {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    if (classname) node.className = classname;
    return node;
  };
  const button = (label, action, aria) => {
    const node = element('button', label);
    node.type = 'button';
    if (aria) node.setAttribute('aria-label', aria);
    node.onclick = action;
    return node;
  };
  const root = element('section', '', 'proteus-notifications-panel');
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-label', 'Notifications');
  const header = element('header');
  const closeButton = button('×', () => close(true), 'Close notifications');
  header.append(element('h2', 'Notifications'), closeButton);
  const list = element('div', '', 'notification-panel-list');
  const footer = element('footer');
  footer.append(button('Notification history', history));
  root.append(header, list, footer);
  let signature;
  return {
    root,
    focus: () => closeButton.focus({preventScroll:true}),
    draw(rows, status) {
      const next = JSON.stringify([rows,status]);
      if (next === signature) return;
      signature = next;
      const active = list.contains(document.activeElement) ? document.activeElement.dataset.focus : null;
      const scroll = list.scrollTop;
      list.replaceChildren();
      for (const row of rows) {
        const card = element('article');
        const heading = element('header');
        const dismiss = button('×', () => clear(row.key), 'Clear ' + row.title);
        dismiss.dataset.focus = row.key + ':clear';
        heading.append(element('h3', row.title), dismiss);
        card.append(heading);
        if (row.detail) card.append(element('small', row.detail));
        if (row.body) card.append(element('p', row.body));
        if (row.actions.length) {
          const actions = element('div', '', 'notification-panel-actions');
          row.actions.forEach((label, index) => {
            const control = button(label, async () => {
              control.disabled = true;
              try { await choose(row.key, index); } finally { control.disabled = false; }
            });
            control.dataset.focus = row.key + ':' + index;
            actions.append(control);
          });
          card.append(actions);
        }
        list.append(card);
      }
      if (status || !rows.length) {
        const note = element('p', status || 'No recent notifications.');
        note.setAttribute('role', 'status');
        list.append(note);
      }
      list.scrollTop = scroll;
      if (active) ([...list.querySelectorAll('button')].find(node => node.dataset.focus === active) || closeButton).focus({preventScroll:true});
    }
  };
}
