import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  isActivation,
  isReveal,
  moveSelection,
  navigationDelta,
  returnAction,
  type LauncherState,
} from '../src/routes/App/lib/launcher.ts';

const safari = '/Applications/Safari.app';
const preview = '/Applications/Safari Technology Preview.app';
const act = (overrides: Partial<LauncherState>) =>
  returnAction({
    query: 'saf',
    resultsQuery: 'saf',
    results: [safari, preview],
    resultType: 1,
    selected: 0,
    searching: false,
    ...overrides,
  });
const none = { kind: 'none' };

test('arrow keys: empty lists select nothing, others wrap', () => {
  assert.deepEqual(
    [
      [-1, 0, 1],
      [3, 0, -1],
      [0, 3, 1],
      [2, 3, 1],
      [0, 3, -1],
      [-1, 3, -1],
      [7, 3, 1],
    ].map(([selected, count, delta]) => moveSelection(selected, count, delta)),
    [-1, -1, 1, 0, 2, 2, 0]
  );
});

test('↑/↓ and Ctrl-P/Ctrl-N navigate; plain letters and IME do not', () => {
  assert.deepEqual(
    [
      { key: 'ArrowDown' },
      { key: 'ArrowUp' },
      { key: 'n', ctrlKey: true },
      { key: 'p', ctrlKey: true },
      { key: 'n' },
      { key: 'ArrowDown', metaKey: true },
      { key: 'ArrowDown', isComposing: true },
    ].map(navigationDelta),
    [1, -1, 1, -1, 0, 0, 0]
  );
});

test('only a plain, non-repeated Return activates', () => {
  assert.equal(isActivation({ key: 'Enter' }), true);
  assert.equal(isActivation({ key: 'Enter', repeat: true }), false);
  assert.equal(isActivation({ key: 'Enter', isComposing: true }), false);
  assert.equal(isActivation({ key: 'Enter', metaKey: true }), false);
  assert.equal(isActivation({ key: 'Enter', shiftKey: true }), false);
});

test('only a non-repeated Return with ⌘ alone reveals', () => {
  const key = { key: 'Enter', metaKey: true };
  assert.equal(isReveal(key), true);
  assert.equal(isReveal({ key: 'Enter' }), false);
  assert.equal(isReveal({ key: 'r', metaKey: true }), false);
  for (const other of [
    'repeat',
    'isComposing',
    'ctrlKey',
    'altKey',
    'shiftKey',
  ])
    assert.equal(isReveal({ ...key, [other]: true }), false, other);
});

test('Return opens the highlighted result of the current query only', () => {
  assert.deepEqual(act({ selected: 1 }), { kind: 'open', path: preview });
  assert.deepEqual(act({ selected: -1 }), { kind: 'open', path: safari });
  assert.deepEqual(act({ query: 'safari' }), none); // stale results
  assert.deepEqual(act({ searching: true }), none);
  assert.deepEqual(act({ results: [], selected: -1 }), none);
  assert.deepEqual(act({ query: ' ', resultsQuery: ' ' }), none);
});

test('slash queries search once, then open the highlighted file', () => {
  const file = '/Users/me/Documents/notes.md';
  const pending = { query: '/notes', resultsQuery: null, results: [] };
  assert.deepEqual(act(pending), { kind: 'search', query: '/notes' });
  assert.deepEqual(act({ ...pending, searching: true }), none);
  for (const query of ['/', '//', '/ ', '// ', '/ /'])
    assert.deepEqual(act({ ...pending, query }), none, `query "${query}"`);
  for (const query of ['//notes', '/ notes '])
    assert.deepEqual(act({ ...pending, query }), { kind: 'search', query });
  const loaded = { query: '/notes', resultsQuery: '/notes', results: [file] };
  assert.deepEqual(act({ ...loaded, resultType: 2 }), {
    kind: 'open',
    path: file,
  });
  assert.deepEqual(act({ ...loaded, query: '/note' }), {
    kind: 'search',
    query: '/note',
  });
});

test('Return copies a calculator answer instead of opening it', () => {
  const calc = {
    query: '2+2',
    resultsQuery: '2+2',
    results: ['4'],
    resultType: 3,
  };
  assert.deepEqual(act(calc), { kind: 'copy', value: '4' });
});
