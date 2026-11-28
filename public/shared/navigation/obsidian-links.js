export function obsidianNoteLink(value) {
  if (typeof value !== 'string' || value.length > 4096 || !/^obsidian:\/\/open\??/i.test(value) || /[\u0000-\u0020\u007f#]/.test(value)) return null;
  try {
    const target = new URL(value);
    if (target.protocol !== 'obsidian:' || target.hostname !== 'open' || !['', '/'].includes(target.pathname) || target.username || target.password || target.port) return null;
    const parts = [...target.searchParams];
    if (parts.length !== 2 || !['vault', 'file'].every(key => target.searchParams.getAll(key).length === 1)) return null;
    if (parts.some(([, part]) => !part.trim() || /[\u0000-\u001f\u007f\ufffd]/.test(part))) return null;
    return value;
  } catch { return null; }
}

export function obsidianLinks(text) {
  return [...String(text ?? '').matchAll(/\[([^\]\n]+)\]\((obsidian:\/\/[^\s<>()\[\]{}]+)\)|(obsidian:\/\/[^\s<>()\[\]{}]+)/gi)]
    .flatMap(match => {
      const source = match[2] ?? match[3].replace(/[.,!;:]+$/, '');
      return obsidianNoteLink(source) ? [{index: match.index, length: match[2] ? match[0].length : source.length, source, label: match[1] ?? source}] : [];
    });
}
