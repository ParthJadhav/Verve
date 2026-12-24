import assert from 'node:assert/strict';
import { test } from 'node:test';
import { build } from 'vite';

// The real app, built the way `yarn build` does but kept in memory.
const [bundle] = [
  await build({
    logLevel: 'error',
    build: {
      write: false,
      minify: false,
      lib: { entry: 'src/main.ts', name: 'verve', formats: ['iife'] },
    },
  }),
].flat();
const run = new Function(
  'window',
  'document',
  'navigator',
  bundle.output[0].code
);

// Only as much of the DOM as the app uses. Events do not bubble.
class Element extends EventTarget {
  name: string;
  data: string;
  id = '';
  value = '';
  checked = false;
  children: Element[] = [];
  parentNode: Element | null = null;
  classList = { add() {}, remove() {} };

  constructor(name: string, data = '') {
    super();
    this.name = name;
    this.data = data;
  }
  get textContent(): string {
    return this.data + this.children.map(child => child.textContent).join('');
  }
  set textContent(data: string) {
    this.data = data;
    this.children = [];
  }
  appendChild(child: Element) {
    this.insertBefore(child, null);
  }
  insertBefore(child: Element, anchor: Element | null) {
    child.parentNode?.removeChild(child);
    const index = anchor ? this.children.indexOf(anchor) : Infinity;
    this.children.splice(index, 0, child);
    child.parentNode = this;
  }
  removeChild(child: Element) {
    this.children.splice(this.children.indexOf(child), 1);
    child.parentNode = null;
  }
  find(name: string, id?: string): Element | undefined {
    if (this.name === name && (!id || this.id === id)) return this;
    for (const child of this.children) {
      const found = child.find(name, id);
      if (found) return found;
    }
  }
  getAttribute() {}
  setAttribute(name: string, value: string) {
    if (name === 'id') this.id = value;
  }
  removeAttribute() {}
  focus() {}
}

const settle = () => new Promise(resolve => setImmediate(resolve));

// `saved` is what preferences.json holds, or its text when that is not valid.
// `replies` are the results of Verve's own commands, or promises of them, and
// can be changed while the app runs.
const launch = async (
  saved: object | string = {},
  replies: Record<string, unknown> = {}
) => {
  const root = new Element('div');
  const calls: string[] = [];
  const logins: boolean[] = [];
  const icons: boolean[] = [];
  const document = Object.assign(new EventTarget(), {
    createElement: (name: string) => new Element(name),
    createTextNode: (data: string) => new Element('#text', data),
    getElementById: (id: string) => root.find('input', id) ?? root,
    getElementsByClassName: () => [{ clientHeight: 100 }],
  });
  const window: EventTarget & Record<string, any> = Object.assign(
    new EventTarget(),
    {
      crypto,
      __TAURI_METADATA__: {
        __windows: [{ label: 'main' }],
        __currentWindow: { label: 'main' },
      },
      __TAURI_IPC__: async ({
        cmd,
        callback,
        message,
        enable,
        visible,
      }: any) => {
        calls.push(message?.data?.cmd?.type ?? cmd);
        if (cmd === 'launch_on_login') logins.push(enable);
        if (cmd === 'show_menu_bar_icon') icons.push(visible);
        if (message?.cmd === 'writeFile')
          saved = JSON.parse(Buffer.from(message.contents).toString());
        const reply = {
          handle_input: [['/Applications/Safari.app'], 0, 1],
          // Theme colours are missing from it, which leaves the defaults.
          tauri:
            message?.cmd !== 'readTextFile'
              ? null
              : typeof saved === 'string'
              ? saved
              : JSON.stringify(saved),
          ...replies,
        }[cmd as string];
        window[`_${callback}`]((await reply) ?? null);
      },
    }
  );
  run(window, document, { appVersion: 'Mac', userAgent: 'Mac' });
  await settle();

  const press = async (keys: object) => {
    const event = new Event('keydown', { cancelable: true });
    window.dispatchEvent(Object.assign(event, keys));
    await settle();
    return event;
  };

  const checkBox = (id: string) => {
    const input = root.find('input', id);
    assert.ok(input);
    return input;
  };

  return {
    calls,
    // Each request to turn start at login on or off.
    logins,
    // Each request to show or hide the menu bar icon.
    icons,
    press,
    saved: () => saved as Record<string, unknown>,
    startsAtLogin: () => checkBox('launch-on-login-checkbox').checked,
    showsIcon: () => checkBox('menu-bar-icon-checkbox').checked,
    // Like a browser, a click changes the box before anything hears about it.
    click: async (id: string) => {
      const input = checkBox(id);
      input.checked = !input.checked;
      input.dispatchEvent(new Event('click'));
      input.dispatchEvent(new Event('change'));
      await settle();
    },
    text: () => root.textContent.trim(),
    field: () => root.find('input')?.value,
    search: async (value: string) => {
      const input = root.find('input');
      assert.ok(input);
      input.value = value;
      input.dispatchEvent(new Event('input'));
      await settle();
      assert.match(root.textContent, /Safari/);
    },
    openSettings: async () => {
      const event = await press({ key: ',', metaKey: true });
      assert.match(root.textContent, /Hotkey/);
      return event;
    },
    pressReturn: () => press({ key: 'Enter' }),
    // Escape, the shortcut and clicking away all end in a blur.
    blur: async () => {
      window.dispatchEvent(new Event('blur'));
      await settle();
      assert.ok(calls.includes('hide'));
    },
  };
};

