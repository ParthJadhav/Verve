<script context="module" lang="ts">
  import { writable } from 'svelte/store';

  // Shared, as Settings can be closed and opened again during a save.
  let saving = false;
  const saveFailed = writable(false);
</script>

<script lang="ts">
  import { onDestroy } from 'svelte';
  import { activeShortcut, preferences, paths } from '../../../../cache';
  import { writeTextFile } from '@tauri-apps/api/fs';
  import { invoke } from '@tauri-apps/api/tauri';
  import { formatShortcut, record } from '../recorder';

  let recording = false;
  let keys: string[] = [];
  let rejected = false;

  onDestroy(() => saveFailed.set(false));

  // The old shortcut keeps working unless the new one is accepted.
  async function activate(shortcut: string) {
    $activeShortcut = await invoke<string>('set_shortcut', { shortcut });
  }

  async function save(recorded: string[]) {
    const working = $activeShortcut;
    const stored = preferences.get('shortcut');
    saving = true;
    try {
      await activate(recorded.join('+'));
    } catch {
      rejected = true;
      saving = false;
      return;
    }
    preferences.set('shortcut', $activeShortcut);
    try {
      await writeTextFile(
        `${paths.get('appDataDirPath')}/preferences.json`,
        JSON.stringify(Object.fromEntries(preferences), null, 4)
      );
    } catch {
      preferences.set('shortcut', stored);
      // If this is refused, the new shortcut still works and stays on screen.
      await activate(working).catch(() => {});
      saveFailed.set(true);
    } finally {
      saving = false;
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
    // Another shortcut would lose track of the one to go back to.
    if (saving) return;
    keys = [];
    rejected = false;
    saveFailed.set(false);
    recording = true;
  }

  $: label = recording
    ? formatShortcut(keys) || 'Recording...'
    : rejected
    ? 'Not available'
    : formatShortcut($activeShortcut.split('+'));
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
  {#if $saveFailed}
    <span class="error" role="alert">Couldn’t save hotkey</span>
  {/if}
</div>

<style>
  .shortcut-control {
    position: relative;
    width: 30%;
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
    padding: 8px;
    border: none;
    color: var(--primary-text-color);
    font-size: 12px;
    font-weight: bold;
    text-transform: uppercase;
  }
  /* In the gap below the row, so that no control moves. */
  .error {
    position: absolute;
    top: 100%;
    right: 0;
    margin-top: 6px;
    color: var(--primary-text-color);
    font-size: 12px;
    white-space: nowrap;
  }
</style>
