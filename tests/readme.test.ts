import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8');

// GitHub drops emoji and punctuation from a heading's anchor.
const anchor = (heading: string) =>
  heading
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N} _-]/gu, '')
    .replace(/ /g, '-');

test('links within the README lead to a heading', () => {
  const headings = [...readme.matchAll(/^#+ (.+)$/gm)].map(([, text]) =>
    anchor(text)
  );
  for (const [, target] of readme.matchAll(/\]\(#([^)]*)\)/g))
    assert.ok(headings.includes(decodeURIComponent(target)), `#${target}`);
});
