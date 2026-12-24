import { writable } from 'svelte/store';

export const preferences = new Map();
export const paths = new Map();
export const icons = new Map<string, Promise<string>>();
// True when Verve could not be set to start at login. Kept out of `preferences`,
// which holds the saved choice, so the next launch tries again.
export const loginItemFailed = writable(false);
