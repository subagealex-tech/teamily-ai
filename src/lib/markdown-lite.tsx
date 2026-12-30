import React from 'react';

export interface MarkdownOptions {
  onWikilink?: (title: string) => void;
  resolveWikilink?: (title: string) => { exists: boolean; kind?: string } | null;
  onTaskToggle?: (lineIndex: number, checked: boolean) => void;
}

function isSafeUrl(url: string): boolean {
  const trimmed = url.trim();
  return /^(https?:\/\/|mailto:|#|\/)/i.test(trimmed) && !/^\s*javascript:/i.test(trimmed);
}

function renderInline(text: string, keyPrefix: string, options?: MarkdownOptions): React.ReactNode {
  const regex = /(\[\[[^\]]+\]\]|\[[^\]]*\]\([^)\s]+\)|\*\*[^*]+\*\*|~~[^~]+~~|(?<!\*)\*[^*\n]+\*(?!\*|`)|`[^`\n]+`)/g;
  const nodes: React.ReactNode[] = [];
  let last = 0;
  let match: RegExpExecArray | null;
  let index = 0;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > last) nodes.push(text.slice(last, match.index));
    const token = match[0];
    const key = `${keyPrefix}-${index++}`;
    if (token.startsWith('[[') && token.endsWith(']]')) {
      const inner = token.slice(2, -2);
      const [title, alias] = inner.split('|');
      const cleanTitle = title.trim();
      const label = (alias || title).trim();
      const resolved = options?.resolveWikilink ? options.resolveWikilink(cleanTitle) : null;
      const missing = resolved ? !resolved.exists : false;
      const className = missing
        ? 'inline-flex items-center rounded-md border border-dashed border-primary/40 bg-primary/5 px-1.5 py-0.5 text-[0.9em] font-medium text-primary/80 hover:bg-primary/10 hover:text-primary transition-colors cursor-pointer'
        : 'inline-flex items-center rounded-md bg-primary/10 px-1.5 py-0.5 text-[0.9em] font-medium text-primary hover:bg-primary/20 transition-colors cursor-pointer';

      if (options?.onWikilink) {
        nodes.push(
          <button
            type="button"
            key={key}
            onClick={() => options.onWikilink!(cleanTitle)}
            className={className}
            title={missing ? `Create "${cleanTitle}"` : `Open ${label}`}
          >
            {label}
          </button>,
        );
      } else {
        nodes.push(
          <span key={key} className="mx-0.5 rounded-md bg-primary/10 px-1.5 py-0.5 font-medium text-primary">
            {label}
          </span>,
        );
      }
    } else if (token.startsWith('[')) {
      const link = token.match(/^\[([^\]]*)\]\(([^)]*)\)$/);
      if (link && isSafeUrl(link[2])) {
        nodes.push(
          <a key={key} href={link[2]} target="_blank" rel="noreferrer" className="font-medium text-primary underline decoration-primary/40 underline-offset-2 hover:decoration-primary">
            {link[1] || link[2]}
          </a>,
        );
      } else {
        nodes.push(token);
      }
    } else if (token.startsWith('**')) {
      nodes.push(
        <strong key={key} className="font-semibold text-foreground">
          {token.slice(2, -2)}
        </strong>,
      );
    } else if (token.startsWith('~~')) {
      nodes.push(
        <span key={key} className="text-muted-foreground line-through">
          {token.slice(2, -2)}
        </span>,
      );
    } else if (token.startsWith('`')) {
      nodes.push(
        <code key={key} className="rounded-md border border-border/60 bg-muted px-1.5 py-0.5 font-mono text-[0.85em] text-foreground">
          {token.slice(1, -1)}
        </code>,
      );
    } else if (token.startsWith('*')) {
      nodes.push(
        <em key={key} className="italic">
          {token.slice(1, -1)}
        </em>,
      );
    }
    last = match.index + token.length;
  }

  if (last < text.length) nodes.push(text.slice(last));
  return nodes;
}

