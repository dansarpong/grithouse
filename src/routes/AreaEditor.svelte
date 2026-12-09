<script lang="ts">
  import { tick, untrack } from 'svelte';
  import AppShell from '../components/AppShell.svelte';
  import FieldError from '../components/FieldError.svelte';
  import Icon, { type IconName } from '../components/Icon.svelte';
  import NotFound from '../components/NotFound.svelte';
  import { AREA_ICONS, MAX_AREA_NAME, areaNameError } from '../core/areas';
  import { areaDeleteText } from '../lib/freeze-text';
  import { failureKind, habits } from '../lib/habits.svelte';
  import { router } from '../lib/router.svelte';
  import { deleteFailed, undoDelete } from '../lib/task-nav';
  import { ui } from '../lib/ui.svelte';

  const editingId = $derived(router.areaEditing ? router.areaId : null);
  const existing = untrack(() => (editingId ? habits.area(editingId) : undefined));
  // Opened from a habit or goal editor's picker: Back and Create return to that editor.
  const from = untrack(() => (editingId ? null : ui.areaDraft));

  let name = $state(existing?.name ?? '');
  let icon = $state<string>(existing?.icon ?? AREA_ICONS[0]);
  let nameError = $state<'empty' | 'taken' | null>(null);
  let nameInput: HTMLInputElement | undefined = $state();
  let saving = false;
  let saveError = $state<'full' | 'other' | null>(null);
  const missing = $derived(!!editingId && habits.ready && !habits.area(editingId));

  function pickIcon(i: string) {
    icon = i;
  }

  function arrow(e: KeyboardEvent) {
    const keys: Record<string, number> = {
      ArrowRight: 1,
      ArrowDown: 1,
      ArrowLeft: -1,
      ArrowUp: -1,
    };
    const by = keys[e.key];
    if (by === undefined) return;
    e.preventDefault();
    const at = AREA_ICONS.indexOf(icon as (typeof AREA_ICONS)[number]);
    const next = AREA_ICONS[(at + by + AREA_ICONS.length) % AREA_ICONS.length]!;
    icon = next;
    void tick().then(() =>
      document.querySelector<HTMLButtonElement>(`[data-icon="${next}"]`)?.focus(),
    );
  }

  async function save(e: Event) {
    e.preventDefault();
    if (saving) return;
    const err = areaNameError(habits.areas, name, editingId);
    if (err) {
      nameError = err;
      await tick();
      nameInput?.focus();
      return;
    }
    saving = true;
    saveError = null;
    try {
      const m = await import('../lib/area-write');
      if (editingId) {
        const done = await m.saveArea(editingId, { name, icon });
        if (!done) throw new Error('The area is gone');
        ui.showToast(`${done.name} saved`, '');
        router.go('/areas');
      } else {
        const made = await m.addArea({ name, icon });
        ui.showToast(`${made.name} added`, '');
        if (from) {
          ui.areaMade = made.id;
          router.go(from.to);
        } else router.go('/areas');
      }
    } catch (err) {
      saveError = failureKind(err);
    } finally {
      saving = false;
    }
  }

  function askDelete(opener: HTMLElement) {
    if (!existing) return;
    const id = existing.id;
    const label = existing.name;
    const habitsIn = habits.habits.filter((h) => !h.archived && h.area_id === id).length;
    const goalsIn = habits.goals.filter((g) => g.area_id === id).length;
    ui.confirm = {
      title: `Delete ${label}?`,
      text: areaDeleteText(habitsIn, goalsIn),
      primary: {
        label: 'Delete area',
        run: async () => {
          try {
            const m = await import('../lib/area-write');
            const gone = await m.removeArea(id);
            if (!gone) return;
            router.go('/areas');
            ui.showToast(
              `${gone.name} deleted`,
              'Find it in Recently deleted',
              undoDelete(gone.name, () => m.bringBackArea(gone.id)),
            );
          } catch (err) {
            deleteFailed(label, err);
          }
        },
      },
      secondary: { label: 'Cancel' },
    };
    ui.toggle('confirm', opener);
  }
</script>

{#if missing && editingId}
  <NotFound kind="area" id={editingId} />
{:else if !editingId || existing}
  <AppShell
    editor
    title={editingId ? 'Edit area' : 'New area'}
    back={from ? { label: from.label, to: from.to } : { label: 'Areas', to: '/areas' }}
  >
    <form class="editor-form page-body" novalidate onsubmit={save}>
      <div class="field">
        <label for="ae-name">Name</label>
        <input
          id="ae-name"
          type="text"
          autocomplete="off"
          maxlength={MAX_AREA_NAME}
          aria-invalid={nameError ? 'true' : undefined}
          aria-describedby={nameError ? 'ae-name-err' : undefined}
          bind:value={name}
          bind:this={nameInput}
          oninput={() => (nameError = null)}
        />
        {#if nameError === 'empty'}
          <FieldError id="ae-name-err" text="Give the area a name, like “Health”." />
        {:else if nameError === 'taken'}
          <FieldError
            id="ae-name-err"
            text="You already have an area called {habits.areas.find(
              (a) =>
                a.id !== editingId && a.name.trim().toLowerCase() === name.trim().toLowerCase(),
            )?.name ?? name.trim()}."
          />
        {/if}
      </div>
      <div class="field">
        <span class="field-label" id="ae-icon-l">Icon</span>
        <div role="radiogroup" aria-labelledby="ae-icon-l" class="area-icons">
          {#each AREA_ICONS as i (i)}
            <button
              type="button"
              role="radio"
              aria-checked={icon === i}
              aria-label={i}
              data-icon={i}
              tabindex={icon === i ? 0 : -1}
              onclick={() => pickIcon(i)}
              onkeydown={arrow}
            >
              <Icon name={i as IconName} size={20} stroke={2} />
            </button>
          {/each}
        </div>
      </div>
      <div class="editor-actions">
        {#if saveError}
          <div class="banner plain fail-banner" role="alert">
            <Icon name="alert" />
            <span>
              {#if saveError === 'full'}
                This area wasn’t saved: this device is out of storage. Free up some space, then tap
                {editingId ? 'Save changes' : 'Create area'} again.
              {:else}
                This area couldn’t be saved on this device. Tap {editingId
                  ? 'Save changes'
                  : 'Create area'} to try again.
              {/if}
            </span>
          </div>
        {/if}
        <button class="btn btn-primary" type="submit" style="justify-content: center;">
          <span>{editingId ? 'Save changes' : 'Create area'}</span>
        </button>
        {#if editingId}
          <button type="button" class="btn-text" onclick={(e) => askDelete(e.currentTarget)}>
            Delete area
          </button>
        {/if}
      </div>
    </form>
  </AppShell>
{/if}