test('hiding clears the search field, results and footer', async () => {
  const app = await launch();
  await app.search('saf');
  await app.blur();
  assert.equal(app.field(), '');
  assert.equal(app.text(), 'verve.app'); // only the default footer is left
});

test('hiding from Settings leaves no old result for Return to open', async () => {
  const app = await launch();
  await app.search('saf');
  await app.openSettings();
  await app.blur();
  await app.pressReturn();
  assert.ok(!app.calls.includes('open_command'));
  assert.equal(app.field(), '');
  assert.equal(app.text(), 'verve.app');
});

test('⌘, opens Settings without waiting for a key to be released', async () => {
  const app = await launch();
  const opening = await app.openSettings();
  assert.ok(opening.defaultPrevented);
  // Settings is already open, so the shortcut recorder gets the keys.
  const again = await app.press({ key: ',', metaKey: true });
  assert.match(app.text(), /Hotkey/);
  assert.ok(!again.defaultPrevented);
});

test('a comma without ⌘ is left for the search field', async () => {
  const app = await launch();
  const event = await app.press({ key: ',', metaKey: false });
  assert.ok(!event.defaultPrevented);
  assert.equal(app.field(), '');
  assert.equal(app.text(), 'verve.app');
});

test('start at login shows off when it could not be set up at launch', async () => {
  const app = await launch(
    { launch_on_login: true, menu_bar_icon: true },
    { launch_on_login: false }
  );
  await app.openSettings();
  assert.equal(app.startsAtLogin(), false);
  // The choice itself is kept, so the next launch tries again.
  await app.click('menu-bar-icon-checkbox');
  assert.deepEqual(
    [app.saved().menu_bar_icon, app.saved().launch_on_login],
    [false, true]
  );
});

test('start at login goes back to off each time turning it on fails', async () => {
  const replies = { launch_on_login: false };
  const app = await launch({ launch_on_login: false }, replies);
  await app.openSettings();
  for (const attempt of [1, 2, 3]) {
    await app.click('launch-on-login-checkbox');
    assert.equal(app.startsAtLogin(), false, `attempt ${attempt}`);
    assert.equal(app.saved().launch_on_login, true);
  }
  await app.blur();
  await app.openSettings();
  assert.equal(app.startsAtLogin(), false);

  replies.launch_on_login = true;
  await app.click('launch-on-login-checkbox');
  assert.equal(app.startsAtLogin(), true);
  await app.blur();
  await app.openSettings();
  assert.equal(app.startsAtLogin(), true);
});

test('start at login follows the switch when nothing fails', async () => {
  const replies = { launch_on_login: true };
  const app = await launch({ launch_on_login: true }, replies);
  await app.openSettings();
  assert.equal(app.startsAtLogin(), true);

  // Removing a login item that is already gone is not a failure to show.
  replies.launch_on_login = false;
  await app.click('launch-on-login-checkbox');
  assert.equal(app.startsAtLogin(), false);
  assert.equal(app.saved().launch_on_login, false);

  replies.launch_on_login = true;
  await app.click('launch-on-login-checkbox');
  assert.equal(app.startsAtLogin(), true);
  assert.equal(app.saved().launch_on_login, true);
});

