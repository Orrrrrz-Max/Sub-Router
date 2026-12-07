import React, { useMemo, useState } from 'react';
import { Check, Copy } from 'lucide-react';

/**
 * Small, dependency-free markdown renderer for agent output.
 *
 * Deliberately no `dangerouslySetInnerHTML`: model output is untrusted text,
 * and the site ships without a markdown library, so this walks the string and
 * returns React nodes. Covers what models actually emit — fenced code,
 * headings, lists, quotes, tables, rules and inline emphasis.
 */

const INLINE =
  /(`[^`\n]+`)|(\*\*[^*\n]+\*\*)|(__[^_\n]+__)|(\*[^*\n]+\*)|(_[^_\n]+_)|(~~[^~\n]+~~)|(\[[^\]\n]+\]\((?:https?:\/\/|mailto:)[^)\s]+\))/g;

function renderInline(text, keyBase) {
  const nodes = [];
  let last = 0;
  let match;
  INLINE.lastIndex = 0;

  while ((match = INLINE.exec(text)) !== null) {
    if (match.index > last) nodes.push(text.slice(last, match.index));
    const token = match[0];
    const key = `${keyBase}-${match.index}`;

    if (token.startsWith('`')) {
      nodes.push(
        <code key={key} className="wa-md__code">
          {token.slice(1, -1)}
        </code>,
      );
    } else if (token.startsWith('**') || token.startsWith('__')) {
      nodes.push(
        <strong key={key}>{token.slice(2, -2)}</strong>,
      );
    } else if (token.startsWith('~~')) {
      nodes.push(<del key={key}>{token.slice(2, -2)}</del>);
    } else if (token.startsWith('*') || token.startsWith('_')) {
      nodes.push(<em key={key}>{token.slice(1, -1)}</em>);
    } else {
      const label = token.slice(1, token.indexOf(']'));
      const href = token.slice(token.indexOf('](') + 2, -1);
      nodes.push(
        <a key={key} href={href} target="_blank" rel="noreferrer noopener">
          {label}
        </a>,
      );
    }
    last = match.index + token.length;
  }

  if (last < text.length) nodes.push(text.slice(last));
  return nodes;
}

function CodeBlock({ lang, code, t }) {
  const [copied, setCopied] = useState(false);

  const copy = () => {
    navigator.clipboard
      ?.writeText(code)
      .then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 1400);
      })
      .catch(() => {});
  };

  return (
    <div className="wa-md__block">
      <div className="wa-md__bar">
        <span>{lang || 'code'}</span>
        <button type="button" onClick={copy} className="wa-md__copy">
          {copied ? <Check size={12} /> : <Copy size={12} />}
          {copied ? t('copied') : t('copy')}
        </button>
      </div>
      <pre className="wa-md__pre">
        <code>{code}</code>
      </pre>
    </div>
  );
}

function isRule(line) {
  return /^\s{0,3}([-*_])\s*(\1\s*){2,}$/.test(line);
}

function isTableDivider(line) {
  return /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)+\|?\s*$/.test(line);
}

const splitRow = (line) =>
  line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((cell) => cell.trim());

