<script lang="ts">
  import Slider from '../CheckBox.svelte';
  import { applyLoginItem, preferences, paths } from '../../../../cache';
  import { writeTextFile } from '@tauri-apps/api/fs';
  export let startAtLogin: boolean = false;

  async function updateLaunchAtLoginPreference(event: MouseEvent) {
    const enable = (event.currentTarget as HTMLInputElement).checked;
    preferences.set('launch_on_login', enable);
    const saving = writeTextFile(
      `${paths.get('appDataDirPath')}/preferences.json`,
      JSON.stringify(Object.fromEntries(preferences), null, 4)
    );
    const listed = await applyLoginItem(enable, saving);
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
