import { invoke } from '@tauri-apps/api/tauri';
import { writable } from 'svelte/store';

export const preferences = new Map();
export const paths = new Map();
export const icons = new Map<string, Promise<string>>();
// The hotkey that opens Verve now. `preferences` has the one that was saved.
export const activeShortcut = writable('');
// Keep the Mac's answer separate from the choice to retry next launch.
export const loginItemOverride = writable<boolean | undefined>(undefined);
let loginItemRequest = 0;

export async function applyLoginItem(enable: boolean) {
  const request = ++loginItemRequest;
  const done = await invoke<boolean>('launch_on_login', { enable });
  if (request !== loginItemRequest) return;
  const listed =
    done === false
      ? Boolean(await invoke<boolean>('is_login_item'))
      : undefined;
  if (request !== loginItemRequest) return;
  loginItemOverride.set(listed);
  return listed;
}
