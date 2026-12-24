<script lang="ts">
  import Slider from '../CheckBox.svelte';
  import { loginItemFailed, preferences, paths } from '../../../../cache';
  import { writeTextFile } from '@tauri-apps/api/fs';
  import { invoke } from '@tauri-apps/api/tauri';
  export let startAtLogin: boolean = false;

  async function updateLaunchAtLoginPreference(event: MouseEvent) {
    const enable = (event.currentTarget as HTMLInputElement).checked;
    preferences.set('launch_on_login', enable);
    await writeTextFile(
      `${paths.get('appDataDirPath')}/preferences.json`,
      JSON.stringify(Object.fromEntries(preferences), null, 4)
    );
    const done = await invoke('launch_on_login', { enable });
    const failed = enable && done === false;
    loginItemFailed.set(failed);
    // A repeated failure leaves the store as it was, so reset the switch here.
    if (failed) startAtLogin = false;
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
</style>
