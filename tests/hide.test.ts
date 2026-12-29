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
  get clientHeight() {
    return this.find('input', 'key-recorder') ? 268 : 84;
  }
  disabled = false;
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
// can be changed while the app runs. `writeFile` only settles saving.
const launch = async (
  saved: object | string = {},
  replies: Record<string, unknown> = {}
) => {
  const root = new Element('div');
  const calls: string[] = [];
  const sizes: { width: number; height: number }[] = [];
  const opened: string[] = [];
  const revealed: string[] = [];
  const logins: boolean[] = [];
  const icons: boolean[] = [];
  const shortcuts: string[] = [];
  let preferencesHandler: number;
  const document = Object.assign(new EventTarget(), {
    createEvent: () => ({
      detail: undefined as unknown,
      initCustomEvent(
        _type: string,
        _bubble: boolean,
        _cancel: boolean,
        detail: unknown
      ) {
        this.detail = detail;
      },
    }),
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
        error,
        path,
        message,
        enable,
        visible,
        shortcut,
      }: any) => {
        calls.push(message?.data?.cmd?.type ?? cmd);
        if (message?.data?.cmd?.type === 'setSize')
          sizes.push(message.data.cmd.payload.data);
        if (message?.event === 'PreferencesClicked')
          preferencesHandler = message.handler;
        if (cmd === 'open_command') opened.push(path);
        if (cmd === 'reveal_command') revealed.push(path);
        if (cmd === 'launch_on_login') logins.push(enable);
        if (cmd === 'show_menu_bar_icon') icons.push(visible);
        if (cmd === 'set_shortcut') shortcuts.push(shortcut);
        const reply = {
          init_ns_panel: 'Command+Shift+G',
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
        let value;
        try {
          value = await reply;
          if (message?.cmd === 'writeFile') {
            await replies.writeFile;
            saved = JSON.parse(Buffer.from(message.contents).toString());
          }
        } catch (reason) {
          window[`_${error}`](reason);
          return;
        }
        window[`_${callback}`](value ?? null);
      },
    }
  );
  const copies: string[] = [];
  run(window, document, {
    appVersion: 'Mac',
    userAgent: 'Mac',
    clipboard: {
      writeText(value: string) {
        copies.push(value);
        return replies.writeText;
      },
    },
  });
  await settle();

  const sendKey = async (type: string, keys: object) => {
    const event = new Event(type, { cancelable: true });
    window.dispatchEvent(Object.assign(event, keys));
    await settle();
    return event;
  };
  const press = (keys: object) => sendKey('keydown', keys);

  const loseFocus = async () => {
    window.dispatchEvent(new Event('blur'));
    await settle();
  };

  const checkBox = (id: string) => {
    const input = root.find('input', id);
    assert.ok(input);
    return input;
  };

  return {
    calls,
    sizes,
    opened,
    revealed,
    copies,
    clickResult: async () => {
      const row = root.find('button');
      assert.ok(row);
      row.dispatchEvent(new Event('click'));
      await settle();
    },
    // Each request to turn start at login on or off.
    logins,
    // Each request to show or hide the menu bar icon.
    icons,
    // Each shortcut Verve was asked to use.
    shortcuts,
    press,
    release: (keys: object) => sendKey('keyup', keys),
    recorder: () => checkBox('key-recorder').value,
    saved: () => saved as Record<string, unknown>,
    startsAtLogin: () => checkBox('launch-on-login-checkbox').checked,
    menuPreferences: async () => {
      window[`_${preferencesHandler}`]();
      await settle();
      assert.match(root.textContent, /Hotkey/);
    },
    iconLocked: () => checkBox('menu-bar-icon-checkbox').disabled,
    showsIcon: () => checkBox('menu-bar-icon-checkbox').checked,
    // Like a browser, a click changes the box before anything hears about it,
    // and changes it back when it is prevented.
    click: async (id: string) => {
      const input = checkBox(id);
      if (input.disabled) return;
      input.checked = !input.checked;
      if (input.dispatchEvent(new Event('click', { cancelable: true })))
        input.dispatchEvent(new Event('change'));
      else input.checked = !input.checked;
      await settle();
    },
    text: () => root.textContent.trim(),
    field: () => root.find('input')?.value,
    search: async (value: string, expected = /Safari/) => {
      const input = root.find('input');
      assert.ok(input);
      input.value = value;
      input.dispatchEvent(new Event('input'));
      await settle();
      assert.match(root.textContent, expected);
    },
    openSettings: async () => {
      const event = await press({ key: ',', metaKey: true });
      assert.match(root.textContent, /Hotkey/);
      return event;
    },
    pressReturn: () => press({ key: 'Enter' }),
    pressReveal: () => press({ key: 'Enter', metaKey: true }),
    loseFocus,
    // Escape, the shortcut and clicking away all end in a blur.
    blur: async () => {
      await loseFocus();
      assert.ok(calls.includes('hide'));
    },
  };
};

