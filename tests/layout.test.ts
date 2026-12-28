import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const component = (path: string) =>
  readFileSync(
    new URL(`../src/routes/${path}.svelte`, import.meta.url),
    'utf8'
  );

test('search and footer keep their padding inside the launcher', () => {
  const search = component('App/lib/SearchBar');
  assert.match(search, /placeholder="Search"/);
  assert.match(search, /box-sizing: border-box/);
  const footer = component('App/lib/Footer');
  assert.match(footer, /margin: 0;/);
  assert.match(footer, /padding: 6px 16px/);
});

test('long result names can use space left by the path', () => {
  const row = component('App/lib/FileSearchResult');
  assert.doesNotMatch(row, /width: 250px/);
  assert.match(row, /\.resultContent\s*\{[^}]*flex: 1 1 auto/);
  assert.match(row, /\.resultPathDiv\s*\{[^}]*max-width: 40%/);
  assert.match(row, /title=\{filePath\}/);
});

test('switches show keyboard focus and respect reduced motion', () => {
  const slider = component('Settings/lib/CheckBox');
  assert.match(slider, /:focus-visible\s*\+\s*\.slider/);
  assert.match(slider, /prefers-reduced-motion: reduce[^}]*transition: none/);
});