function isTableDivider(line: string): boolean {
  const trimmed = line.trim();
  return /^\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)+\|?$/.test(trimmed);
}

function splitTableRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((cell) => cell.trim());
}

export function renderMarkdown(content: string | null | undefined, options?: MarkdownOptions): React.ReactNode {
  if (!content?.trim()) return <p className="text-sm text-muted-foreground">No content yet.</p>;

  const lines = content.replace(/\r\n/g, '\n').split('\n');
  const blocks: React.ReactNode[] = [];
  let index = 0;
  let blockKey = 0;

  const push = (node: React.ReactNode) => blocks.push(<React.Fragment key={`block-${blockKey++}`}>{node}</React.Fragment>);

  const isSpecialStart = (line: string) =>
    /^(#{1,6})\s/.test(line) ||
    /^\s*>\s?/.test(line) ||
    /^\s*(?:[-*+]|\d+\.)\s+/.test(line) ||
    /^\s*---+\s*$/.test(line) ||
    /^\s*```/.test(line) ||
    (line.includes('|') && isTableDivider(lines[index + 1] || ''));

  while (index < lines.length) {
    const line = lines[index];
    const currentLineIndex = index;

    if (!line.trim()) {
      index++;
      continue;
    }

    if (line.trim().startsWith('```')) {
      const language = line.trim().slice(3).trim();
      const codeLines: string[] = [];
      index++;
      while (index < lines.length && !lines[index].trim().startsWith('```')) {
        codeLines.push(lines[index]);
        index++;
      }
      if (index < lines.length) index++;
      push(
        <div key={blockKey} className="overflow-hidden rounded-xl border border-border/70 bg-muted/60">
          {language && (
            <div className="flex items-center justify-between border-b border-border/60 bg-muted px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              <span>{language}</span>
            </div>
          )}
          <pre className="overflow-x-auto p-3.5 text-xs leading-relaxed text-foreground">
            <code>{codeLines.join('\n')}</code>
          </pre>
        </div>,
      );
      continue;
    }

    if (/^\s*---+\s*$/.test(line)) {
      push(<hr key={blockKey} className="my-5 border-border/80" />);
      index++;
      continue;
    }

    if (line.includes('|') && isTableDivider(lines[index + 1] || '')) {
      const headers = splitTableRow(line);
      index += 2;
      const rows: string[][] = [];
      while (index < lines.length && lines[index].includes('|') && lines[index].trim()) {
        rows.push(splitTableRow(lines[index]));
        index++;
      }
      push(
        <div key={blockKey} className="overflow-x-auto rounded-xl border border-border/70">
          <table className="w-full border-collapse text-left text-xs">
            <thead className="bg-muted/70">
              <tr>
                {headers.map((h, i) => (
                  <th key={i} className="border-b border-border/70 px-3 py-2 font-semibold text-foreground">
                    {renderInline(h, `th${blockKey}-${i}`, options)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, rIdx) => (
                <tr key={rIdx} className="border-b border-border/40 last:border-0 hover:bg-muted/30">
                  {headers.map((_, cIdx) => (
                    <td key={cIdx} className="px-3 py-2 align-top text-foreground/90">
                      {renderInline(row[cIdx] || '', `td${blockKey}-${rIdx}-${cIdx}`, options)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
      continue;
    }

    const heading = line.match(/^(#{1,6})\s+(.*)$/);
    if (heading) {
      const level = heading[1].length;
      const text = heading[2].replace(/\s+#+$/, '').trim();
      const className =
        level === 1
          ? 'text-xl font-bold tracking-tight text-foreground mt-5 mb-2.5 first:mt-0'
          : level === 2
            ? 'text-base font-semibold text-foreground mt-5 mb-2 pb-1 border-b border-border/50 first:mt-0'
            : level === 3
              ? 'text-sm font-semibold text-foreground mt-4 mb-1.5 first:mt-0'
              : 'text-xs font-semibold uppercase tracking-wide text-muted-foreground mt-3 mb-1 first:mt-0';
      push(
        level === 1 ? (
          <h1 key={blockKey} className={className}>{renderInline(text, `h${blockKey}`, options)}</h1>
        ) : level === 2 ? (
          <h2 key={blockKey} className={className}>{renderInline(text, `h${blockKey}`, options)}</h2>
        ) : level === 3 ? (
          <h3 key={blockKey} className={className}>{renderInline(text, `h${blockKey}`, options)}</h3>
        ) : (
          <h4 key={blockKey} className={className}>{renderInline(text, `h${blockKey}`, options)}</h4>
        ),
      );
      index++;
      continue;
    }

    if (/^\s*>\s?/.test(line)) {
      const quoteLines: string[] = [];
      while (index < lines.length && /^\s*>\s?/.test(lines[index])) {
        quoteLines.push(lines[index].replace(/^\s*>\s?/, ''));
        index++;
      }
      push(
        <blockquote key={blockKey} className="rounded-r-lg border-l-4 border-primary/50 bg-primary/5 px-3.5 py-2 text-sm italic leading-relaxed text-muted-foreground">
          {renderInline(quoteLines.join(' '), `q${blockKey}`, options)}
        </blockquote>,
      );
      continue;
    }

    const listMatch = line.match(/^(\s*)([-*+]|\d+\.)\s+(.*)$/);
    if (listMatch) {
      const ordered = /\d+\./.test(listMatch[2]);
      const items: { text: string; lineIdx: number; indent: number }[] = [];
      while (index < lines.length) {
        const m = lines[index].match(/^(\s*)([-*+]|\d+\.)\s+(.*)$/);
        if (!m) break;
        items.push({ text: m[3], lineIdx: index, indent: Math.floor(m[1].length / 2) });
        index++;
      }
      push(
        <ul key={blockKey} className={`${ordered ? 'list-decimal' : 'list-disc'} my-1.5 space-y-1.5 pl-5 text-sm leading-relaxed text-foreground/90 marker:text-muted-foreground`}>
          {items.map((item, itemIndex) => {
            const taskMatch = item.text.match(/^\[([ xX])\]\s+(.*)$/);
            const style = item.indent > 0 ? { marginLeft: `${Math.min(item.indent, 4) * 14}px` } : undefined;
            if (taskMatch) {
              const checked = taskMatch[1].toLowerCase() === 'x';
              return (
                <li key={itemIndex} className="flex items-start gap-2.5 list-none -ml-5" style={style}>
                  <input
                    type="checkbox"
                    checked={checked}
                    readOnly={!options?.onTaskToggle}
                    onChange={options?.onTaskToggle ? (e) => options.onTaskToggle!(item.lineIdx, e.target.checked) : undefined}
                    className={`mt-1 h-3.5 w-3.5 shrink-0 rounded border-border accent-primary ${options?.onTaskToggle ? 'cursor-pointer' : 'cursor-default'}`}
                  />
                  <span className={checked ? 'text-muted-foreground line-through' : ''}>
                    {renderInline(taskMatch[2], `task${blockKey}-${itemIndex}`, options)}
                  </span>
                </li>
              );
            }
            return (
              <li key={itemIndex} style={style}>
                {renderInline(item.text, `li${blockKey}-${itemIndex}`, options)}
              </li>
            );
          })}
        </ul>,
      );
      void currentLineIndex;
      continue;
    }

    const paragraph: string[] = [];
    while (index < lines.length && lines[index].trim() && !isSpecialStart(lines[index])) {
      paragraph.push(lines[index].trim());
      index++;
    }
    if (paragraph.length) {
      push(
        <p key={blockKey} className="my-2 text-sm leading-6 text-foreground/90 first:mt-0 last:mb-0">
          {renderInline(paragraph.join(' '), `p${blockKey}`, options)}
        </p>,
      );
    } else {
      index++;
    }
  }

  return <div className="sb-markdown">{blocks}</div>;
}