test('Settings and the launcher resize to the current panel after layout', async () => {
  const app = await launch();
  await app.openSettings();
  assert.deepEqual(app.sizes.at(-1), { width: 750, height: 268 });
  await app.blur();
  assert.deepEqual(app.sizes.at(-1), { width: 750, height: 84 });
});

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

test('refused removal restores start at login until a retry succeeds', async () => {
  const replies = { launch_on_login: true, is_login_item: true };
  const app = await launch({ launch_on_login: true }, replies);
  await app.openSettings();
  replies.launch_on_login = false;
  for (const attempt of [1, 2]) {
    await app.click('launch-on-login-checkbox');
    assert.equal(app.startsAtLogin(), true, `attempt ${attempt}`);
    assert.equal(app.saved().launch_on_login, false);
  }
  assert.equal(app.calls.filter(cmd => cmd === 'is_login_item').length, 2);
  await app.blur();
  await app.openSettings();
  assert.equal(app.startsAtLogin(), true);

  replies.launch_on_login = true;
  await app.click('launch-on-login-checkbox');
  assert.equal(app.startsAtLogin(), false);
  await app.blur();
  await app.openSettings();
  assert.equal(app.startsAtLogin(), false);
  assert.deepEqual(app.logins, [true, false, false, false]);
});

test('failed removal at startup shows the login item and keeps the choice', async () => {
  const app = await launch(
    { launch_on_login: false },
    { launch_on_login: false, is_login_item: true }
  );
  await app.openSettings();
  assert.equal(app.startsAtLogin(), true);
  await app.click('menu-bar-icon-checkbox');
  assert.equal(app.saved().launch_on_login, false);
});

test('failed registration shows on if Verve is already a login item', async () => {
  const replies = { launch_on_login: true, is_login_item: true };
  const app = await launch({ launch_on_login: false }, replies);
  await app.openSettings();
  replies.launch_on_login = false;
  await app.click('launch-on-login-checkbox');
  assert.equal(app.startsAtLogin(), true);
});

test('a slow removal check cannot override a later successful removal', async () => {
  let answer = (_: boolean) => {};
  const replies = {
    launch_on_login: true,
    is_login_item: new Promise<boolean>(resolve => (answer = resolve)),
  };
  const app = await launch({ launch_on_login: true }, replies);
  await app.openSettings();
  replies.launch_on_login = false;
  await app.click('launch-on-login-checkbox');
  assert.ok(app.calls.includes('is_login_item'));
  replies.launch_on_login = true;
  await app.click('launch-on-login-checkbox');
  await app.click('launch-on-login-checkbox');
  answer(true);
  await settle();
  assert.equal(app.startsAtLogin(), false);
  assert.deepEqual(app.logins, [true, false, true, false]);
});

// A browser only logs a rejection the app leaves unhandled. Node would end the
// test there, before it can check what the switch shows.
const refuseSave = async (saving: PromiseWithResolvers<void>) => {
  const listeners = process.listeners('unhandledRejection');
  process.removeAllListeners('unhandledRejection');
  process.on('unhandledRejection', () => {});
  saving.reject('read-only file');
  await settle();
  process.removeAllListeners('unhandledRejection');
  for (const listener of listeners) process.on('unhandledRejection', listener);
};

