<script lang="ts">
  import type { GoalStatus } from '../core';

  let { status }: { status: GoalStatus } = $props();
  const LABEL: Record<GoalStatus, string> = {
    not_started: 'Not started',
    in_progress: 'In progress',
    achieved: 'Achieved',
    dropped: 'Dropped',
  };
</script>

<span class="status-tag {status}">{LABEL[status]}</span>
