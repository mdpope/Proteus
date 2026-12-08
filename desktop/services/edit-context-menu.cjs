// Native spelling belongs to the originating editable webContents, including
// background browser tabs. Never replace text through the selected app window.
function editContextItems(contents, params) {
  if (!params.isEditable) return [];
  const run = action => () => { if (!contents.isDestroyed()) action(); };
  const items = [];
  if (params.misspelledWord) {
    const suggestions = (params.dictionarySuggestions || []).slice(0, 8);
    items.push(...(suggestions.length ? suggestions.map(word => ({label: word.replaceAll('&', '&&'), click: run(() => contents.replaceMisspelling(word))})) : [{label: 'No spelling suggestions', enabled: false}]));
    if (contents.session?.addWordToSpellCheckerDictionary) items.push({label: 'Add to dictionary', click: run(() => contents.session.addWordToSpellCheckerDictionary(params.misspelledWord))});
    items.push({type: 'separator'});
  }
  return [...items, {role: 'undo'}, {role: 'redo'}, {type: 'separator'}, {role: 'cut'}, {role: 'copy'}, {role: 'paste'}, {role: 'selectAll'}];
}

function applicationEditMenu({BrowserWindow, Menu, webContents, windows, browser}) {
  if (process.platform !== 'darwin') return {role: 'editMenu'};
  function paste() {
    const nativePaste = () => Menu.sendActionToFirstResponder('paste:');
    const window = BrowserWindow.getFocusedWindow();
    const owner = [...windows.contexts.values()].find(context => context.window === window);
    if (!owner) return nativePaste();
    return windows.run(owner.id, async () => {
      const shell = window.webContents;
      const tab = browser.tabs.get(browser.active);
      const view = tab?.view;
      const page = view?.webContents;
      if (!view?.getVisible() || !page || page.isDestroyed() || tab.remoteDesktopOrigin) return nativePaste();
      const focused = webContents.getFocusedWebContents();
      if (focused === page) return page.paste();
      if (focused !== shell) return nativePaste();
      // AppKit can report the shell as responder when a visible WebContentsView has the editor.
      // The shell reports only whether it has an editor, and Chromium delivers Paste itself.
      const shellEditor = await shell.executeJavaScript(`(() => {
        let input = document.activeElement;
        while (input?.shadowRoot?.activeElement) input = input.shadowRoot.activeElement;
        return Boolean(input?.isContentEditable || input instanceof HTMLTextAreaElement ||
          input instanceof HTMLInputElement && ['text','password','search','email','url','tel','number'].includes(input.type));
      })()`).catch(() => null);
      if (window.isDestroyed() || !window.isFocused() || browser.tabs.get(browser.active) !== tab ||
          tab.view !== view || page.isDestroyed() || !view.getVisible() || webContents.getFocusedWebContents() !== focused) return;
      if (shellEditor === true) return shell.paste();
      if (shellEditor === false) return page.paste();
      nativePaste();
    });
  }
  return {role: 'editMenu', submenu: [
    {role: 'undo'}, {role: 'redo'}, {type: 'separator'}, {role: 'cut'}, {role: 'copy'},
    {id: 'focused-paste', label: 'Paste', accelerator: 'CommandOrControl+V', click: paste},
    {role: 'pasteAndMatchStyle'}, {role: 'delete'}, {role: 'selectAll'}, {type: 'separator'},
    {role: 'speech'},
  ]};
}
module.exports = {editContextItems, applicationEditMenu};
