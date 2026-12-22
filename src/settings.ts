// Reads the two files people can edit by hand. A mistake in either must never
// stop startup: Verve has no window until its shortcut is registered.

export const DEFAULT_SHORTCUT = 'Command+Shift+G';

export const parseSettings = (text: string): Record<string, unknown> => {
  try {
    const value = JSON.parse(text);
    if (value && typeof value === 'object' && !Array.isArray(value))
      return value;
  } catch {
    // Fall through to the defaults.
  }
  return {};
};

const THEME_KEYS = [
  'primary_bg_color',
  'secondary_bg_color',
  'primary_text_color',
  'secondary_text_color',
  'primary_accent_color',
  'secondary_accent_color',
  'highlight_overlay',
  'dark_overlay',
];

// Colours that are missing or not text keep the default from style.css.
export const themeVariables = (theme: Record<string, unknown>) =>
  THEME_KEYS.flatMap(key => {
    const value = theme[key];
    return typeof value === 'string'
      ? [[`--${key.replace(/_/g, '-')}`, value]]
      : [];
  });
