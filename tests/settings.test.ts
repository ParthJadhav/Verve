import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { parseSettings, themeVariables } from '../src/settings.ts';
import {
  formatShortcut,
  record,
  type RecorderKey,
} from '../src/routes/Settings/lib/recorder.ts';

const press = (key: string, code: string, held = '') => {
  const event: RecorderKey = {
    key,
    code,
    metaKey: held.includes('⌘'),
    ctrlKey: held.includes('⌃'),
    altKey: held.includes('⌥'),
    shiftKey: held.includes('⇧'),
  };
  return record(event);
};

test('a mistake in a settings file reads as no settings', () => {
  for (const text of ['', '{"primary_bg_color": "#000",}', '[]', 'null', '1'])
    assert.deepEqual(parseSettings(text), {}, text);
  assert.deepEqual(parseSettings('{"a": 1}'), { a: 1 });
});

test('every colour in a published theme is applied', () => {
  const file = new URL(
    '../docs/themes/theme-default/theme.json',
    import.meta.url
  );
  const theme = parseSettings(readFileSync(file, 'utf8'));
  const css = readFileSync(
    new URL('../src/style.css', import.meta.url),
    'utf8'
  );
  const variables = themeVariables(theme);
  assert.equal(variables.length, Object.keys(theme).length);
  for (const [name] of variables) assert.ok(css.includes(`${name}:`), name);
  assert.deepEqual(themeVariables({ dark_overlay: 3, other: 'red' }), []);
});

test('holding three modifiers waits for a key instead of saving them', () => {
  assert.deepEqual(press('Shift', 'ShiftLeft', '⌘⌥⇧'), {
    kind: 'pending',
    keys: ['Command', 'Alt', 'Shift'],
  });
  assert.deepEqual(press('˚', 'KeyK', '⌘⌥⇧'), {
    kind: 'done',
    keys: ['Command', 'Alt', 'Shift', 'K'],
  });
});

test('number, space and function keys can be recorded', () => {
  const keys = (recording: ReturnType<typeof record>) =>
    recording.kind === 'done' && recording.keys.join('+');
  assert.equal(keys(press('!', 'Digit1', '⌘⇧')), 'Command+Shift+1');
  assert.equal(keys(press(' ', 'Space', '⌥')), 'Alt+Space');
  assert.equal(keys(press('F5', 'F5')), 'F5');
});

test('keys that would break typing are not recorded', () => {
  assert.deepEqual(press('a', 'KeyA'), { kind: 'pending', keys: [] });
  assert.deepEqual(press('A', 'KeyA', '⇧'), {
    kind: 'pending',
    keys: ['Shift'],
  });
  assert.deepEqual(press('Escape', 'Escape'), { kind: 'cancel' });
});

test('shortcuts display with macOS symbols', () => {
  assert.equal(formatShortcut(['Command', 'Alt', '1']), '⌘ + ⌥ + 1');
});
