<script lang="ts">
  import { appWindow, LogicalSize } from '@tauri-apps/api/window';
  import SearchBar from './lib/SearchBar.svelte';
  import Footer from './lib/Footer.svelte';
  import SearchResult from './lib/SearchResult.svelte';
  import Settings from '../Settings/Settings.svelte';
  import { invoke } from '@tauri-apps/api/tauri';

  export let appState = {
    app: true,
    settings: false,
  };
  let results: string[] = [];
  let executionTime: number = 0;
  let resultType: number = 0;
  let footerText: string = 'verve.app';

  document.onkeyup = function (event) {
    if (event.metaKey && event.key === ',') {
      appState.app = false;
      appState.settings = true;
    }
  };

  let generation = 0;
  let fileRequest: number | undefined;
  const invalidateSearch = () => {
    generation++;
    if (fileRequest !== undefined) {
      void invoke('cancel_file_search', { request: fileRequest });
      fileRequest = undefined;
    }
  };

  const onBlur = async () => {
    invalidateSearch();
    await appWindow.hide();
    appState.app = true;
    appState.settings = false;
  };

  $: if (appState.app || appState.settings) {
    void appWindow.setSize(new LogicalSize(750, appState.settings ? 352 : 100));
  }

  const search = async (searchPrompt: string) => {
    footerText = 'Loading...';
    invalidateSearch();
    const request = generation;
    if (searchPrompt.startsWith('/')) fileRequest = request;
    try {
      const reply = await invoke<[string[], number, number]>('handle_input', { input: searchPrompt, request });
      if (request !== generation) return;
      [results, executionTime, resultType] = reply;
    } catch {
      if (request === generation) {
        results = [];
        footerText = 'Search failed';
      }
      return;
    } finally {
      if (fileRequest === request) fileRequest = undefined;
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
  };

  document.addEventListener('keydown', async (event: any) => {
    if (event.keyCode == 13) {
      event.preventDefault();
      if (event.target?.value?.startsWith('/')) {
        search(event.target.value);
      }
    }
  });

  const handleInput = async (event: any) => {
    if (event.target.value === '') {
      invalidateSearch();
      results = [];
      footerText = 'verve.app';
      return;
    }
    if (event.target.value.startsWith('/')) {
      invalidateSearch();
      results = [];
      // this signifies a full drive search. Searches in /Users folder
      footerText = 'Press Enter to search';
      return;
    }
    search(event.target.value);
  };
</script>

<svelte:window on:blur={onBlur} />

<main class="container">
  {#if appState.app}
    <SearchBar on:input={handleInput} />
    <SearchResult bind:results {resultType} />
    <Footer {footerText} />
  {/if}
  {#if appState.settings}
    <Settings />
  {/if}
</main>

<style>
  .container {
    height: 100%;
    width: 750px;
    background-color: var(--primary-bg-color);
    border-radius: 10px;
  }
</style>
