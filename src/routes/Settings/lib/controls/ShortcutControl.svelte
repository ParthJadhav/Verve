<script lang="ts">
  import { preferences, paths } from '../../../../cache';
  import { writeTextFile } from '@tauri-apps/api/fs';
  import { invoke } from '@tauri-apps/api/tauri';
  import { formatShortcut, record } from '../recorder';

  let shortcut: string = preferences.get('shortcut');
  let recording = false;
  let keys: string[] = [];
  let status: 'idle' | 'saving' | 'saved' | 'unavailable' | 'unsaved' = 'idle';

  async function save(recorded: string[]) {
    status = 'saving';
    try {
      // The old shortcut keeps working unless the new one is accepted.
      shortcut = await invoke<string>('set_shortcut', {
        shortcut: recorded.join('+'),
      });
    } catch {
      status = 'unavailable';
      return;
    }
    preferences.set('shortcut', shortcut);
    try {
      await writeTextFile(
        `${paths.get('appDataDirPath')}/preferences.json`,
        JSON.stringify(Object.fromEntries(preferences), null, 4)
      );
      status = 'saved';
    } catch {
      // The shortcut is active for this session, but was not persisted.
      status = 'unsaved';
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
    status = 'idle';
    recording = true;
  }

  $: label = recording
    ? formatShortcut(keys) || 'Recording...'
    : status === 'unsaved'
    ? 'Not saved'
    : status === 'unavailable'
    ? 'Not available'
    : formatShortcut(shortcut.split('+'));
</script>

<svelte:window on:keydown|capture={handleKey} on:keyup|capture={handleKey} />

<div class="shortcut-control">
  <p>Hotkey:</p>
  <input
    id="key-recorder"
    type="button"
    value={label}
    disabled={status === 'saving'}
    class:saved={status === 'saved'}
    class:rejected={status === 'unavailable' || status === 'unsaved'}
    on:click={startRecording}
  />
</div>

<style>
  .shortcut-control {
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
  .saved {
    --feedback: #4ade80;
  }
  .rejected {
    --feedback: #f87171;
  }
  .saved,
  .rejected {
    animation: feedback 900ms ease-out;
  }
  @keyframes feedback {
    0%,
    40% {
      box-shadow: 0 0 0 2px var(--feedback);
    }
    100% {
      box-shadow: 0 0 0 2px transparent;
    }
  }
</style>
