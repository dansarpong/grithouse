<script lang="ts">
  import AppShell from '../components/AppShell.svelte';
  import { weekRange } from '../lib/dates';
  import { router } from '../lib/router.svelte';
</script>

<AppShell title="Results" label={`This week · ${weekRange(new Date())}`}>
  <div class="page-body" style="display: flex; flex-direction: column; gap: 16px;">
    <div class="empty">
      <h2 class="title2">Nothing to count yet.</h2>
      <p class="body">
        Each week, this shows how every habit did against its weekly target, Monday to Sunday. Your
        first check-in starts it.
      </p>
    </div>
    <div class="skeleton-table" aria-hidden="true">
      <div class="skeleton-row head">
        <span class="label">Habit</span><span class="label r">Days</span><span class="label r">
          Target
        </span>
      </div>
      {#each [0, 1, 2] as n (n)}
        <div class="skeleton-row"><i></i><i></i><i></i></div>
      {/each}
    </div>
    <a
      class="btn btn-secondary"
      href="/"
      onclick={(e) => {
        e.preventDefault();
        router.go('/');
      }}
    >
      <span>Go to Today</span>
    </a>
  </div>
</AppShell>
