<script lang="ts">
  export let results: string[];
  export let resultType: number;
  export let selected: number;

  import { appWindow, LogicalSize } from '@tauri-apps/api/window';
  import { afterUpdate, createEventDispatcher } from 'svelte';
  import CalculationResult from './CalculationResult.svelte';
  import FileSearchResult from './FileSearchResult.svelte';
  import { CALCULATION_RESULT, VISIBLE_RESULTS } from './launcher';

  const dispatch = createEventDispatcher<{ activate: number }>();

  // Focus stays in the search field; rows are highlighted, never focused.
  afterUpdate(async () => {
    const height = document.getElementsByClassName('container')[0].clientHeight;
    await appWindow.setSize(new LogicalSize(750, height));
  });
</script>

<div class="searchResults" role="listbox" aria-label="Results">
  {#if results.length > 0 && results[0] !== ' '}
    {#if resultType !== CALCULATION_RESULT}
      {#each results.slice(0, VISIBLE_RESULTS) as result, index}
        <FileSearchResult
          filePath={result}
          {resultType}
          selected={index === selected}
          on:click={() => dispatch('activate', index)}
        />
      {/each}
    {:else}
      <CalculationResult
        answer={results[0]}
        on:click={() => dispatch('activate', 0)}
      />
    {/if}
  {/if}
</div>

<style>
  :global(.searchResultFocused) {
    background: var(--highlight-overlay) !important;
    outline: 0 !important;
    border-radius: 8px;
  }
</style>
