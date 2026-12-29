<script lang="ts">
  import Slider from '../CheckBox.svelte';
  import { menuBarIconVisible, preferences, paths } from '../../../../cache';
  import { writeTextFile } from '@tauri-apps/api/fs';
  import { invoke } from '@tauri-apps/api/tauri';
  export let disabled = false;
  export let menuBarIcon: boolean = false;

  async function updateMenuBarIconPreference(event: MouseEvent) {
    const visible = (event.currentTarget as HTMLInputElement).checked;
    preferences.set('menu_bar_icon', visible);
    await invoke('show_menu_bar_icon', { visible });
    $menuBarIconVisible = visible;
    await writeTextFile(
      `${paths.get('appDataDirPath')}/preferences.json`,
      JSON.stringify(Object.fromEntries(preferences), null, 4)
    );
  }
</script>

<div class="shortcut-control">
  <p>Show in menu bar:</p>
  <Slider
    id={'menu-bar-icon-checkbox'}
    {disabled}
    isChecked={menuBarIcon}
    onToggle={updateMenuBarIconPreference}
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