for (const before of [false, true]) {
  const [was, wanted] = before ? ['on', 'off'] : ['off', 'on'];

  test(`start at login stays ${was} when turning it ${wanted} cannot be saved`, async () => {
    const replies: Record<string, unknown> = { launch_on_login: true };
    const app = await launch({ launch_on_login: before }, replies);
    await app.openSettings();
    for (const attempt of [1, 2]) {
      const saving = Promise.withResolvers<void>();
      replies.writeFile = saving.promise;
      await app.click('launch-on-login-checkbox');
      await refuseSave(saving);
      assert.equal(app.startsAtLogin(), before, `attempt ${attempt}`);
    }
    await app.blur();
    await app.openSettings();
    assert.equal(app.startsAtLogin(), before);
    // Only the request made at launch: macOS never hears about a failed save.
    assert.deepEqual(app.logins, [before]);
    assert.equal(app.saved().launch_on_login, before);

    replies.writeFile = undefined;
    await app.click('launch-on-login-checkbox');
    assert.equal(app.startsAtLogin(), !before);
    assert.deepEqual(app.logins, [before, !before]);
    assert.equal(app.saved().launch_on_login, !before);
  });
}

test('a failed save does not turn a missing start at login into a choice', async () => {
  const replies: Record<string, unknown> = {
    is_login_item: true,
    launch_on_login: true,
  };
  const app = await launch({}, replies);
  await app.openSettings();
  const saving = Promise.withResolvers<void>();
  replies.writeFile = saving.promise;
  await app.click('launch-on-login-checkbox');
  await refuseSave(saving);
  assert.equal(app.startsAtLogin(), true);
  assert.deepEqual(app.logins, []);

  replies.writeFile = undefined;
  await app.click('menu-bar-icon-checkbox');
  assert.ok(!('launch_on_login' in app.saved()));

  // Settings still asks the Mac, which may have changed since.
  replies.is_login_item = false;
  await app.blur();
  await app.openSettings();
  assert.equal(app.startsAtLogin(), false);
});

test('a failed save shows what macOS did after refusing a change', async () => {
  const replies: Record<string, unknown> = {
    launch_on_login: false,
    is_login_item: false,
  };
  const app = await launch({ launch_on_login: true }, replies);
  await app.openSettings();
  assert.equal(app.startsAtLogin(), false);
  const saving = Promise.withResolvers<void>();
  replies.writeFile = saving.promise;
  await app.click('launch-on-login-checkbox');
  await refuseSave(saving);
  assert.equal(app.startsAtLogin(), false);

  // The choice to retry at the next launch is still there.
  replies.writeFile = undefined;
  await app.click('menu-bar-icon-checkbox');
  assert.equal(app.saved().launch_on_login, true);
  assert.deepEqual(app.logins, [true]);
});

test('clicks wait while start at login is being saved', async () => {
  const saving = Promise.withResolvers<void>();
  const replies: Record<string, unknown> = {
    launch_on_login: true,
    writeFile: saving.promise,
  };
  const app = await launch({ launch_on_login: false }, replies);
  await app.openSettings();
  await app.click('launch-on-login-checkbox');
  await app.click('launch-on-login-checkbox');
  assert.equal(app.startsAtLogin(), true);
  assert.deepEqual(app.logins, [false]);

  await refuseSave(saving);
  assert.equal(app.startsAtLogin(), false);
  assert.deepEqual(app.logins, [false]);
});

