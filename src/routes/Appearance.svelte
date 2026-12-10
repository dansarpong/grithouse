<script lang="ts">
  import AppShell from '../components/AppShell.svelte';
  import { failureKind, habits } from '../lib/habits.svelte';
  import { lists } from '../lib/lists.svelte';
  import { ui } from '../lib/ui.svelte';

  $effect(() => {
    if (habits.ready) lists.use();
  });

  function failed(e: unknown) {
    ui.showError(
      'Couldn’t save.',
      failureKind(e) === 'full'
        ? 'This device is out of storage. Free up some space, then try again.'
        : 'Try again.',
    );
  }

  async function flip() {
    const on = !lists.on;
    try {
      await lists.setOn(on);
    } catch (e) {
      failed(e);
      return;
    }
    // Turning it off is the only change with a way back: nothing is deleted, and Undo turns it on again.
    if (!on)
      ui.showToast(
        'Reading and Ideas turned off',
        'Your lists are kept.',
        () => void lists.setOn(true).catch(failed),
      );
  }
</script>

<AppShell title="Appearance and names" back={{ label: 'More', to: '/more' }} sub wide>
  <div class="page-body list-column" style="display: flex; flex-direction: column; gap: 16px;">
    <div>
      <div class="section-head"><h2 class="label">Modules</h2></div>
      <div class="switch-row">
        <div class="switch-text">
          <label for="sw-lists" id="sw-lists-l" class="row-title">Reading and Ideas</label>
          <span class="row-sub">Two simple lists in More: books to read and ideas to keep.</span>
        </div>
        <button
          id="sw-lists"
          type="button"
          class="switch"
          role="switch"
          aria-labelledby="sw-lists-l"
          aria-checked={lists.on}
          disabled={!lists.settled}
          onclick={flip}
        >
          <span></span>
        </button>
      </div>
    </div>
  </div>
</AppShell>
