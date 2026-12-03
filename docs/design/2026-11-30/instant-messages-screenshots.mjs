import {screenshotTrayView} from '../../../public/features/tools/screenshot-tray-view.js';

async function samplePicture() {
  const canvas = document.createElement('canvas');
  canvas.width = 440; canvas.height = 160;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#19231d'; ctx.fillRect(0, 0, 440, 160);
  ctx.fillStyle = '#c2e8a0'; ctx.font = 'bold 16px system-ui'; ctx.fillText('Trail crew', 22, 36);
  ctx.fillStyle = '#eff4ef'; ctx.font = '21px system-ui'; ctx.fillText('Meet at the south entrance.', 22, 88);
  ctx.fillStyle = '#acb9af'; ctx.font = '15px system-ui'; ctx.fillText('Saturday, 9 AM', 22, 121);
  const png = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
  return new File([png], 'Sample screenshot.png', {type: 'image/png'});
}

// Use the product's actual tray cards and chat button with local files in this standalone page.
export function createScreenshotTray({target, stage, preview}) {
  const files = new Map(), busy = new Set();
  let expanded = false, status = '', seeded = false;
  const view = screenshotTrayView(action);
  view.root.classList.add('im-demo-tray');
  view.toggle.remove();
  view.panel.querySelector('header strong').textContent = 'Screenshots · demo';
  const hint = view.panel.querySelector('p');
  hint.textContent = 'Attach to the selected message or thread, or drag an image into a draft.';
  const picker = document.createElement('input');
  picker.type = 'file'; picker.accept = 'image/png,image/jpeg,image/webp,image/gif'; picker.multiple = true; picker.hidden = true;
  const add = document.createElement('button');
  add.type = 'button'; add.textContent = 'Add screenshot…'; add.onclick = () => picker.click();
  picker.onchange = () => { for (const file of picker.files) remember(file); picker.value = ''; status = ''; paint(); };
  view.panel.append(add, picker);
  document.body.append(view.root);

  function remember(file) {
    const id = crypto.randomUUID();
    files.set(id, {id, file, preview: URL.createObjectURL(file)});
  }
  function paint() {
    view.setItems([...files.values()].reverse());
    view.setState({expanded, status, busy: [...busy]});
    view.root.hidden = !expanded;
  }
  function remove(id) {
    URL.revokeObjectURL(files.get(id).preview);
    files.delete(id);
  }
  async function action(name, id, lane) {
    if (name === 'collapse') { expanded = false; paint(); return; }
    const item = files.get(id);
    if (!item || busy.has(id)) return;
    busy.add(id); status = ''; paint();
    try {
      if (name === 'attach') {
        const destination = target(lane);
        if (!destination) throw Error('Select a conversation or thread to attach this screenshot.');
        const bytes = await item.file.arrayBuffer();
        if (destination.draft !== target(lane)?.draft) throw Error('The draft changed. Your screenshot is still here.');
        stage(destination, new File([bytes], item.file.name, {type: item.file.type}));
        remove(id); expanded = false;
      } else if (name === 'preview') {
        await preview(item.file, item.preview);
      } else if (name === 'remove') {
        remove(id);
      } else if (name === 'copy') {
        await navigator.clipboard.write([new ClipboardItem({[item.file.type]: item.file})]);
        status = 'Screenshot copied.';
      }
    } catch (error) { status = error.message; }
    finally { busy.delete(id); paint(); }
  }
  return {
    async open() {
      expanded = true; status = ''; paint();
      if (!seeded) { seeded = true; remember(await samplePicture()); paint(); }
    },
    owns: id => files.has(id),
    drop: (id, lane) => action('attach', id, lane)
  };
}
