import React from 'react';

function renderInline(text: string, keyPrefix: string): React.ReactNode {
  const regex = /(\[\[[^\]]+\]\]|\[[^\]]*\]\([^)\s]+\)|\*\*[^*]+\*\*|(?<!\*)\*[^*\n]+\*(?!\*|`)|`[^`\n]+`)/g;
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
      nodes.push(
        <span key={key} className="mx-0.5 rounded-md bg-primary/10 px-1.5 py-0.5 text-primary">
          {alias?.trim() || title.trim()}
        </span>,
      );
    } else if (token.startsWith('[')) {
      const link = token.match(/^\[([^\]]*)\]\(([^)]*)\)$/);
      if (link) {
        nodes.push(
          <a key={key} href={link[2]} target="_blank" rel="noreferrer" className="text-primary underline underline-offset-2">
            {link[1]}
          </a>,
        );
      }
    } else if (token.startsWith('**')) {
      nodes.push(
        <strong key={key} className="font-semibold text-foreground">
          {token.slice(2, -2)}
        </strong>,
      );
    } else if (token.startsWith('`')) {
      nodes.push(
        <code key={key} className="rounded bg-muted px-1.5 py-0.5 font-mono text-[0.85em]">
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

export function renderMarkdown(content: string | null | undefined): React.ReactNode {
  if (!content?.trim()) return <p className="text-sm text-muted-foreground">No content yet.</p>;

  const lines = content.replace(/\r\n/g, '\n').split('\n');
  const blocks: React.ReactNode[] = [];
  let index = 0;
  let blockKey = 0;

  const push = (node: React.ReactNode) => blocks.push(<React.Fragment key={`block-${blockKey++}`}>{node}</React.Fragment>);

  while (index < lines.length) {
    const line = lines[index];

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
      index++;
      push(
        <pre key={blockKey} className="overflow-x-auto rounded-xl bg-muted p-4 text-xs leading-relaxed">
          {language ? <code className={`language-${language}`}>{codeLines.join('\n')}</code> : <code>{codeLines.join('\n')}</code>}
        </pre>,
      );
      continue;
    }

    if (/^\s*---+\s*$/.test(line)) {
      push(<hr key={blockKey} className="my-4 border-border" />);
      index++;
      continue;
    }

    const heading = line.match(/^(#{1,4})\s+(.*)$/);
    if (heading) {
      const level = heading[1].length;
      const text = heading[2].trim();
      const className =
        level === 1
          ? 'text-xl font-bold mt-4 mb-2'
          : level === 2
            ? 'text-lg font-semibold mt-4 mb-2'
            : level === 3
              ? 'text-base font-semibold mt-3 mb-1'
              : 'text-sm font-semibold mt-2 mb-1';
      push(
        level === 1 ? (
          <h1 key={blockKey} className={`${className} first:mt-0`}>{renderInline(text, `h${blockKey}`)}</h1>
        ) : level === 2 ? (
          <h2 key={blockKey} className={`${className} first:mt-0`}>{renderInline(text, `h${blockKey}`)}</h2>
        ) : level === 3 ? (
          <h3 key={blockKey} className={`${className} first:mt-0`}>{renderInline(text, `h${blockKey}`)}</h3>
        ) : (
          <h4 key={blockKey} className={`${className} first:mt-0`}>{renderInline(text, `h${blockKey}`)}</h4>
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
        <blockquote key={blockKey} className="border-l-2 border-primary/40 pl-3 italic text-muted-foreground">
          {renderInline(quoteLines.join(' '), `q${blockKey}`)}
        </blockquote>,
      );
      continue;
    }

    const listMatch = line.match(/^\s*([-*]|\d+\.)\s+/);
    if (listMatch) {
      const ordered = /^\s*\d+\./.test(line);
      const items: string[] = [];
      while (index < lines.length && /^\s*(?:[-*]|\d+\.)\s+/.test(lines[index])) {
        items.push(lines[index].replace(/^\s*(?:[-*]|\d+\.)\s+/, ''));
        index++;
      }
      const Tag = ordered ? 'ol' : 'ul';
      push(
        <Tag key={blockKey} className={ordered ? 'ml-4 list-decimal space-y-1' : 'ml-4 list-disc space-y-1'}>
          {items.map((item, itemIndex) => (
            <li key={itemIndex}>{renderInline(item, `li${blockKey}-${itemIndex}`)}</li>
          ))}
        </Tag>,
      );
      continue;
    }

    const paragraph: string[] = [];
    while (
      index < lines.length &&
      lines[index].trim() &&
      !/^(#{1,4})\s/.test(lines[index]) &&
      !/^\s*>\s?/.test(lines[index]) &&
      !/^\s*(?:[-*]|\d+\.)\s+/.test(lines[index]) &&
      !/^\s*---+\s*$/.test(lines[index]) &&
      !/^\s*```/.test(lines[index])
    ) {
      paragraph.push(lines[index].trim());
      index++;
    }
    push(
      <p key={blockKey} className="text-sm leading-relaxed text-foreground/90">
        {renderInline(paragraph.join(' '), `p${blockKey}`)}
      </p>,
    );
  }

  return <div className="space-y-2">{blocks}</div>;
}