<script lang="ts">
  import { habits } from '../lib/habits.svelte';
  import { ui } from '../lib/ui.svelte';
  import Sheet from './Sheet.svelte';

  const cfg = ui.projects;
  let picked = $state<string[]>([...(cfg?.selected ?? [])]);
  const added = $derived(picked.filter((id) => !cfg?.selected.includes(id)).length);

  const rows = $derived(
    [...habits.projects]
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((p) => {
        const tasks = habits.allTasks.filter((t) => !t.deleted_at && t.project_id === p.id);
        const done = tasks.filter((t) => t.status === 'done').length;
        const other = p.goal_id && p.goal_id !== cfg?.goalId ? habits.goal(p.goal_id) : undefined;
        const count = `${tasks.length} ${tasks.length === 1 ? 'task' : 'tasks'}`;
        const sub = other
          ? `${count} · counts towards ${other.name}`
          : p.status === 'archived'
            ? `${count} · archived`
            : p.status === 'done' || (tasks.length > 0 && done === tasks.length)
              ? `${count} · all done`
              : `${count} · ${done} done`;
        return { p, sub, other };
      }),
  );
  const moving = $derived(rows.filter((r) => r.other && picked.includes(r.p.id)));
  const label = $derived(
    added === 0 ? 'Done' : added === 1 ? 'Add 1 project' : `Add ${added} projects`,
  );

  function save() {
    const run = cfg?.onsave;
    ui.projects = null;
    ui.close();
    run?.(picked);
  }
  function make() {
    const run = cfg?.onnew;
    ui.projects = null;
    ui.close();
    run?.();
  }
</script>

<Sheet title="Add projects" modal>
  {#if rows.length === 0}
    <p class="body" style="margin: 0;">No projects yet.</p>
    <button type="button" class="btn btn-secondary" onclick={make}>New project</button>
  {:else}
    <div class="project-rows">
      {#each rows as r (r.p.id)}
        <label class="check-row tall">
          <input type="checkbox" bind:group={picked} value={r.p.id} />
          <span class="check-text">
            <span class="check-name">{r.p.name}</span>
            <span class="check-sub num">{r.sub}</span>
          </span>
        </label>
      {/each}
    </div>
    {#each moving as r (r.p.id)}
      <span class="tip">
        {r.p.name} will move from {r.other?.name} to this goal when you save.
      </span>
    {/each}
    <button type="button" class="btn btn-primary" style="justify-content: center;" onclick={save}>
      <span>{label}</span>
    </button>
  {/if}
</Sheet>
