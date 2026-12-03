export async function renderNavigationSettings(container, ui, active) {
  const request = args => ui.api('/api/navigation-preferences', args);
  let saved = await request({action:'get'});
  if (!active()) return;
  container.innerHTML = `<section class="card"><h2>Two-finger Back and Forward</h2>
    <form><div class="field"><label for="tab-swipe-pause">Pause before lifting (ms)</label>
      <input id="tab-swipe-pause" type="number" required step="1">
      <p class="note" id="tab-swipe-help"></p></div>
      <button class="primary" type="submit">Save pause</button></form></section>`;
  const input = container.querySelector('input');
  const save = container.querySelector('button');
  input.min = saved.minMs;
  input.max = saved.maxMs;
  input.value = saved.tabSwipePauseMs;
  input.setAttribute('aria-describedby','tab-swipe-help');
  container.querySelector('.note').textContent = `When the arrow fills, pause. Follow the cue to lift or nudge farther in the same direction. With wheel-only input, Enter also confirms. Choose ${saved.minMs}–${saved.maxMs} ms. The default is ${saved.defaultMs} ms.`;
  save.disabled = true;
  input.oninput = () => { save.disabled = input.valueAsNumber === saved.tabSwipePauseMs; };
  container.querySelector('form').onsubmit = async event => {
    event.preventDefault();
    if (!input.reportValidity() || input.disabled) return;
    input.disabled = save.disabled = true;
    try {
      saved = await request({action:'set', tabSwipePauseMs:input.valueAsNumber, expectedRevision:saved.revision});
      if (active()) ui.toast('Navigation pause saved.');
    } catch (error) {
      if (active()) ui.toast(error.message);
      // Keep the draft so the operator can retry against the latest settings revision.
      try { saved = await request({action:'get'}); } catch { /* Keep the last confirmed revision. */ }
    } finally {
      if (active()) { input.disabled = false; save.disabled = input.valueAsNumber === saved.tabSwipePauseMs; }
    }
  };
}
