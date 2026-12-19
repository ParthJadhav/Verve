<script lang="ts">
  import { onMount } from 'svelte';
  export let input: HTMLInputElement;
  onMount(function () {
    input.focus();
  });
</script>

<div>
  <form action="" id="searchBarForm" on:submit|preventDefault>
    <input
      type="text"
      placeholder="search"
      id="searchBarInput"
      bind:this={input}
      on:input
      spellcheck="false"
    />
  </form>
</div>

<style>
  div {
    margin-bottom: 16px;
  }
  #searchBarInput {
    width: 100%;
    height: 56px;
    border-radius: 8px 8px 0px 0px;
    background: var(--dark-overlay);
    padding-left: 16px;
    border: none;
    border-bottom: 1px solid var(--highlight-overlay);
    font-family: Helvetica;
    font-style: normal;
    color: var(--primary-text-color);
    font-weight: 500;
    font-size: 18px;
    line-height: 20px;
    outline: none;
  }

  #searchBarForm {
    width: 733px;
    height: 56px;
    background: transparent;
    border-radius: 10px;
    border: none;
  }
</style>
