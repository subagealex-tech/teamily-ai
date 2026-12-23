// @ts-nocheck
import { Schema, NodeSpec, MarkSpec } from 'prosemirror-model';

// Base schema for documents
export const documentSchema = new Schema({
  nodes: {
    doc: { content: 'block+' },
    paragraph: { content: 'inline*', group: 'block', parseDOM: [{ tag: 'p' }], toDOM: () => ['p', 0] },
    heading: {
      attrs: { level: { default: 1 } },
      content: 'inline*',
      group: 'block',
      defining: true,
      parseDOM: [{ tag: 'h1', attrs: { level: 1 } }, { tag: 'h2', attrs: { level: 2 } }, { tag: 'h3', attrs: { level: 3 } }],
      toDOM: (node) => ['h' + node.attrs.level, 0],
    },
    blockquote: { content: 'block+', group: 'block', parseDOM: [{ tag: 'blockquote' }], toDOM: () => ['blockquote', 0] },
    horizontal_rule: { group: 'block', parseDOM: [{ tag: 'hr' }], toDOM: () => ['hr'] },
    code_block: {
      content: 'text*',
      marks: '',
      group: 'block',
      code: true,
      defining: true,
      parseDOM: [{ tag: 'pre', preserveWhitespace: 'full' }],
      toDOM: () => ['pre', ['code', 0]],
    },
    bullet_list: { content: 'list_item+', group: 'block', parseDOM: [{ tag: 'ul' }], toDOM: () => ['ul', 0] },
    ordered_list: {
      content: 'list_item+',
      group: 'block',
      attrs: { order: { default: 1 } },
      parseDOM: [{ tag: 'ol' }],
      toDOM: (node) => ['ol', { start: node.attrs.order }, 0],
    },
    list_item: { content: 'paragraph block*', parseDOM: [{ tag: 'li' }], toDOM: () => ['li', 0] },
    text: { group: 'inline' },
    image: {
      inline: true,
      attrs: { src: {}, alt: { default: '' }, title: { default: '' }, width: {}, height: {} },
      group: 'inline',
      draggable: true,
      parseDOM: [{ tag: 'img', getAttrs: (dom) => ({ src: (dom as HTMLImageElement).src, alt: (dom as HTMLImageElement).alt, title: (dom as HTMLImageElement).title, width: (dom as HTMLImageElement).width, height: (dom as HTMLImageElement).height }) }],
      toDOM: (node) => ['img', node.attrs],
    },
    hard_break: { inline: true, group: 'inline', selectable: false, parseDOM: [{ tag: 'br' }], toDOM: () => ['br'] },
    table: { content: 'table_row+', group: 'block', parseDOM: [{ tag: 'table' }], toDOM: () => ['table', 0] },
    table_row: { content: '(table_cell | table_header)*', parseDOM: [{ tag: 'tr' }], toDOM: () => ['tr', 0] },
    table_cell: { content: 'block+', attrs: { colspan: { default: 1 }, rowspan: { default: 1 } }, parseDOM: [{ tag: 'td' }], toDOM: () => ['td', 0] },
    table_header: { content: 'block+', attrs: { colspan: { default: 1 }, rowspan: { default: 1 } }, parseDOM: [{ tag: 'th' }], toDOM: () => ['th', 0] },
  },
  marks: {
    link: {
      attrs: { href: {}, title: { default: '' } },
      inclusive: false,
      parseDOM: [{ tag: 'a[href]', getAttrs: (dom) => ({ href: (dom as HTMLAnchorElement).href, title: (dom as HTMLAnchorElement).title }) }],
      toDOM: (node) => ['a', node.attrs],
    },
    em: { parseDOM: [{ tag: 'i' }, { tag: 'em' }, { style: 'font-style=italic' }], toDOM: () => ['em'] },
    strong: { parseDOM: [{ tag: 'b' }, { tag: 'strong' }, { style: 'font-weight', getAttrs: (v) => /^(bold|bolder|[6-9]\d{2})$/.test(v as string) && null }], toDOM: () => ['strong'] },
    code: { parseDOM: [{ tag: 'code' }], toDOM: () => ['code'] },
    underline: { parseDOM: [{ tag: 'u' }, { style: 'text-decoration=underline' }], toDOM: () => ['u'] },
    strikethrough: { parseDOM: [{ tag: 's' }, { tag: 'del' }, { style: 'text-decoration=line-through' }], toDOM: () => ['s'] },
    highlight: { attrs: { color: { default: '#ffff00' } }, parseDOM: [{ tag: 'mark', getAttrs: (dom) => ({ color: (dom as HTMLElement).style.backgroundColor || '#ffff00' }) }], toDOM: (node) => ['mark', { style: `background-color: ${node.attrs.color}` }] },
  },
});

// Code schema for code artifacts
export const codeSchema = new Schema({
  nodes: {
    doc: { content: 'line+' },
    line: { content: 'text*', group: 'block' },
    text: { group: 'inline' },
  },
  marks: {},
});

// Spreadsheet schema
export const spreadsheetSchema = new Schema({
  nodes: {
    doc: { content: 'sheet+' },
    sheet: { content: 'row+', attrs: { name: {} } },
    row: { content: 'cell+' },
    cell: { content: 'text*', attrs: { formula: { default: '' }, format: { default: 'general' } } },
    text: { group: 'inline' },
  },
  marks: {
    bold: { parseDOM: [{ tag: 'b' }], toDOM: () => ['b'] },
    italic: { parseDOM: [{ tag: 'i' }], toDOM: () => ['i'] },
  },
});

// Kanban schema
export const kanbanSchema = new Schema({
  nodes: {
    doc: { content: 'column+' },
    column: { content: 'card+', attrs: { id: {}, title: {}, color: { default: '#6366f1' } } },
    card: { content: 'block+', attrs: { id: {}, assignee: { default: '' }, labels: { default: '' }, dueDate: { default: '' } } },
    paragraph: { content: 'inline*', group: 'block' },
    text: { group: 'inline' },
  },
  marks: {},
});

// Whiteboard schema
export const whiteboardSchema = new Schema({
  nodes: {
    doc: { content: 'shape*' },
    shape: {
      attrs: {
        id: {},
        type: { default: 'rect' },
        x: { default: 0 },
        y: { default: 0 },
        width: { default: 100 },
        height: { default: 100 },
        rotation: { default: 0 },
        fill: { default: '#ffffff' },
        stroke: { default: '#000000' },
        strokeWidth: { default: 2 },
        opacity: { default: 1 },
        text: { default: '' },
        fontSize: { default: 14 },
        fontFamily: { default: 'system-ui' },
      },
      group: 'block',
      selectable: true,
      draggable: true,
    },
  },
  marks: {},
});

export type DocumentSchema = typeof documentSchema;
export type CodeSchema = typeof codeSchema;
export type SpreadsheetSchema = typeof spreadsheetSchema;
export type KanbanSchema = typeof kanbanSchema;
export type WhiteboardSchema = typeof whiteboardSchema;