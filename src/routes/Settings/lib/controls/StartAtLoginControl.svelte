<script context="module" lang="ts">
  // Shared, as Settings can be closed and opened again during a save.
  let saving = false;
  // Puts back the switch on screen, which may not be the one clicked.
  let undo: (enable: boolean) => void;
</script>

<script lang="ts">
  import Slider from '../CheckBox.svelte';
  import {
    applyLoginItem,
    loginItemOverride,
    preferences,
    paths,
  } from '../../../../cache';
  import { writeTextFile } from '@tauri-apps/api/fs';
  export let startAtLogin: boolean = false;

  undo = enable => (startAtLogin = $loginItemOverride ?? !enable);

  async function updateLaunchAtLoginPreference(event: MouseEvent) {
    // Another click would lose track of the choice to go back to.
    if (saving) return event.preventDefault();
    const enable = (event.currentTarget as HTMLInputElement).checked;
    const hadChoice = preferences.has('launch_on_login');
    const choice = preferences.get('launch_on_login');
    // Set before saving, as closing the first launch applies it right away.
    preferences.set('launch_on_login', enable);
    saving = true;
    try {
      await writeTextFile(
        `${paths.get('appDataDirPath')}/preferences.json`,
        JSON.stringify(Object.fromEntries(preferences), null, 4)
      );
    } catch {
      if (hadChoice) preferences.set('launch_on_login', choice);
      else preferences.delete('launch_on_login');
      undo(enable);
      return;
    } finally {
      saving = false;
    }
    const listed = await applyLoginItem(enable);
    // Repeated failures can leave the store unchanged.
    if (listed !== undefined) startAtLogin = listed;
  }
</script>

<div class="shortcut-control">
  <p>Start at login:</p>
  <Slider
    id={'launch-on-login-checkbox'}
    bind:isChecked={startAtLogin}
    onToggle={updateLaunchAtLoginPreference}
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
</style>
