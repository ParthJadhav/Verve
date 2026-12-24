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
  value = '';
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
  find(name: string): Element | undefined {
    if (this.name === name) return this;
    for (const child of this.children) {
      const found = child.find(name);
      if (found) return found;
    }
  }
  getAttribute() {}
  setAttribute() {}
  removeAttribute() {}
  focus() {}
}

const settle = () => new Promise(resolve => setImmediate(resolve));

const launch = async () => {
  const root = new Element('div');
  const calls: string[] = [];
  const document = Object.assign(new EventTarget(), {
    createElement: (name: string) => new Element(name),
    createTextNode: (data: string) => new Element('#text', data),
    getElementById: () => root,
    getElementsByClassName: () => [{ clientHeight: 100 }],
    onkeyup: (_: object) => {},
  });
  const window: EventTarget & Record<string, any> = Object.assign(
    new EventTarget(),
    {
      crypto,
      __TAURI_METADATA__: {
        __windows: [{ label: 'main' }],
        __currentWindow: { label: 'main' },
      },
      __TAURI_IPC__: async ({ cmd, callback, message }: any) => {
        calls.push(message?.data?.cmd?.type ?? cmd);
        window[`_${callback}`](
          cmd === 'handle_input' ? [['/Applications/Safari.app'], 0, 1] : null
        );
      },
    }
  );
  run(window, document, { appVersion: 'Mac', userAgent: 'Mac' });
  await settle();

  return {
    calls,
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
      document.onkeyup({ key: ',', metaKey: true });
      await settle();
      assert.match(root.textContent, /Hotkey/);
    },
    pressReturn: async () => {
      window.dispatchEvent(
        Object.assign(new Event('keydown'), { key: 'Enter' })
      );
      await settle();
    },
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
