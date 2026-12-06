<script lang="ts">
  import Icon from './Icon.svelte';

  let { text }: { text: string } = $props();
</script>

<div class="pending-note"><Icon name="calendar" /><span>{text}</span></div>
