<script lang="ts">
  import AppShell from '../components/AppShell.svelte';
  import Icon from '../components/Icon.svelte';
  import PendingNote from '../components/PendingNote.svelte';
  import { longDate, shortDate } from '../lib/dates';

  const now = new Date();
</script>

<AppShell title="Today" dateRight={shortDate(now)} dateLabel={longDate(now)}>
  <div class="page-body" style="display: flex; flex-direction: column; gap: 16px;">
    <div class="empty">
      <h2 class="title2">Start with one habit you already half-do.</h2>
      <p class="body">Link it to a goal you care about. Every tick then shows that goal move.</p>
    </div>
    <div class="example-row" aria-hidden="true">
      <span class="example-box"></span>
      <div class="example-body">
        <span class="row-title">Read 20 pages</span>
        <span style="font-size: 13px;">In bed, before lights out</span>
        <span class="goal-line">
          <Icon name="arrow-right" size={12} stroke={2.5} />Read 12 books in 2027 · 0/12
        </span>
      </div>
    </div>
    <!-- The habit and goal editors arrive in M2 and M4. "Add a habit" and "Set a goal first" replace this note then. -->
    <PendingNote text="Adding habits arrives in a later update." />
    <span class="tip phone-only">
      Tip: a habit with a “when” works better than one without. “After dinner” beats “sometime”.
    </span>
  </div>
  {#snippet aside()}
    <div class="section-head"><span class="label">How it works</span></div>
    <div class="how">
      <div class="how-step">
        <span class="n">01</span>
        <div>
          <b>Add a habit with a “when”</b><span class="t">“After dinner” beats “sometime”.</span>
        </div>
      </div>
      <div class="how-step">
        <span class="n">02</span>
        <div>
          <b>Link it to a goal</b><span class="t">
            A goal with a finish line: “48 workouts by March”.
          </span>
        </div>
      </div>
      <div class="how-step">
        <span class="n">03</span>
        <div>
          <b>Tick it</b><span class="t">
            Each tick shows the goal move. Missed days never reset anything.
          </span>
        </div>
      </div>
    </div>
  {/snippet}
</AppShell>
