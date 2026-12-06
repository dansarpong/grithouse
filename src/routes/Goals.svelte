<script lang="ts">
  import AppShell from '../components/AppShell.svelte';
  import PendingNote from '../components/PendingNote.svelte';
  import { longDate } from '../lib/dates';
</script>

<AppShell title="Goals" dateLabel={longDate(new Date())}>
  <div class="page-body" style="display: flex; flex-direction: column; gap: 16px;">
    <div class="empty">
      <span class="label muted">No goals yet</span>
      <h2 class="title2">A goal gives your habits somewhere to go.</h2>
      <p class="body">
        Pick something with a finish line, like “Exercise 48 times by the end of February”.
      </p>
    </div>
    <!-- The goal editor arrives in M4: "Create a goal", the example goal and the rest of the sentence replace this note then. -->
    <PendingNote text="Creating goals arrives in a later update." />
  </div>
</AppShell>
