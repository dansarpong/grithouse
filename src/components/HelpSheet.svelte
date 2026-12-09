<script lang="ts">
  import { helpEntries, HELP_NOTE, type HelpScreen } from '../lib/help';
  import { habits } from '../lib/habits.svelte';
  import { ui } from '../lib/ui.svelte';
  import Sheet from './Sheet.svelte';

  let { screen, title }: { screen: HelpScreen; title: string } = $props();
  const entries = $derived(helpEntries(screen, habits.settings.game));
</script>

<Sheet title={`Help · ${title}`} closeLabel={ui.laptop ? 'Close help' : 'Close'}>
  <dl class="faq">
    {#each entries as e (e.q)}
      <div>
        <dt>{e.q}</dt>
        <dd>{e.a}</dd>
      </div>
    {/each}
  </dl>
  <span class="tip" style="margin: 0;">{HELP_NOTE}</span>
</Sheet>
