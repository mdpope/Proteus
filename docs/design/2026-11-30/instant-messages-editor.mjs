// Regenerate the standalone preview asset from the repository root:
// node_modules/.bin/esbuild docs/design/2026-11-30/instant-messages-editor.mjs --bundle --format=iife --global-name=InstantMessageEditor --target=safari16,chrome120 --minify --legal-comments=eof '--banner:js=/*! Proteus IM design preview. Source: instant-messages-editor.mjs. Third-party licenses: ../../../public/markdown/SCRATCH-EDITOR-NOTICES.txt */' --outfile=docs/design/2026-11-30/instant-messages-editor.js
import {Compartment, EditorSelection, EditorState, StateField, Transaction} from '@codemirror/state';
import {Decoration, EditorView, WidgetType, keymap, placeholder} from '@codemirror/view';
import {defaultKeymap, history, historyKeymap} from '@codemirror/commands';
import {parser, Strikethrough} from '@lezer/markdown';
export {createScreenshotTray} from './instant-messages-screenshots.mjs';

const underlineDelimiter = {resolve: 'Underline', mark: 'UnderlineMark'};
const markdown = parser.configure([Strikethrough, {
  defineNodes: ['Underline', 'UnderlineMark'],
  parseInline: [{
    name: 'Underline',
    parse(context, next, pos) {
      if (next !== 43 || context.char(pos + 1) !== 43) return -1;
      const before = context.slice(pos - 1, pos);
      const after = context.slice(pos + 2, pos + 3);
      return context.addDelimiter(underlineDelimiter, pos, pos + 2, /\S/.test(after), /\S/.test(before));
    }
  }]
}]);

const inlineTags = new Map([
  ['StrongEmphasis', 'strong'], ['Emphasis', 'em'], ['Underline', 'u'],
  ['Strikethrough', 's'], ['InlineCode', 'code']
]);

class Bullet extends WidgetType {
  eq(other) { return other instanceof Bullet; }
  toDOM() {
    const span = document.createElement('span');
    span.textContent = '•';
    return span;
  }
}
const bullet = new Bullet();

class EmptyInlineEdge extends WidgetType {
  constructor(side) { super(); this.side = side; }
  eq(other) { return this.side === other.side; }
  toDOM() {
    const edge = document.createElement('span');
    edge.className = 'im-empty-code im-' + this.side;
    edge.setAttribute('aria-hidden', 'true');
    return edge;
  }
}
const startEdge = new EmptyInlineEdge('start'), endEdge = new EmptyInlineEdge('end');
const treeField = StateField.define({
  create: state => markdown.parse(state.doc.toString()),
  update: (tree, tr) => tr.docChanged ? markdown.parse(tr.newDoc.toString()) : tree
});
function codeAt(state, pos) {
  for (let node = state.field(treeField).resolveInner(pos, -1); node; node = node.parent) {
    if (node.name === 'InlineCode' || node.name === 'FencedCode') return node;
  }
  return null;
}
function emptyInlineAt(state) {
  const {head, empty} = state.selection.main;
  if (!empty || head < 1 || head >= state.doc.length) return -1;
  const around = state.doc.sliceString(head - 1, head + 1);
  return around === String.fromCharCode(96, 96) && !codeAt(state, head) ? head : -1;
}

function formatting(state, raw) {
  const doc = state.doc, source = doc.toString();
  const marks = [], hidden = [];
  function conceal(from, to, widget) {
    if (to > from) hidden.push(Decoration.replace(widget ? {widget} : {}).range(from, to));
  }
  function style(from, to, spec) {
    if (to > from) marks.push(Decoration.mark(spec).range(from, to));
  }
  function lineStyle(pos, name) {
    marks.push(Decoration.line({class: name}).range(doc.lineAt(pos).from));
  }
  state.field(treeField).iterate({enter(ref) {
    const node = ref.node, {name, from, to, firstChild, lastChild} = node;
    const tag = inlineTags.get(name);
    if (name === 'InlineCode' && raw) {
      style(from, to, {class: 'im-inline-code'});
      return false;
    } else if (tag && !raw && firstChild && lastChild !== firstChild) {
      conceal(firstChild.from, firstChild.to);
      style(firstChild.to, lastChild.from, name === 'InlineCode' ? {tagName: tag, class: 'im-inline-code'} : {tagName: tag});
      conceal(lastChild.from, lastChild.to);
    } else if (name === 'FencedCode') {
      const first = doc.lineAt(from), last = doc.lineAt(to);
      if (raw || first.number === last.number) {
        for (let n = first.number; n <= last.number; n++) lineStyle(doc.line(n).from, 'im-code-line');
        return false;
      }
      const closed = lastChild?.name === 'CodeMark' && lastChild !== firstChild;
      // Collapsing the opening line break makes its line the first visible code line.
      lineStyle(from, 'im-code-line');
      conceal(from, Math.min(first.to + 1, to));
      for (let n = first.number + 2; n <= last.number - (closed ? 1 : 0); n++) {
        lineStyle(doc.line(n).from, 'im-code-line');
      }
      style(first.to + 1, closed ? last.from - 1 : to, {tagName: 'code'});
      if (closed) conceal(Math.max(first.to + 1, last.from - 1), lastChild.to);
      return false;
    } else if (raw) {
      return;
    } else if (/^ATXHeading[1-6]$/.test(name)) {
      lineStyle(from, 'im-heading im-h' + name.slice(-1));
      if (firstChild) conceal(firstChild.from, firstChild.to + (source[firstChild.to] === ' ' ? 1 : 0));
      if (lastChild !== firstChild && lastChild?.name === 'HeaderMark') conceal(lastChild.from, lastChild.to);
    } else if (name === 'Link' && firstChild) {
      // Keep label text editable. The Source button also exposes the exact destination and title.
      let close = firstChild.nextSibling;
      while (close && close.name !== 'LinkMark') close = close.nextSibling;
      if (close) {
        conceal(from, firstChild.to);
        style(firstChild.to, close.from, {class: 'im-link'});
        conceal(close.from, to);
      }
    } else if (name === 'ListMark' && node.parent?.parent?.name === 'BulletList') {
      conceal(from, to, bullet);
    } else if (name === 'QuoteMark') {
      lineStyle(from, 'im-quote');
      conceal(from, to + (source[to] === ' ' ? 1 : 0));
    } else if (name === 'Escape') {
      conceal(from, from + 1);
    }
  }});
  const empty = emptyInlineAt(state);
  if (empty >= 0) {
    if (raw) style(empty - 1, empty + 1, {class: 'im-inline-code'});
    else {
      // Two painted edges leave the real caret between the invisible Markdown delimiters.
      conceal(empty - 1, empty, startEdge);
      conceal(empty, empty + 1, endEdge);
    }
  }
  return {display: Decoration.set([...marks, ...hidden], true), atomic: Decoration.set(hidden, true)};
}

