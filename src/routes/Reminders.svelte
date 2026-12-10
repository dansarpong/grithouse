<script lang="ts">
  import AppShell from '../components/AppShell.svelte';
  import Icon from '../components/Icon.svelte';
  import ReminderNotes from '../components/ReminderNotes.svelte';
  import ReminderRow from '../components/ReminderRow.svelte';
  import { weekdayOf, weekStartOf } from '../core/habits';
  import { habits } from '../lib/habits.svelte';
  import { DAY_NAMES } from '../lib/week-text';
  import { habitSub } from '../lib/habit-text';
  import { lastSeenText } from '../lib/reminder-text';
  import { reminders } from '../lib/reminders.svelte';
  import { router } from '../lib/router.svelte';

  $effect(() => {
    if (habits.ready) void reminders.use();
  });

  const rows = $derived(habits.habits.filter((h) => !h.archived));
  const devices = $derived(
    [...reminders.subs].sort(
      (a, b) =>
        Number(b.id === reminders.mine?.id) - Number(a.id === reminders.mine?.id) ||
        (b.last_seen_on ?? '').localeCompare(a.last_seen_on ?? ''),
    ),
  );
  const deviceOn = $derived(reminders.flag === 'on');
  /** The last day of the week as the start in force today sets it. */
  const lastDay = $derived(
    DAY_NAMES[(weekdayOf(weekStartOf(habits.today, habits.weekStart)) + 5) % 7]!,
  );
</script>

<AppShell title="Reminders" back={{ label: 'More', to: '/more' }} phoneBack sub wide>
  <div class="page-body rem-column" style="display: flex; flex-direction: column; gap: 16px;">
    {#if habits.ready}
      <ReminderNotes />
      {#if reminders.canHere}
        <div class="switch-row">
          <div class="switch-text">
            <label for="sw-device" id="sw-device-l" class="row-title">
              Reminders on this device
            </label>
            <span class="row-sub">
              {deviceOn
                ? 'Reminders for every switch below come here too.'
                : 'Your switches still work on your other devices.'}
            </span>
          </div>
          <button
            id="sw-device"
            type="button"
            class="switch"
            role="switch"
            aria-labelledby="sw-device-l"
            aria-checked={deviceOn}
            onclick={() => void (deviceOn ? reminders.turnOff() : reminders.enable())}
          >
            <span></span>
          </button>
        </div>
      {/if}
      <div>
        <div class="section-head">
          <span class="label">Habits</span>
          <span class="label muted">on their due days</span>
        </div>
        {#if rows.length === 0}
          <div class="rem-empty">
            <p class="body" style="margin: 0;">
              No habits yet. Each habit you add can remind you on its due days.
            </p>
            <button type="button" class="btn-text" onclick={() => router.go('/habits/new')}>
              + Add a habit
            </button>
          </div>
        {:else}
          {#each rows as h, i (h.id)}
            <ReminderRow
              name={h.name}
              line={habitSub(h, habits.schedulesOf(h.id), habits.today)}
              time={h.reminder_time}
              on={h.reminder_enabled}
              last={i === rows.length - 1}
              onswitch={(on) => void reminders.setHabit(h.id, on, h.name)}
              ontime={(t) => void reminders.setTime(h.id, t, h.name)}
            />
          {/each}
        {/if}
      </div>
      <div>
        <div class="section-head"><span class="label">Weekly</span></div>
        <ReminderRow
          name="Sunday review"
          line={`${lastDay}s · “Your week is ready to review.”`}
          time={reminders.sunday.time}
          on={reminders.sunday.on}
          last
          onswitch={(on) => void reminders.setSunday({ on })}
          ontime={(t) => void reminders.setSunday({ time: t })}
        />
      </div>
      <p class="tip">
        Reminders never say you missed something. Each habit gets one a day, only when it’s due and
        not yet done.
      </p>
      {#if reminders.others.length > 0}
        <div>
          <div class="section-head"><span class="label">Devices that get reminders</span></div>
          {#each devices as d, i (d.id)}
            {@const me = d.id === reminders.mine?.id}
            <div class="dev-box">
              <div class="dev-row" class:last={i === devices.length - 1}>
                <Icon name={d.label?.startsWith('Phone') ? 'phone' : 'laptop'} size={20} />
                <div class="dev-text">
                  <span class="dev-name">{d.label ?? 'A device'}</span>
                  <span class="dev-sub">
                    {me ? 'This device' : lastSeenText(d.last_seen_on, habits.today)}
                  </span>
                </div>
                {#if !me}
                  <button
                    type="button"
                    class="btn-text"
                    aria-label={`Remove ${d.label ?? 'device'}`}
                    onclick={() => void reminders.removeDevice(d)}
                  >
                    Remove
                  </button>
                {/if}
              </div>
            </div>
          {/each}
        </div>
      {/if}
    {/if}
  </div>
</AppShell>
