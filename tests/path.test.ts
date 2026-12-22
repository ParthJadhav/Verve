import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getDisplayName } from '../src/utils/path.ts';

test('only the .app extension is hidden from a result name', () => {
  const names = ['Notes.app', 'whatsapp', 'my-app', 'app', 'Notes.app.zip'];
  assert.deepEqual(
    names.map(name => getDisplayName(`/Users/me/${name}`)),
    ['Notes', 'whatsapp', 'my-app', 'app', 'Notes.app.zip']
  );
});
