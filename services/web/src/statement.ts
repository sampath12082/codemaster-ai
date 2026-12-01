import { splitTopLevel } from './signature';
import type { Example } from './types';

// Turns the statement text and the examples into a layout. Nothing here adds content: it only groups what
// the question already has. The text is never parsed as HTML; the page renders each piece as plain text.

export type Block = { kind: 'paragraph'; text: string } | { kind: 'list'; items: string[] };

const BULLET = /^\s*(?:[-*•])\s+(.*)$/;

/**
 * Groups the statement into paragraphs and bullet lists. A line that starts with "- ", "* " or "• " is a
 * list item; consecutive lines of other text form one paragraph. Blank lines end a block.
 */
export function statementBlocks(text: string): Block[] {
  const blocks: Block[] = [];
  let paragraph: string[] = [];
  let list: string[] | null = null;

  const flushParagraph = () => {
    if (paragraph.length > 0) blocks.push({ kind: 'paragraph', text: paragraph.join(' ') });
    paragraph = [];
  };
  const flushList = () => {
    if (list && list.length > 0) blocks.push({ kind: 'list', items: list });
    list = null;
  };

  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (line === '') {
      flushParagraph();
      flushList();
      continue;
    }
    const bullet = BULLET.exec(raw);
    if (bullet) {
      flushParagraph();
      if (!list) list = [];
      list.push(bullet[1].trim());
      continue;
    }
    flushList();
    paragraph.push(line);
  }
  flushParagraph();
  flushList();
  return blocks;
}

/** One example input as name and value pairs: "n = 1234" gives n = 1234. Null when the input has another shape. */
export function parseExampleInput(input: string): { key: string; value: string }[] | null {
  const pairs: { key: string; value: string }[] = [];
  for (const part of splitTopLevel(input)) {
    const match = /^([A-Za-z_]\w*)\s*=\s*([\s\S]+)$/.exec(part.trim());
    if (!match) return null;
    pairs.push({ key: match[1], value: match[2].trim() });
  }
  return pairs.length > 0 ? pairs : null;
}

export interface ExampleTable {
  columns: string[]; // input names, then Output, then Explanation when any example has one
  rows: string[][];
}

/**
 * A table of the examples when every example's input names the same inputs in the same order. Otherwise null,
 * and the examples are shown as text. The table never invents a value: each cell is taken from an example.
 */
export function examplesTable(examples: Example[]): ExampleTable | null {
  if (examples.length === 0) return null;
  const parsed = examples.map((ex) => parseExampleInput(ex.input));
  if (parsed.some((p) => p === null)) return null;
  const keys = (parsed[0] as { key: string }[]).map((p) => p.key);
  for (const pairs of parsed) {
    if (!pairs || pairs.map((p) => p.key).join('|') !== keys.join('|')) return null;
  }
  const hasExplanation = examples.some((ex) => Boolean(ex.explanation));
  const columns = [...keys, 'Output', ...(hasExplanation ? ['Explanation'] : [])];
  const rows = examples.map((ex, i) => {
    const values = (parsed[i] as { value: string }[]).map((p) => p.value);
    return [...values, ex.output, ...(hasExplanation ? [ex.explanation ?? ''] : [])];
  });
  return { columns, rows };
}

/** Splits text at backticks: odd parts are code. Rendered as elements, never as HTML. */
export function inlineParts(text: string): { code: boolean; text: string }[] {
  return text.split('`').map((part, i) => ({ code: i % 2 === 1, text: part })).filter((p) => p.text !== '');
}
