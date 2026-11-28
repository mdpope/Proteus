import MarkdownIt from 'markdown-it';
import {installObsidianMarkdown} from './obsidian-markdown.js';
import {parseChatLink} from '../../public/shared/navigation/chat-links.js';
import {obsidianNoteLink} from '../../public/shared/navigation/obsidian-links.js';

export function linkKind(value) {
  if (typeof value !== 'string' || /[\u0000-\u0020\u007f]/.test(value)) return null;
  if (parseChatLink(value)) return 'proteus';
  if (obsidianNoteLink(value)) return 'obsidian';
  if (/^https?:\/\//i.test(value)) { try { const url = new URL(value); return url.username || url.password ? null : 'web'; } catch { return null; } }
  if (/^mailto:[^?]+$/i.test(value)) return 'mail';
  if (/^file:\/\/\//i.test(value)) return 'file';
  if (!/^[a-z][a-z0-9+.-]*:/i.test(value) && !value.startsWith('//') && !value.startsWith('#')) return 'file';
  return null;
}
export function parser() {
  const md = new MarkdownIt({ html: false, linkify: true, breaks: true });
  md.validateLink = value => !!linkKind(value);
  md.linkify.add('proteus:', {validate(text, position) {
    const match = text.slice(position).match(/^\/\/[^\s<>()[\]{}]+/);
    if (!match) return false;
    const tail = match[0].replace(/[.,!;:]+$/, '');
    return parseChatLink('proteus:' + tail) ? tail.length : false;
  }});
  md.linkify.add('obsidian:', {validate(text, position) {
    const tail = text.slice(position).match(/^\/\/[^\s<>()[\]{}]+/)?.[0].replace(/[.,!;:]+$/, '');
    return tail && obsidianNoteLink('obsidian:' + tail) ? tail.length : false;
  }});
  installObsidianMarkdown(md);
  return md;
}
const md = parser();
export function imageSources(text) {
  const images = [];
  const visit = tokens => { for (const token of tokens) { if (token.type === 'image') images.push(token.attrGet('src')); if (token.children) visit(token.children); } };
  visit(md.parse(String(text || ''), {})); return images;
}
