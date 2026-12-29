<script lang="ts">
  export let answer: string;
</script>

<div class="result">
  <button
    class="calculation-button"
    on:click
    on:mousedown|preventDefault
    role="option"
    aria-selected="true"
    tabindex="-1"
  >
    <p>{answer}</p>
  </button>
</div>

<style>
  .result {
    display: flex;
    flex-direction: row;
    justify-content: space-between;
    align-items: center;
    border: none;
    border-radius: 8px;
    width: calc(100% - 24px);
    height: 43px;
    background-color: var(--highlight-overlay);
    margin-top: 7px;
    margin-inline: 12px;
  }
  .calculation-button {
    display: flex;
    flex-direction: row;
    justify-content: center;
    align-items: center;
    width: 100%;
    height: 100%;
    background: transparent;
    border: none;
    outline: none;
  }
  p {
    margin: 0;
    padding: 0;
    color: var(--primary-text-color);
    font-size: 16px;
  }
</style>
