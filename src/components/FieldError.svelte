<script lang="ts">
  import Icon from './Icon.svelte';

  let { id, text }: { id: string; text: string } = $props();
</script>

<span {id} class="field-error"><Icon name="alert" size={16} />{text}</span>
