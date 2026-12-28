export interface RecorderKey {
  key: string;
  code: string;
  metaKey: boolean;
  ctrlKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
  type?: string;
  repeat?: boolean;
}

export type Recording =
  | { kind: 'pending'; keys: string[] } // waiting for a usable combination
  | { kind: 'done'; keys: string[] }
  | { kind: 'cancel' };

const MODIFIER_KEYS = ['Meta', 'Control', 'Alt', 'Shift'];

// `code` is the physical key, which is also what macOS shortcuts are bound to.
// `key` would record "Ω" for Option-Z.
export const record = (event: RecorderKey): Recording => {
  const modifiers = [
    event.metaKey && 'Command',
    event.ctrlKey && 'Control',
    event.altKey && 'Alt',
    event.shiftKey && 'Shift',
  ].filter((name): name is string => Boolean(name));

  // A shortcut starts with a fresh press. A key that was already down when the
  // modifier was pressed still sends repeats and a release that carry it.
  if (event.type === 'keyup' || event.repeat)
    return { kind: 'pending', keys: modifiers };
  if (event.key === 'Escape' && modifiers.length === 0)
    return { kind: 'cancel' };
  // Shift alone would take a capital letter away from every other app.
  const usable =
    event.metaKey || event.ctrlKey || event.altKey || /^F\d+$/.test(event.code);
  if (MODIFIER_KEYS.includes(event.key) || !usable)
    return { kind: 'pending', keys: modifiers };
  return {
    kind: 'done',
    keys: [...modifiers, event.code.replace(/^(Key|Digit)/, '')],
  };
};

const SYMBOLS: Record<string, string> = {
  Command: '⌘',
  Meta: '⌘',
  Control: '⌃',
  Alt: '⌥',
  Shift: '⇧',
};

export const formatShortcut = (keys: string[], separator = ' + ') =>
  keys.map(key => SYMBOLS[key] ?? key).join(separator);
