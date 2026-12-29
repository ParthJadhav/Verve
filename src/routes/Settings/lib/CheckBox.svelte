<script lang="ts">
  export let disabled = false;
  export let id: string;
  export let isChecked: boolean;
  export let onToggle: (event: MouseEvent) => void;
</script>

<label class="switch">
  <input
    type="checkbox"
    {id}
    {disabled}
    bind:checked={isChecked}
    on:click={onToggle}
  />
  <span class="slider round" />
</label>

<style>
  .switch {
    position: relative;
    display: inline-block;
    width: 45px;
    height: 18px;
  }

  .switch input {
    opacity: 0;
    width: 0;
    height: 0;
  }

  .slider {
    position: absolute;
    cursor: pointer;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    background-color: var(--secondary-bg-color);
    transition: background-color 160ms ease-out;
  }

  input:disabled + .slider {
    cursor: default;
    opacity: 0.6;
  }

  .slider.round {
    border-radius: 5px;
  }

  .slider:before {
    position: absolute;
    content: '';
    height: 12px;
    width: 12px;
    left: 3px;
    bottom: 3px;
    background-color: var(--primary-text-color);
    transition: transform 160ms ease-out;
  }

  input:checked + .slider {
    background-color: var(--primary-accent-color);
  }

  input:checked + .slider:before {
    transform: translateX(27px);
  }

  .slider.round:before {
    border-radius: 50%;
  }

  input:focus-visible + .slider {
    outline: 2px solid var(--secondary-accent-color);
    outline-offset: 2px;
  }

  @media (prefers-reduced-motion: reduce) {
    .slider,
    .slider:before {
      transition: none;
    }
  }
</style>
