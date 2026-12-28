import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import * as settings from '../src/settings.ts';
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

test('the menu bar icon shows unless it was explicitly hidden', () => {
  const { completePreferences } = settings;
  const shown = (saved: Record<string, unknown>) =>
    completePreferences(saved).menu_bar_icon;
  assert.equal(shown({}), true);
  for (const value of [true, null, 0, 'false'])
    assert.equal(shown({ menu_bar_icon: value }), true, String(value));
  assert.equal(shown({ menu_bar_icon: false }), false);
});

test('only a real start at login choice is kept', () => {
  const { completePreferences } = settings;
  assert.ok(!('launch_on_login' in completePreferences({})));
  for (const value of [null, 1, 'true'])
    assert.ok(
      !('launch_on_login' in completePreferences({ launch_on_login: value })),
      String(value)
    );
  for (const value of [true, false]) {
    const saved = { shortcut: 'F5', launch_on_login: value, other: 1 };
    assert.deepEqual(completePreferences(saved), {
      ...saved,
      menu_bar_icon: true,
    });
  }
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

test('releases and repeats only update the modifiers shown', () => {
  const control = {
    code: 'KeyA',
    key: 'a',
    metaKey: false,
    ctrlKey: true,
    altKey: false,
    shiftKey: false,
  };
  const pending = { kind: 'pending', keys: ['Control'] };
  assert.deepEqual(record({ ...control, type: 'keyup' }), pending);
  assert.deepEqual(
    record({ ...control, type: 'keydown', repeat: true }),
    pending
  );
  assert.deepEqual(record({ ...control, type: 'keydown', repeat: false }), {
    kind: 'done',
    keys: ['Control', 'A'],
  });

  const f5 = { ...control, key: 'F5', code: 'F5', ctrlKey: false };
  assert.deepEqual(record({ ...f5, type: 'keyup' }), {
    kind: 'pending',
    keys: [],
  });
});

test('shortcuts display with macOS symbols', () => {
  assert.equal(formatShortcut(['Command', 'Alt', '1']), '⌘ + ⌥ + 1');
});
