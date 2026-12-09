<script lang="ts">
  import { tick } from 'svelte';

  let {
    name,
    line,
    time,
    on,
    onswitch,
    ontime,
    last = false,
  }: {
    name: string;
    line: string;
    /** `HH:MM`, or null for a habit with no time yet ("Set time"). */
    time: string | null;
    on: boolean;
    onswitch: (on: boolean) => void;
    ontime: (time: string) => void;
    last?: boolean;
  } = $props();

  let timeBox: HTMLInputElement | undefined = $state();
  // Turning the switch on with no time sets 09:00 and moves focus to it, so it can be changed at once.
  let focusNext = false;
  $effect(() => {
    if (time && focusNext && timeBox) {
      focusNext = false;
      void tick().then(() => timeBox?.focus());
    }
  });

  function flip() {
    if (!on && !time) focusNext = true;
    onswitch(!on);
  }
</script>

<div class="rem-box">
  <div class="rem-row" class:last>
    <div class="rem-text">
      <span class="rem-name">{name}</span>
      <span class="rem-line">{line}</span>
    </div>
    <div class="rem-ctl">
      {#if time}
        <input
          type="time"
          class="rem-time num"
          value={time}
          bind:this={timeBox}
          aria-label={`Reminder time for ${name}`}
          onchange={(e) => {
            const v = e.currentTarget.value;
            if (v) ontime(v);
            else e.currentTarget.value = time;
          }}
        />
      {:else}
        <button
          type="button"
          class="rem-set"
          aria-label={`Set a reminder time for ${name}`}
          onclick={() => {
            focusNext = true;
            onswitch(true);
          }}
        >
          Set time
        </button>
      {/if}
      <button
        type="button"
        class="switch"
        role="switch"
        aria-checked={on}
        aria-label={`Remind me: ${name}`}
        onclick={flip}
      >
        <span></span>
      </button>
    </div>
  </div>
</div>
