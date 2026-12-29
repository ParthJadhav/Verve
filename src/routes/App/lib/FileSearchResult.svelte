<script lang="ts">
  import { getDisplayName, getTruncatedFilePath } from '../../../utils/path';
  import { getIcon } from '../../../utils/icon';
  export let filePath: string;
  export let resultType: number;
  export let selected = false;
</script>

<!-- mousedown is prevented so clicking a row never takes focus from the search field -->
<button
  on:click
  on:mousedown|preventDefault
  class="searchResult"
  class:searchResultFocused={selected}
  role="option"
  aria-selected={selected}
  tabindex="-1"
  title={filePath}
>
  <div class="resultContent">
    {#await getIcon(filePath)}
      <span class="icon" />
    {:then icon}
      <img class="icon" src={icon} alt="" />
    {/await}
    <p class="fileName">
      {getDisplayName(filePath)}
    </p>
  </div>
  {#if resultType == 2}
    <div class="resultPathDiv">
      <p class="resultPathText">
        {getTruncatedFilePath(filePath)}
      </p>
    </div>
  {/if}
</button>

<style>
  .resultPathDiv {
    margin-left: 16px;
    min-width: 0;
    max-width: 40%;
  }

  .resultPathText {
    font-family: Helvetica;
    font-style: normal;
    font-weight: 500;
    font-size: 12px;
    line-height: 20px;
    margin: 0;
    color: var(--secondary-text-color);
    text-align: right;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .searchResult {
    margin-top: 7px;
    margin-inline: 12px;
    box-sizing: border-box;
    display: flex;
    flex-direction: row;
    align-items: center;
    padding: 0px 12px;
    width: calc(100% - 24px);
    height: 43px;
    background: transparent;
    border: none;
    border-radius: 8px;
    flex: none;
    order: 1;
    flex-grow: 0;
  }
  .resultContent {
    display: flex;
    flex-direction: row;
    align-items: center;
    flex: 1 1 auto;
    min-width: 0;
  }

  .icon {
    display: inline-flex;
    flex: none;
    width: 24px;
    height: 24px;
    margin-right: 8px;
  }

  .fileName {
    font-family: Helvetica;
    font-style: normal;
    font-weight: 500;
    font-size: 14px;
    line-height: 20px;
    margin: 0;
    color: var(--primary-text-color);
    text-align: left;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
</style>