test('the first launch opens Verve once and says how to open it again', async () => {
  const app = await launch(
    { launch_on_login: true },
    { first_launch: true, init_ns_panel: 'Command+Shift+G' }
  );
  assert.equal(app.calls.filter(call => call === 'show_app').length, 1);
  assert.equal(app.text(), 'Press ⌘⇧G to open Verve any time');
  // macOS asks for permission, which would take focus and hide the window.
  assert.deepEqual(app.logins, []);

  await app.blur();
  assert.equal(app.text(), 'verve.app');
  assert.deepEqual(app.logins, [true]);
  await app.blur();
  assert.deepEqual(app.logins, [true]);
  assert.equal(app.calls.filter(call => call === 'show_app').length, 1);
});

test('the first launch names the shortcut that was registered', async () => {
  const other = await launch(
    {},
    { first_launch: true, init_ns_panel: 'Alt+Space' }
  );
  assert.equal(other.text(), 'Press ⌥Space to open Verve any time');

  const none = await launch({}, { first_launch: true, init_ns_panel: null });
  assert.ok(none.calls.includes('show_app'));
  assert.equal(none.text(), 'verve.app');
});

test('start at login stays off when it is turned off on first launch', async () => {
  const app = await launch(
    { launch_on_login: true },
    { first_launch: true, init_ns_panel: 'Command+Shift+G' }
  );
  await app.openSettings();
  await app.click('launch-on-login-checkbox');
  await app.blur();
  assert.ok(app.logins.length > 0);
  assert.ok(!app.logins.includes(true));
});

test('later launches stay hidden and set up start at login', async () => {
  const app = await launch(
    { launch_on_login: true },
    { first_launch: false, init_ns_panel: 'Command+Shift+G' }
  );
  assert.ok(!app.calls.includes('show_app'));
  assert.equal(app.text(), 'verve.app');
  assert.deepEqual(app.logins, [true]);
});

// What Verve finds when preferences.json was edited by hand.
const INCOMPLETE = {
  'a trailing comma': '{"launch_on_login": false, "menu_bar_icon": false,}',
  'missing keys': '{"shortcut": "Alt+Space"}',
  'values that are not booleans':
    '{"launch_on_login": "true", "menu_bar_icon": null}',
};

for (const [mistake, text] of Object.entries(INCOMPLETE)) {
  test(`one click hides the menu bar icon after ${mistake}`, async () => {
    const app = await launch(text);
    await app.openSettings();
    assert.equal(app.showsIcon(), true);
    await app.click('menu-bar-icon-checkbox');
    assert.equal(app.showsIcon(), false);
    assert.deepEqual(app.icons, [false]);
    assert.equal(app.saved().menu_bar_icon, false);
  });

  test(`start at login shows what the Mac does after ${mistake}`, async () => {
    const replies = { is_login_item: true, launch_on_login: true };
    const app = await launch(text, replies);
    await app.openSettings();
    assert.equal(app.startsAtLogin(), true);

    // Saving something else must not turn what the Mac does into a choice.
    await app.click('menu-bar-icon-checkbox');
    assert.ok(!('launch_on_login' in app.saved()));

    // It can be changed in System Settings while Verve runs.
    replies.is_login_item = false;
    await app.blur();
    await app.openSettings();
    assert.equal(app.startsAtLogin(), false);
    assert.deepEqual(app.logins, []);

    await app.click('launch-on-login-checkbox');
    assert.equal(app.startsAtLogin(), true);
    assert.deepEqual(app.logins, [true]);
    assert.equal(app.saved().launch_on_login, true);
  });
}

test('a slow answer from the Mac does not undo a click', async () => {
  let answer = (_: boolean) => {};
  const app = await launch('', {
    is_login_item: new Promise<boolean>(resolve => (answer = resolve)),
    launch_on_login: true,
  });
  await app.openSettings();
  assert.equal(app.startsAtLogin(), false);
  await app.click('launch-on-login-checkbox');
  await app.click('launch-on-login-checkbox');
  answer(true);
  await settle();
  assert.equal(app.startsAtLogin(), false);
  assert.deepEqual(app.logins, [true, false]);
});

test('a saved start at login choice is not checked against the Mac', async () => {
  const app = await launch({ launch_on_login: false }, { is_login_item: true });
  await app.openSettings();
  assert.equal(app.startsAtLogin(), false);
  assert.deepEqual(app.logins, [false]);
  assert.ok(!app.calls.includes('is_login_item'));
});