function presentation(raw) {
  return StateField.define({
    create: state => formatting(state, raw),
    update(value, tr) {
      return tr.docChanged || (tr.selection && emptyInlineAt(tr.startState) !== emptyInlineAt(tr.state))
        ? formatting(tr.state, raw) : value;
    },
    provide: field => [
      EditorView.decorations.from(field, value => value.display),
      EditorView.atomicRanges.of(view => view.state.field(field).atomic)
    ]
  });
}
const liveField = presentation(false), sourceField = presentation(true);

export function mount(parent, draft, onEdit) {
  const mode = new Compartment();
  const label = parent.dataset.label;
  let lastBreak = -1;
  const view = new EditorView({
    parent,
    state: EditorState.create({
      doc: draft.text,
      selection: draft.selection && EditorSelection.single(draft.selection.anchor, draft.selection.head),
      extensions: [
        history(), keymap.of([...historyKeymap, ...defaultKeymap]), EditorView.lineWrapping,
        EditorView.contentAttributes.of({'aria-label': label, 'data-message-field': '', enterkeyhint: 'send', spellcheck: 'true'}),
        placeholder(label + '…'), treeField, mode.of(draft.mode === 'source' ? sourceField : liveField),
        EditorView.updateListener.of(change => {
          if (change.docChanged) { draft.text = change.state.doc.toString(); onEdit(); }
          if (change.selectionSet || change.docChanged) {
            lastBreak = -1;
            const {anchor, head} = change.state.selection.main;
            draft.selection = {anchor, head};
          }
        })
      ]
    })
  });
  function change(from, to, insert, anchor, head = anchor) {
    view.dispatch({
      changes: {from, to, insert}, selection: EditorSelection.single(anchor, head),
      annotations: Transaction.userEvent.of('input'), scrollIntoView: true
    });
    view.focus();
  }
  function exitBlock(node, trimEmptyLine) {
    const doc = view.state.doc, first = doc.lineAt(node.from), last = doc.lineAt(node.to), marker = node.lastChild;
    const closed = marker !== node.firstChild && marker?.name === 'CodeMark';
    if (closed) {
      if (!trimEmptyLine && !doc.sliceString(first.to + 1, last.from - 1)) {
        change(node.from, node.to, '', node.from);
        return;
      }
      const from = trimEmptyLine ? Math.max(first.to, last.from - 2) : last.from;
      const insert = (trimEmptyLine ? '\n' : '') + last.text + '\n';
      change(from, Math.min(doc.length, last.to + 1), insert, from + insert.length);
    } else {
      const line = trimEmptyLine ? doc.lineAt(view.state.selection.main.head) : last;
      const fence = doc.sliceString(node.firstChild.from, node.firstChild.to);
      const insert = (line.length ? '\n' : '') + fence + '\n';
      change(line.to, line.to, insert, line.to + insert.length);
    }
  }
  return {
    field: view.contentDOM,
    value: () => view.state.doc.toString(),
    selection: () => view.state.selection.main,
    composing: () => view.composing,
    change,
    prepareCode(kind) {
      const {main} = view.state.selection;
      if (!main.empty) return false;
      if (kind === 'block' && emptyInlineAt(view.state) >= 0) {
        change(main.head - 1, main.head + 1, '', main.head - 1);
        return false;
      }
      const node = codeAt(view.state, main.head);
      if (node?.name === 'InlineCode' && main.head <= node.lastChild.from) {
        view.dispatch({selection: EditorSelection.cursor(node.to)}); view.focus();
        return kind === 'inline';
      }
      if (node?.name === 'FencedCode' && main.head > view.state.doc.lineAt(node.from).to) {
        exitBlock(node, false);
        return kind === 'block';
      }
      return false;
    },
    newline() {
      const {doc, selection} = view.state, {from, to} = selection.main;
      const line = doc.lineAt(from);
      if (from === lastBreak && to === from && !line.length) {
        const fence = codeAt(view.state, Math.max(0, from - 1));
        if (fence?.name === 'FencedCode') {
          const closed = fence.lastChild !== fence.firstChild && fence.lastChild?.name === 'CodeMark';
          if (closed ? doc.lineAt(fence.to).number === line.number + 1 : fence.to <= line.to) {
            exitBlock(fence, true); return;
          }
        }
      }
      change(from, to, '\n', from + 1);
      lastBreak = from + 1;
    },
    setSource(source) {
      view.dispatch({effects: mode.reconfigure(source ? sourceField : liveField)});
      view.focus();
    },
    destroy: () => view.destroy()
  };
}
