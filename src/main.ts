import './style.css';
// @ts-ignore
import App from './routes/App/App.svelte';
import { appWindow } from '@tauri-apps/api/window';
import { appDataDir, join } from '@tauri-apps/api/path';
import { readTextFile } from '@tauri-apps/api/fs';
import { invoke } from '@tauri-apps/api/tauri';
import { get } from 'svelte/store';
import {
  activeShortcut,
  applyLoginItem,
  menuBarIconVisible,
  preferences,
  paths,
  settingsOnly,
} from './cache';
import {
  completePreferences,
  DEFAULT_SHORTCUT,
  parseSettings,
  themeVariables,
} from './settings';
import { listen } from '@tauri-apps/api/event';
import { formatShortcut } from './routes/Settings/lib/recorder';

// Create the app
const app = new App({
  target: document.getElementById('app'),
});

const readSettings = async (file: string) => {
  const path = await join(paths.get('appDataDirPath'), file);
  return parseSettings(await readTextFile(path).catch(() => ''));
};

(async () => {
  paths.set('appDataDirPath', await appDataDir());
  const [saved, theme] = await Promise.all([
    readSettings('preferences.json'),
    readSettings('theme.json'),
  ]);
  for (const [key, value] of Object.entries(completePreferences(saved)))
    preferences.set(key, value);
  for (const [name, value] of themeVariables(theme))
    document.documentElement.style.setProperty(name, value);

  // The app falls back to the default when the saved shortcut is unusable.
  const active = await invoke<string | null>('init_ns_panel', {
    shortcut: String(preferences.get('shortcut') ?? DEFAULT_SHORTCUT),
  });
  activeShortcut.set(active);

  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !get(settingsOnly)) {
      appWindow.hide();
    }
  });

  // Listen for Menu Bar event to open preferences emitted from main.rs
  const openSettings = () => {
    app.$set({
      appState: {
        app: false,
        settings: true,
      },
    });
  };
  await listen('PreferencesClicked', openSettings);

  // Keep Preferences reachable without changing the saved icon choice.
  let visible = preferences.get('menu_bar_icon');
  if (!active && !visible) {
    try {
      await invoke('show_menu_bar_icon', { visible: true });
      visible = true;
    } catch {
      openSettings();
    }
  }
  menuBarIconVisible.set(visible);

  const setUpLoginItem = async () => {
    const launchOnLogin = preferences.get('launch_on_login');
    if (typeof launchOnLogin === 'boolean') await applyLoginItem(launchOnLogin);
  };

  if (await invoke<boolean>('first_launch')) {
    if (active) {
      const shortcut = formatShortcut(active.split('+'), '');
      app.$set({ footerText: `Press ${shortcut} to open Verve any time` });
    }
    // Its permission prompt would take focus, which hides the launcher.
    window.addEventListener('blur', setUpLoginItem, { once: true });
    await invoke('show_app');
  } else {
    if (get(settingsOnly)) await invoke('show_app');
    await setUpLoginItem();
  }
})();

export default app;
