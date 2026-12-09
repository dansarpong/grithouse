<script lang="ts">
  import type { Task } from '../core';
  import { habits } from '../lib/habits.svelte';
  import { router } from '../lib/router.svelte';
  import { circleName } from '../lib/task-text';
  import Icon from './Icon.svelte';

  let {
    task,
    sub = '',
    lines = 3,
    ontoggle,
    onopen,
  }: {
    task: Task;
    sub?: string;
    /** Title lines before an ellipsis: 3 in lists, 2 on Today. */
    lines?: 2 | 3;
    ontoggle: (opener: HTMLElement) => void;
    /** On a laptop the task opens in the right panel over the page instead of going to its address. */
    onopen?: () => void;
  } = $props();

  const done = $derived(habits.taskDone(task));
  const high = $derived(task.priority === 'high');
  const href = $derived(`/tasks/${task.id}` as const);
</script>

<div class="task-box">
  <div class="task-row">
    <button
      type="button"
      class="task-check"
      aria-pressed={done}
      aria-label={circleName(task, habits.today)}
      onclick={(e) => ontoggle(e.currentTarget)}
    >
      <span class="task-circle" class:on={done}>
        {#if done}<Icon name="tick" size={14} stroke={3} />{/if}
      </span>
    </button>
    <a
      class="task-link"
      {href}
      onclick={(e) => {
        if (onopen && e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
          e.preventDefault();
          onopen();
        } else router.click(e, href);
      }}
    >
      <span class="task-body">
        <span class="task-title" class:done style:-webkit-line-clamp={lines}>{task.title}</span>
        {#if sub || high}
          <span class="task-sub num">
            {#if high}<span class="task-high-word">High{sub ? ' · ' : ''}</span>{/if}{sub}
          </span>
        {/if}
      </span>
      {#if high}<span class="task-high">High</span>{/if}
    </a>
  </div>
</div>
