// Keyboard model for the launcher, modelled on Spotlight and Raycast: focus
// stays in the search field, ↑/↓ (and Ctrl-P/Ctrl-N) move a highlighted row,
// and Return acts on the highlighted row of the results for the current query.

export const VISIBLE_RESULTS = 5;
export const FILE_RESULT = 2;
export const CALCULATION_RESULT = 3;

export interface KeyLike {
  key: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
  shiftKey?: boolean;
  repeat?: boolean;
  isComposing?: boolean;
}

export interface LauncherState {
  query: string; // current search field value
  resultsQuery: string | null; // query the displayed results belong to
  results: string[];
  resultType: number;
  selected: number; // -1 when nothing is selected
  searching: boolean; // a search for `query` is in flight
}

export type ReturnAction =
  | { kind: 'none' }
  | { kind: 'search'; query: string }
  | { kind: 'open'; path: string }
  | { kind: 'copy'; value: string };

export const visibleCount = (results: string[], resultType: number) =>
  resultType === CALCULATION_RESULT
    ? Math.min(results.length, 1)
    : Math.min(results.length, VISIBLE_RESULTS);

// -1 for up, 1 for down, 0 for any other key.
export const navigationDelta = (event: KeyLike): number => {
  if (event.isComposing || event.metaKey || event.altKey) return 0;
  if (event.key === 'ArrowDown' && !event.ctrlKey) return 1;
  if (event.key === 'ArrowUp' && !event.ctrlKey) return -1;
  if (event.ctrlKey && event.key === 'n') return 1;
  if (event.ctrlKey && event.key === 'p') return -1;
  return 0;
};

// Wraps at both ends; an empty list keeps nothing selected.
export const moveSelection = (
  selected: number,
  count: number,
  delta: number
) => {
  if (count <= 0) return -1;
  if (selected < 0 || selected >= count) return delta < 0 ? count - 1 : 0;
  return (selected + delta + count) % count;
};

// Held-down auto-repeat and IME composition never act on a result.
const isReturn = (event: KeyLike) =>
  event.key === 'Enter' &&
  !event.repeat &&
  !event.isComposing &&
  !event.ctrlKey &&
  !event.altKey &&
  !event.shiftKey;

// Plain Return only.
export const isActivation = (event: KeyLike) =>
  isReturn(event) && !event.metaKey;

// ⌘Return only.
export const isReveal = (event: KeyLike) => isReturn(event) && !!event.metaKey;

// A slash query with a name: something besides slashes and spaces.
export const isFileSearch = (query: string) =>
  query.startsWith('/') && /[^/\s]/.test(query);

export const returnAction = (state: LauncherState): ReturnAction => {
  const { query, resultsQuery, results, resultType, selected, searching } =
    state;
  if (query.trim() === '' || searching) return { kind: 'none' };
  if (resultsQuery === query) {
    const count = visibleCount(results, resultType);
    if (count === 0) return { kind: 'none' };
    const index = selected >= 0 && selected < count ? selected : 0;
    return resultType === CALCULATION_RESULT
      ? { kind: 'copy', value: results[0] }
      : { kind: 'open', path: results[index] };
  }
  // Results on screen are stale. A file (slash) query only runs on Return.
  if (isFileSearch(query)) return { kind: 'search', query };
  return { kind: 'none' };
};