for (const [choice, saved, before] of [
  ['off', { launch_on_login: false }, false],
  ['on', { launch_on_login: true }, true],
  ['missing', {}, true],
] as const) {
  test(`a failed save restores Settings reopened meanwhile when start at login was ${choice}`, async () => {
    const saving = Promise.withResolvers<void>();
    const replies: Record<string, unknown> = {
      launch_on_login: true,
      is_login_item: true,
      writeFile: saving.promise,
    };
    const app = await launch(saved, replies);
    const { length } = app.logins;
    await app.openSettings();
    assert.equal(app.startsAtLogin(), before);
    await app.click('launch-on-login-checkbox');
    await app.blur();
    await app.openSettings();
    await refuseSave(saving);
    assert.equal(app.startsAtLogin(), before);
    assert.deepEqual(app.logins.slice(length), []);

    // The next click retries the same choice, not the opposite one.
    replies.writeFile = undefined;
    await app.click('launch-on-login-checkbox');
    assert.equal(app.startsAtLogin(), !before);
    assert.equal(app.saved().launch_on_login, !before);
    assert.deepEqual(app.logins.slice(length), [!before]);
  });
}

test('reopened Settings shows what macOS refused while a save was failing', async () => {
  const asking = Promise.withResolvers<boolean>();
  const saving = Promise.withResolvers<void>();
  const replies: Record<string, unknown> = {
    launch_on_login: true,
    is_login_item: false,
  };
  const app = await launch({ launch_on_login: false }, replies);
  await app.openSettings();
  replies.launch_on_login = asking.promise;
  await app.click('launch-on-login-checkbox');
  replies.writeFile = saving.promise;
  await app.click('launch-on-login-checkbox');
  await app.blur();
  await app.openSettings();
  asking.resolve(false);
  await settle();
  await refuseSave(saving);
  assert.equal(app.startsAtLogin(), false);
  assert.deepEqual(app.logins, [false, true]);
});

test('start at login changes wait their turn and end on the last choice', async () => {
  const waiting = [1, 2, 3].map(() => Promise.withResolvers<boolean>());
  const replies: Record<string, unknown> = {
    first_launch: true,
    init_ns_panel: 'Command+Shift+G',
    launch_on_login: waiting[0].promise,
  };
  const app = await launch({ launch_on_login: true }, replies);
  // Closing the first launch asks macOS, whose prompt is left open.
  await app.blur();
  await app.openSettings();
  await app.click('launch-on-login-checkbox');
  await app.click('launch-on-login-checkbox');
  assert.deepEqual(app.logins, [true]);
  assert.equal(app.startsAtLogin(), true);
  assert.equal(app.saved().launch_on_login, true);

  replies.launch_on_login = waiting[1].promise;
  waiting[0].resolve(true);
  await settle();
  assert.deepEqual(app.logins, [true, false]);

  replies.launch_on_login = waiting[2].promise;
  waiting[1].resolve(true);
  await settle();
  assert.deepEqual(app.logins, [true, false, true]);

  waiting[2].resolve(true);
  await settle();
  assert.equal(app.startsAtLogin(), true);
  assert.ok(!app.calls.includes('is_login_item'));
});

test('a refused last change shows what the Mac does after waiting its turn', async () => {
  const asking = Promise.withResolvers<boolean>();
  const replies: Record<string, unknown> = { launch_on_login: true };
  const app = await launch({ launch_on_login: false }, replies);
  await app.openSettings();
  replies.launch_on_login = asking.promise;
  await app.click('launch-on-login-checkbox');
  await app.click('launch-on-login-checkbox');
  assert.deepEqual(app.logins, [false, true]);
  assert.equal(app.startsAtLogin(), false);

  // Verve was added, then macOS refused to remove it again.
  replies.launch_on_login = false;
  replies.is_login_item = true;
  asking.resolve(true);
  await settle();
  assert.deepEqual(app.logins, [false, true, false]);
  assert.equal(app.startsAtLogin(), true);
  assert.equal(app.saved().launch_on_login, false);
  assert.equal(app.calls.filter(cmd => cmd === 'is_login_item').length, 1);
});

