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

// Like the app, only an explicit `false` hides the menu bar icon. A missing
// choice about starting at login stays missing: it is applied at every launch,
// so filling it in could add a login item nobody asked for.
export const completePreferences = (saved: Record<string, unknown>) => {
  const preferences: Record<string, unknown> = {
    ...saved,
    menu_bar_icon: saved.menu_bar_icon !== false,
  };
  if (typeof saved.launch_on_login !== 'boolean')
    delete preferences.launch_on_login;
  return preferences;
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
