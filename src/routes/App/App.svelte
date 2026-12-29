<script lang="ts">
  import { afterUpdate } from 'svelte';
  import { appWindow, LogicalSize } from '@tauri-apps/api/window';
  import SearchBar from './lib/SearchBar.svelte';
  import Footer from './lib/Footer.svelte';
  import SearchResult from './lib/SearchResult.svelte';
  import Settings from '../Settings/Settings.svelte';
  import { invoke } from '@tauri-apps/api/tauri';
  import { icons, settingsOnly } from '../../cache';
  import {
    FILE_RESULT,
    isActivation,
    isFileSearch,
    isReveal,
    moveSelection,
    navigationDelta,
    returnAction,
    visibleCount,
  } from './lib/launcher';

  export let appState = {
    app: true,
    settings: false,
  };
  export let footerText: string = 'verve.app';
  let results: string[] = [];
  let executionTime: number = 0;
  let resultType: number = 0;
  let query = '';
  let resultsQuery: string | null = null;
  let selected = -1;
  let searching = false;
  let input: HTMLInputElement;

  let generation = 0;
  let opening = false;
  let fileRequest: number | undefined;
  const invalidateSearch = () => {
    generation++;
    opening = false;
    searching = false;
    if (fileRequest !== undefined) {
      void invoke('cancel_file_search', { request: fileRequest });
      fileRequest = undefined;
    }
  };

  const onBlur = async () => {
    // The native panel orders itself out when it loses focus.
    if ($settingsOnly) return appWindow.show();
    reset();
    icons.clear();
    await appWindow.hide();
    appState.app = true;
    appState.settings = false;
  };

  let container: HTMLElement;
  afterUpdate(() => {
    void appWindow.setSize(new LogicalSize(750, container.clientHeight));
  });

  const search = async (searchPrompt: string) => {
    footerText = 'Loading...';
    invalidateSearch();
    const request = generation;
    searching = true;
    if (searchPrompt.startsWith('/')) fileRequest = request;
    try {
      const reply = await invoke<[string[], number, number]>('handle_input', {
        input: searchPrompt,
        request,
      });
      if (request !== generation) return;
      [results, executionTime, resultType] = reply;
      resultsQuery = searchPrompt;
      selected = visibleCount(results, resultType) > 0 ? 0 : -1;
    } catch {
      if (request === generation) {
        results = [];
        resultsQuery = null;
        selected = -1;
        footerText = 'Search failed';
      }
      return;
    } finally {
      if (fileRequest === request) fileRequest = undefined;
      if (request === generation) searching = false;
    }
    if (results.length === 0) {
      footerText = 'No results found';
      return;
    }
    if (resultType === 3) {
      footerText = 'Copy Answer ⏎';
      return;
    }
    footerText = `~ ${Math.floor(executionTime * 1000)} ms`;
    if (resultType === FILE_RESULT) footerText += ' · Reveal in Finder ⌘⏎';
  };

  const clearResults = () => {
    invalidateSearch();
    results = [];
    resultsQuery = null;
    selected = -1;
  };

  const reset = () => {
    clearResults();
    query = '';
    // The field does not exist while Settings is open.
    if (input) input.value = '';
    footerText = 'verve.app';
  };

  // A click acts on the row it hit, even while a newer search is in flight.
  // Revealing only applies to file results and never starts a search.
  const activate = async (index: number, clicked = false, reveal = false) => {
    if (opening) return;
    const action = returnAction({
      query: clicked ? resultsQuery ?? '' : query,
      resultsQuery,
      results,
      resultType,
      selected: index,
      searching: searching && !clicked,
    });
    if (reveal && (action.kind !== 'open' || resultType !== FILE_RESULT))
      return;
    if (action.kind === 'search') return search(action.query);
    if (action.kind === 'none') return;
    const request = generation;
    opening = true;
    try {
      if (action.kind === 'copy') {
        await navigator.clipboard.writeText(action.value);
      } else {
        await invoke(reveal ? 'reveal_command' : 'open_command', {
          path: action.path,
        });
      }
    } catch {
      if (request === generation) {
        opening = false;
        footerText =
          action.kind === 'copy'
            ? 'Couldn’t copy answer'
            : reveal
            ? 'Couldn’t reveal item'
            : 'Couldn’t open item';
      }
      return;
    }
    if (request !== generation) return;
    reset();
    await appWindow.hide();
  };

  const handleKeydown = (event: KeyboardEvent) => {
    if (!appState.app || !input) return;
    if (event.metaKey && event.key === ',') {
      event.preventDefault();
      appState.app = false;
      appState.settings = true;
      return;
    }
    if (event.key === 'Enter') {
      // Return never submits the form; plain, non-repeated Return activates
      // and ⌘Return reveals.
      event.preventDefault();
      if (isActivation(event)) void activate(selected);
      else if (isReveal(event)) void activate(selected, false, true);
      return;
    }
    const delta = navigationDelta(event);
    if (delta !== 0) {
      event.preventDefault();
      selected = moveSelection(
        selected,
        visibleCount(results, resultType),
        delta
      );
    }
    if (document.activeElement !== input) input.focus();
  };

  const handleInput = async (event: any) => {
    query = event.target.value;
    if (event.target.value === '') {
      clearResults();
      footerText = 'verve.app';
      return;
    }
    if (event.target.value.startsWith('/')) {
      clearResults();
      // this signifies a full drive search. Searches in /Users folder
      footerText = isFileSearch(query)
        ? 'Press Enter to search'
        : 'Type a filename to search';
      return;
    }
    search(event.target.value);
  };
</script>

<svelte:window on:blur={onBlur} on:keydown={handleKeydown} />

<main class="container" bind:this={container}>
  {#if appState.app}
    <SearchBar bind:input on:input={handleInput} />
    <SearchResult
      {results}
      {resultType}
      {selected}
      on:activate={event => activate(event.detail, true)}
    />
    <Footer {footerText} />
  {/if}
  {#if appState.settings}
    <Settings />
  {/if}
</main>

<style>
  .container {
    width: 100%;
    background-color: var(--primary-bg-color);
    border-radius: 10px;
  }
</style>