test('a start at login change that breaks does not stop the next one', async () => {
  const asking = Promise.withResolvers<void>();
  const replies: Record<string, unknown> = { launch_on_login: true };
  const app = await launch({ launch_on_login: false }, replies);
  await app.openSettings();
  replies.launch_on_login = asking.promise;
  await app.click('launch-on-login-checkbox');
  await app.click('launch-on-login-checkbox');
  assert.deepEqual(app.logins, [false, true]);

  replies.launch_on_login = true;
  await refuseSave(asking);
  assert.deepEqual(app.logins, [false, true, false]);
  assert.equal(app.startsAtLogin(), false);

  await app.click('launch-on-login-checkbox');
  assert.deepEqual(app.logins, [false, true, false, true]);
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

// A refusal that is not an error in itself when Verve never asks.
const refusal = (reason: string) => {
  const reply = Promise.reject(reason);
  reply.catch(() => {});
  return reply;
};

test('Settings opens and stays available if the recovery icon fails', async () => {
  const app = await launch(
    { menu_bar_icon: false, launch_on_login: true },
    {
      init_ns_panel: null,
      show_menu_bar_icon: refusal('cannot create icon'),
      set_shortcut: 'Command+K',
    }
  );
  assert.ok(app.calls.includes('show_app'));
  assert.deepEqual(app.logins, [true]);
  assert.equal(app.recorder(), 'No shortcut');
  assert.ok(!app.showsIcon());
  assert.ok(app.iconLocked());
  await app.loseFocus();
  assert.ok(!app.calls.includes('hide'));
  assert.ok(app.calls.includes('show'));
  await app.click('key-recorder');
  await app.press({ key: 'k', code: 'KeyK', metaKey: true });
  assert.equal(app.saved().shortcut, 'Command+K');
  assert.deepEqual(app.icons, [true]);
  await app.blur();
});

test('a failed icon removal still saves the registered shortcut', async () => {
  const replies: Record<string, unknown> = {
    init_ns_panel: null,
    set_shortcut: 'Control+Command+K',
  };
  const app = await launch(
    { shortcut: 'Alt+Space', menu_bar_icon: false },
    replies
  );
  await app.menuPreferences();
  await app.click('key-recorder');
  replies.show_menu_bar_icon = refusal('cannot remove icon');
  await app.press({ key: 'k', code: 'KeyK', metaKey: true, ctrlKey: true });
  assert.deepEqual(app.icons, [true, false]);
  assert.equal(app.saved().shortcut, 'Control+Command+K');
  assert.equal(app.saved().menu_bar_icon, false);
  assert.ok(app.showsIcon());
  assert.ok(!app.iconLocked());
});

test('Preferences stays reachable until a shortcut is registered', async () => {
  const replies: Record<string, unknown> = { init_ns_panel: null };
  const app = await launch(
    { shortcut: 'Alt+Space', menu_bar_icon: false },
    replies
  );
  await app.menuPreferences();
  assert.equal(app.recorder(), 'No shortcut');
  assert.deepEqual(app.icons, [true]);
  assert.ok(app.showsIcon());
  assert.ok(app.iconLocked());
  await app.click('menu-bar-icon-checkbox');
  await app.click('launch-on-login-checkbox');
  assert.equal(app.saved().menu_bar_icon, false);
  assert.equal(app.saved().shortcut, 'Alt+Space');

  await app.click('key-recorder');
  await app.press({ key: 'Escape' });
  assert.equal(app.recorder(), 'No shortcut');
  await app.click('key-recorder');
  replies.set_shortcut = refusal('in use');
  await app.press({ key: 'k', code: 'KeyK', metaKey: true });
  assert.equal(app.recorder(), 'Not available');
  assert.deepEqual(app.icons, [true]);
  assert.ok(app.iconLocked());

  await app.blur();
  await app.menuPreferences();
  assert.equal(app.recorder(), 'No shortcut');
  await app.click('key-recorder');
  replies.set_shortcut = 'Control+Command+K';
  await app.press({ key: 'k', code: 'KeyK', metaKey: true, ctrlKey: true });
  assert.equal(app.recorder(), '⌃ + ⌘ + K');
  assert.equal(app.saved().shortcut, 'Control+Command+K');
  assert.deepEqual(app.icons, [true, false]);
  assert.ok(!app.showsIcon());
  assert.ok(!app.iconLocked());
  await app.click('menu-bar-icon-checkbox');
  assert.equal(app.saved().menu_bar_icon, true);
});

test('a working fallback leaves the menu bar choice editable', async () => {
  const app = await launch({ shortcut: 'Alt+Space', menu_bar_icon: false });
  await app.openSettings();
  assert.equal(app.recorder(), '⌘ + ⇧ + G');
  assert.deepEqual(app.icons, []);
  assert.ok(!app.iconLocked());
  await app.click('menu-bar-icon-checkbox');
  assert.equal(app.saved().shortcut, 'Alt+Space');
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

test('a failed open keeps the selected file for a single retry', async () => {
  const path = '/Users/me/Invoices ';
  const pending = Promise.withResolvers<void>();
  const replies = {
    handle_input: [['/Users/me/Invoice.pdf', path], 0, 2],
    open_command: pending.promise,
  };
  const app = await launch({}, replies);
  await app.search('/Invoice', /Press Enter to search/);
  await app.pressReturn();
  await app.press({ key: 'ArrowDown' });
  await app.pressReturn();
  await app.pressReturn();
  assert.deepEqual(app.opened, [path]);
  assert.equal(app.field(), '/Invoice');
  await app.clickResult();
  assert.deepEqual(app.opened, [path]);

  pending.reject('missing file');
  await settle();
  assert.equal(app.field(), '/Invoice');
  assert.match(app.text(), /Invoices/);
  assert.match(app.text(), /Couldn’t open item/);
  assert.ok(!app.calls.includes('hide'));

  replies.open_command = Promise.resolve();
  await app.pressReturn();
  assert.deepEqual(app.opened, [path, path]);
  assert.equal(app.field(), '');
  assert.equal(app.text(), 'verve.app');
  assert.equal(app.calls.filter(call => call === 'hide').length, 1);
});

test('a failed click allows another click and ignores success after a new search', async () => {
  const pending = Promise.withResolvers<void>();
  const replies = { open_command: pending.promise };
  const app = await launch({}, replies);
  await app.search('saf');
  await app.clickResult();
  pending.reject('missing app');
  await settle();
  assert.match(app.text(), /Couldn’t open item/);
  assert.equal(app.field(), 'saf');

  const retry = Promise.withResolvers<void>();
  replies.open_command = retry.promise;
  await app.clickResult();
  assert.deepEqual(app.opened, Array(2).fill('/Applications/Safari.app'));
  await app.search('safari');
  retry.resolve();
  await settle();
  assert.equal(app.field(), 'safari');
  assert.match(app.text(), /Safari/);
  assert.ok(!app.calls.includes('hide'));
});

test('a late open failure leaves a dismissed launcher clear', async () => {
  const pending = Promise.withResolvers<void>();
  const app = await launch({}, { open_command: pending.promise });
  await app.search('saf');
  await app.pressReturn();
  await app.blur();
  pending.reject('missing app');
  await settle();
  assert.equal(app.text(), 'verve.app');
});

test('a failed copy keeps the calculation for a single retry', async () => {
  const pending = Promise.withResolvers<void>();
  const replies = { handle_input: [['4'], 0, 3], writeText: pending.promise };
  const app = await launch({}, replies);
  await app.search('2+2', /Copy Answer/);
  await app.pressReturn();
  assert.equal(app.field(), '2+2');
  assert.match(app.text(), /4/);
  await app.pressReturn();
  await app.clickResult();
  assert.deepEqual(app.copies, ['4']);

  pending.reject('clipboard access denied');
  await settle();
  assert.equal(app.field(), '2+2');
  assert.match(app.text(), /4/);
  assert.match(app.text(), /Couldn’t copy answer/);
  assert.ok(!app.calls.includes('hide'));

  replies.writeText = Promise.resolve();
  await app.pressReturn();
  assert.deepEqual(app.copies, ['4', '4']);
  assert.equal(app.field(), '');
  assert.equal(app.text(), 'verve.app');
  assert.equal(app.calls.filter(call => call === 'hide').length, 1);
});

test('a click can retry copying without hiding a newer search', async () => {
  const pending = Promise.withResolvers<void>();
  const replies = { handle_input: [['4'], 0, 3], writeText: pending.promise };
  const app = await launch({}, replies);
  await app.search('2+2', /Copy Answer/);
  await app.clickResult();
  pending.reject('clipboard access denied');
  await settle();
  assert.match(app.text(), /Couldn’t copy answer/);

  const retry = Promise.withResolvers<void>();
  replies.writeText = retry.promise;
  await app.clickResult();
  assert.deepEqual(app.copies, ['4', '4']);
  replies.handle_input = [['9'], 0, 3];
  await app.search('3*3', /Copy Answer/);
  retry.resolve();
  await settle();
  assert.equal(app.field(), '3*3');
  assert.match(app.text(), /9/);
  assert.ok(!app.calls.includes('hide'));
});

test('a late copy failure leaves a dismissed launcher clear', async () => {
  const pending = Promise.withResolvers<void>();
  const app = await launch(
    {},
    { handle_input: [['4'], 0, 3], writeText: pending.promise }
  );
  await app.search('2+2', /Copy Answer/);
  await app.pressReturn();
  await app.blur();
  pending.reject('clipboard access denied');
  await settle();
  assert.equal(app.text(), 'verve.app');
});

test('a slash asks for a filename until there is one to search for', async () => {
  const app = await launch({}, { handle_input: [['/Users/me/a.pdf'], 0, 2] });
  const searches = () => app.calls.filter(cmd => cmd === 'handle_input').length;
  for (const empty of ['/', '/ ', '//', '/ /']) {
    await app.search(empty, /Type a filename to search/);
    await app.pressReturn();
    assert.equal(app.text(), 'Type a filename to search');
    assert.equal(app.field(), empty);
  }
  assert.equal(searches(), 0);

  await app.search('/a', /Press Enter to search/);
  await app.search('/', /Type a filename to search/);
  await app.search('/ Invoice ', /Press Enter to search/);
  assert.equal(searches(), 0);
  await app.pressReturn();
  assert.equal(searches(), 1);
  assert.match(app.text(), /a\.pdf/);

  // Deleting the name takes its results away and asks for one again.
  await app.search('/', /Type a filename to search/);
  await app.search('', /verve\.app/);
});

const FILES = ['/Users/me/Invoice.pdf', '/Users/me/Invoices '];

test('⌘Return reveals the highlighted file and hides Verve', async () => {
  const app = await launch({}, { handle_input: [FILES, 0.012, 2] });
  await app.search('/Invoice', /Press Enter to search/);
  await app.pressReturn();
  assert.match(app.text(), /~ 12 ms · Reveal in Finder ⌘⏎$/);
  await app.press({ key: 'ArrowDown' });
  await app.pressReveal();
  assert.deepEqual(app.revealed, [FILES[1]]);
  assert.deepEqual(app.opened, []);
  assert.equal(app.field(), '');
  assert.equal(app.text(), 'verve.app');
  assert.equal(app.calls.filter(call => call === 'hide').length, 1);
});

test('a failed reveal keeps the selected file for a retry or an open', async () => {
  const pending = Promise.withResolvers<void>();
  const replies = {
    handle_input: [FILES, 0, 2],
    reveal_command: pending.promise,
  };
  const app = await launch({}, replies);
  await app.search('/Invoice', /Press Enter to search/);
  await app.pressReturn();
  await app.press({ key: 'ArrowDown' });
  await app.pressReveal();
  await app.pressReveal();
  await app.pressReturn();
  assert.deepEqual(app.revealed, [FILES[1]]);
  assert.deepEqual(app.opened, []);

  pending.reject('missing file');
  await settle();
  assert.equal(app.field(), '/Invoice');
  assert.match(app.text(), /Invoices .*Couldn’t reveal item$/);
  assert.ok(!app.calls.includes('hide'));

  const retry = Promise.withResolvers<void>();
  replies.reveal_command = retry.promise;
  await app.pressReveal();
  assert.deepEqual(app.revealed, [FILES[1], FILES[1]]);
  retry.reject('missing file');
  await settle();
  await app.pressReturn();
  assert.deepEqual(app.opened, [FILES[1]]);
  assert.equal(app.text(), 'verve.app');
  assert.equal(app.calls.filter(call => call === 'hide').length, 1);
});

test('⌘Return does nothing before file results arrive', async () => {
  const found = Promise.withResolvers<unknown>();
  const app = await launch({}, { handle_input: found.promise });
  await app.search('/Invoice', /Press Enter to search/);
  await app.pressReveal();
  assert.ok(!app.calls.includes('handle_input'));
  assert.equal(app.text(), 'Press Enter to search');

  await app.pressReturn();
  await app.pressReveal();
  assert.equal(app.text(), 'Loading...');
  found.resolve([[], 0, 2]);
  await settle();
  await app.pressReveal();
  assert.equal(app.text(), 'No results found');
  assert.deepEqual(app.revealed, []);
  assert.ok(!app.calls.includes('hide'));
});

test('⌘Return leaves apps and calculations alone', async () => {
  const replies = { handle_input: [['/Applications/Safari.app'], 0, 1] };
  const app = await launch({}, replies);
  await app.search('saf', /~ 0 ms\s*$/);
  await app.pressReveal();
  assert.equal(app.field(), 'saf');

  replies.handle_input = [['4'], 0, 3];
  await app.search('2+2', /Copy Answer ⏎\s*$/);
  await app.pressReveal();
  assert.equal(app.field(), '2+2');
  assert.deepEqual([app.revealed, app.opened, app.copies], [[], [], []]);
  assert.ok(!app.calls.includes('hide'));
});

const CONTROL = { key: 'Control', code: 'ControlLeft' };
const A = { key: 'a', code: 'KeyA' };

test('a key held before its modifier is not recorded as a shortcut', async () => {
  const app = await launch(
    { shortcut: 'Alt+Space' },
    { set_shortcut: 'Control+K' }
  );
  await app.openSettings();
  await app.click('key-recorder');
  await app.press(A);
  assert.equal(app.recorder(), 'Recording...');
  await app.press({ ...CONTROL, ctrlKey: true });
  const released = await app.release({ ...A, ctrlKey: true });
  assert.deepEqual(app.shortcuts, []);
  assert.equal(app.saved().shortcut, 'Alt+Space');
  assert.equal(app.recorder(), '⌃');
  assert.ok(released.defaultPrevented);

  // Letting go of the modifier clears it from the preview.
  await app.release(CONTROL);
  assert.equal(app.recorder(), 'Recording...');

  const K = { key: 'k', code: 'KeyK', ctrlKey: true };
  await app.press({ ...CONTROL, ctrlKey: true });
  await app.press(K);
  assert.deepEqual(app.shortcuts, ['Control+K']);
  await app.release(K);
  await app.release(CONTROL);
  assert.deepEqual(app.shortcuts, ['Control+K']);
  assert.equal(app.saved().shortcut, 'Control+K');
  assert.equal(app.recorder(), '⌃ + K');
});

test('a held key that repeats is not recorded as a shortcut', async () => {
  const app = await launch(
    { shortcut: 'Alt+Space' },
    { set_shortcut: 'Control+A' }
  );
  await app.openSettings();
  await app.click('key-recorder');
  await app.press(A);
  await app.press({ ...A, repeat: true });
  await app.press({ ...CONTROL, ctrlKey: true });
  await app.press({ ...A, ctrlKey: true, repeat: true });
  assert.deepEqual(app.shortcuts, []);
  assert.equal(app.recorder(), '⌃');

  // Pressing the same key again while Control is held is a real shortcut.
  await app.release({ ...A, ctrlKey: true });
  await app.press({ ...A, ctrlKey: true });
  assert.deepEqual(app.shortcuts, ['Control+A']);
  assert.equal(app.saved().shortcut, 'Control+A');
  assert.equal(app.recorder(), '⌃ + A');
});