function parseBlocks(text, t) {
  const lines = String(text || '').split('\n');
  const blocks = [];
  let i = 0;
  let key = 0;

  while (i < lines.length) {
    const line = lines[i];

    if (!line.trim()) {
      i += 1;
      continue;
    }

    // fenced code
    const fence = line.match(/^\s{0,3}(```+|~~~+)\s*([\w+-]*)/);
    if (fence) {
      const marker = fence[1][0].repeat(3);
      const lang = fence[2] || '';
      const body = [];
      i += 1;
      while (i < lines.length && !new RegExp(`^\\s{0,3}${marker}`).test(lines[i])) {
        body.push(lines[i]);
        i += 1;
      }
      i += 1;
      blocks.push(
        <CodeBlock key={`c${key++}`} lang={lang} code={body.join('\n')} t={t} />,
      );
      continue;
    }

    // heading
    const heading = line.match(/^\s{0,3}(#{1,6})\s+(.*)$/);
    if (heading) {
      const level = Math.min(6, heading[1].length);
      const Tag = `h${level + 1}`;
      blocks.push(
        <Tag key={`h${key++}`} className={`wa-md__h wa-md__h--${level}`}>
          {renderInline(heading[2].replace(/\s+#+\s*$/, ''), `h${key}`)}
        </Tag>,
      );
      i += 1;
      continue;
    }

    if (isRule(line)) {
      blocks.push(<hr key={`r${key++}`} className="wa-md__hr" />);
      i += 1;
      continue;
    }

    // table
    if (line.includes('|') && i + 1 < lines.length && isTableDivider(lines[i + 1])) {
      const head = splitRow(line);
      i += 2;
      const rows = [];
      while (i < lines.length && lines[i].includes('|') && lines[i].trim()) {
        rows.push(splitRow(lines[i]));
        i += 1;
      }
      blocks.push(
        <div key={`t${key++}`} className="wa-md__tablewrap">
          <table className="wa-md__table">
            <thead>
              <tr>
                {head.map((cell, ci) => (
                  <th key={ci}>{renderInline(cell, `th${ci}`)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, ri) => (
                <tr key={ri}>
                  {head.map((_, ci) => (
                    <td key={ci}>{renderInline(row[ci] || '', `td${ri}-${ci}`)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
      continue;
    }

    // blockquote
    if (/^\s{0,3}>/.test(line)) {
      const body = [];
      while (i < lines.length && /^\s{0,3}>/.test(lines[i])) {
        body.push(lines[i].replace(/^\s{0,3}>\s?/, ''));
        i += 1;
      }
      blocks.push(
        <blockquote key={`q${key++}`} className="wa-md__quote">
          {parseBlocks(body.join('\n'), t)}
        </blockquote>,
      );
      continue;
    }

    // lists
    const bullet = line.match(/^(\s*)([-*+])\s+(.*)$/);
    const ordered = line.match(/^(\s*)(\d+)[.)]\s+(.*)$/);
    if (bullet || ordered) {
      const items = [];
      const orderedList = Boolean(ordered);
      while (i < lines.length) {
        const hits =
          lines[i].match(/^(\s*)([-*+])\s+(.*)$/) ||
          lines[i].match(/^(\s*)(\d+)[.)]\s+(.*)$/);
        if (!hits) break;
        items.push({ depth: Math.floor(hits[1].length / 2), text: hits[3] });
        i += 1;
      }
      const Tag = orderedList ? 'ol' : 'ul';
      blocks.push(
        <Tag key={`l${key++}`} className="wa-md__list">
          {items.map((item, index) => (
            <li
              key={index}
              className="wa-md__li"
              style={item.depth ? { marginLeft: `${item.depth * 16}px` } : undefined}
            >
              {renderInline(item.text, `li${index}`)}
            </li>
          ))}
        </Tag>,
      );
      continue;
    }

    // paragraph
    const para = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !/^\s{0,3}(```|~~~|>|#{1,6}\s)/.test(lines[i]) &&
      !/^(\s*)([-*+]|\d+[.)])\s+/.test(lines[i]) &&
      !isRule(lines[i])
    ) {
      para.push(lines[i]);
      i += 1;
    }
    blocks.push(
      <p key={`p${key++}`} className="wa-md__p">
        {para.map((row, ri) => (
          <React.Fragment key={ri}>
            {ri > 0 && <br />}
            {renderInline(row, `p${key}-${ri}`)}
          </React.Fragment>
        ))}
      </p>,
    );
  }

  return blocks;
}

export default function MarkdownLite({ text, t }) {
  const blocks = useMemo(() => parseBlocks(text, t), [text, t]);
  return <div className="wa-md">{blocks}</div>;
}
