<script lang="ts">
  import { onMount } from 'svelte';
  export let input: HTMLInputElement;
  onMount(function () {
    input.focus();
  });
</script>

<form action="" id="searchBarForm" on:submit|preventDefault>
  <input
    type="text"
    placeholder="Search"
    id="searchBarInput"
    bind:this={input}
    on:input
    spellcheck="false"
  />
</form>

<style>
  #searchBarForm,
  #searchBarInput {
    box-sizing: border-box;
    width: 100%;
    height: 56px;
    margin: 0;
  }

  #searchBarInput::placeholder {
    color: var(--secondary-text-color);
    opacity: 1;
  }

  #searchBarInput {
    border-radius: 8px 8px 0px 0px;
    background: var(--dark-overlay);
    padding: 0 16px;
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
    background: transparent;
    border-radius: 10px;
    border: none;
  }
</style>
