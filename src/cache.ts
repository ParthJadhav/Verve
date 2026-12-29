import { invoke } from '@tauri-apps/api/tauri';
import { derived, writable } from 'svelte/store';

export const preferences = new Map();
export const activeShortcut = writable<string | null>(null);
export const menuBarIconVisible = writable(true);
export const settingsOnly = derived(
  [activeShortcut, menuBarIconVisible],
  ([shortcut, visible]) => !shortcut && !visible
);
export const paths = new Map();
export const icons = new Map<string, Promise<string>>();
// Keep the Mac's answer separate from the choice to retry next launch.
export const loginItemOverride = writable<boolean | undefined>(undefined);
let loginItemRequest = 0;
// Settles when macOS has answered every change sent so far.
let loginItemQueue: Promise<unknown> = Promise.resolve();

export async function applyLoginItem(enable: boolean) {
  const request = ++loginItemRequest;
  const change = loginItemQueue.then(() =>
    invoke<boolean>('launch_on_login', { enable })
  );
  loginItemQueue = change.catch(() => {});
  const done = await change;
  if (request !== loginItemRequest) return;
  const listed =
    done === false
      ? Boolean(await invoke<boolean>('is_login_item'))
      : undefined;
  if (request !== loginItemRequest) return;
  loginItemOverride.set(listed);
  return listed;
}
