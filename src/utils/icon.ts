import { resolveResource } from '@tauri-apps/api/path';
import { convertFileSrc, invoke } from '@tauri-apps/api/tauri';
import { icons } from '../cache';

const loadIcon = async (path: string) =>
  (await invoke<string | null>('get_icon', { path }).catch(() => null)) ??
  convertFileSrc(await resolveResource('assets/default.svg'));

// Finder's icon for an app, file or folder. Kept only while the launcher is
// open, so an updated app shows its new icon the next time.
export const getIcon = (path: string) => {
  let icon = icons.get(path);
  if (!icon) icons.set(path, (icon = loadIcon(path)));
  return icon;
};
