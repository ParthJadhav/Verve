<script lang="ts">
  import {
    activeShortcut,
    menuBarIconVisible,
    preferences,
    paths,
  } from '../../../../cache';
  import { writeTextFile } from '@tauri-apps/api/fs';
  import { invoke } from '@tauri-apps/api/tauri';
  import { formatShortcut, record } from '../recorder';

  let recording = false;
  let keys: string[] = [];
  let rejected = false;

  async function save(recorded: string[]) {
    let shortcut: string;
    try {
      // The old shortcut keeps working unless the new one is accepted.
      shortcut = await invoke<string>('set_shortcut', {
        shortcut: recorded.join('+'),
      });
    } catch {
      rejected = true;
      return;
    }
    const restoreHiddenIcon =
      !$activeShortcut &&
      $menuBarIconVisible &&
      !preferences.get('menu_bar_icon');
    $activeShortcut = shortcut;
    preferences.set('shortcut', shortcut);
    await writeTextFile(
      `${paths.get('appDataDirPath')}/preferences.json`,
      JSON.stringify(Object.fromEntries(preferences), null, 4)
    );
    if (restoreHiddenIcon) {
      try {
        await invoke('show_menu_bar_icon', { visible: false });
        $menuBarIconVisible = false;
      } catch {
        // Keep showing the icon as visible, with the switch unlocked.
      }
    }
  }

  function handleKey(event: KeyboardEvent) {
    if (!recording) return;
    // Keep Escape from hiding the window and other keys from doing anything.
    event.preventDefault();
    event.stopPropagation();
    const next = record(event);
    if (next.kind === 'pending') {
      keys = next.keys;
      return;
    }
    recording = false;
    if (next.kind === 'done') void save(next.keys);
  }

  function startRecording() {
    keys = [];
    rejected = false;
    recording = true;
  }

  $: label = recording
    ? formatShortcut(keys) || 'Recording...'
    : rejected
    ? 'Not available'
    : $activeShortcut
    ? formatShortcut($activeShortcut.split('+'))
    : 'No shortcut';
</script>

<svelte:window on:keydown|capture={handleKey} on:keyup|capture={handleKey} />

<div class="shortcut-control">
  <p>Hotkey:</p>
  <input
    id="key-recorder"
    type="button"
    value={label}
    on:click={startRecording}
  />
</div>

<style>
  .shortcut-control {
    width: 100%;
    min-height: 32px;
    display: flex;
    flex-direction: row;
    align-items: center;
    justify-content: space-between;
  }
  p {
    font-size: 16px;
    color: var(--primary-text-color);
    margin: 0;
  }
  #key-recorder {
    background: var(--secondary-bg-color);
    border-radius: 4px;
    margin: 0;
    padding: 8px;
    border: none;
    color: var(--primary-text-color);
    font-size: 12px;
    font-weight: bold;
    text-transform: uppercase;
  }
</style>
