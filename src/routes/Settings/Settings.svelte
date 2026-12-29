<script>
  import MenuButton from './lib/MenuButton.svelte';
  import ShortcutControl from './lib/controls/ShortcutControl.svelte';
  import StartAtLoginControl from './lib/controls/StartAtLoginControl.svelte';
  import MenuBarIconControl from './lib/controls/MenuBarIconControl.svelte';
  import {
    activeShortcut,
    loginItemOverride,
    menuBarIconVisible,
    preferences,
  } from '../../cache';
  import { invoke } from '@tauri-apps/api/tauri';

  // Without a saved choice, the switch shows what the Mac is set to do. Kept
  // out of `preferences`, where the next launch would apply it as a choice.
  let isLoginItem = false;
  if (!preferences.has('launch_on_login'))
    invoke('is_login_item').then(listed => (isLoginItem = listed));
</script>

<div class="Settings prevent-select">
  <div class="menu-buttons">
    <MenuButton icon="setting" text="General" />
  </div>
  <hr class="seperator" />
  <div class="controls">
    <ShortcutControl />
    <StartAtLoginControl
      startAtLogin={$loginItemOverride ??
        preferences.get('launch_on_login') ??
        isLoginItem}
    />
    <MenuBarIconControl
      menuBarIcon={$menuBarIconVisible}
      disabled={!$activeShortcut}
    />
  </div>
</div>

<style>
  .menu-buttons {
    display: flex;
    justify-content: center;
    padding: 12px 0;
  }

  .controls {
    display: flex;
    flex-direction: column;
    align-items: center;
    width: min(300px, calc(100% - 48px));
    margin: 0 auto;
    padding: 24px 0;
    gap: 16px;
  }

  .Settings {
    position: relative;
    width: 100%;
    background: var(--primary-bg-color);
    border-radius: 10px;
    align-items: center;
    text-align: center;
  }

  .prevent-select {
    -webkit-user-select: none; /* Safari */
    -ms-user-select: none; /* IE 10 and IE 11 */
    user-select: none; /* Standard syntax */
  }
</style>
