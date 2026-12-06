<script lang="ts">
  export type IconName =
    | 'phone'
    | 'laptop'
    | 'sync'
    | 'cloud'
    | 'cloud-off'
    | 'today'
    | 'goals'
    | 'results'
    | 'settings'
    | 'arrow-right'
    | 'plus'
    | 'mail'
    | 'back'
    | 'shield'
    | 'calendar'
    | 'alert'
    | 'close';

  const PATHS: Record<IconName, string[]> = {
    phone: ['M7 3h10v18H7z', 'M11 18h2'],
    laptop: ['M5 5h14v10H5z', 'M2 19h20'],
    sync: ['M20 11a8 8 0 0 0-14-4L4 9', 'M4 4v5h5', 'M4 13a8 8 0 0 0 14 4l2-2', 'M20 20v-5h-5'],
    cloud: ['M7 18h10a4 4 0 0 0 .5-8A6 6 0 0 0 6 11a3.5 3.5 0 0 0 1 7z'],
    'cloud-off': ['M7 18h10a4 4 0 0 0 .5-8A6 6 0 0 0 6 11a3.5 3.5 0 0 0 1 7z', 'M4 4l16 16'],
    today: ['M4 11l8-7 8 7v9H4z'],
    goals: ['M5 21V4', 'M5 4h12l-2 4 2 4H5'],
    results: ['M4 20V4M4 20h16', 'M8 16v-4M12 16V8M16 16v-6'],
    settings: [
      'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
      'M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1',
    ],
    'arrow-right': ['M5 12h14M13 6l6 6-6 6'],
    plus: ['M12 5v14M5 12h14'],
    mail: ['M3 5h18v14H3z', 'M3 6l9 7 9-7'],
    back: ['M15 6l-6 6 6 6'],
    shield: ['M12 3l8 3v6c0 4.5-3.4 8-8 9-4.6-1-8-4.5-8-9V6z'],
    alert: ['M12 7v6M12 16.5v.5'],
    calendar: ['M4 6h16v15H4z', 'M4 10h16M8 3v4M16 3v4'],
    close: ['M6 6l12 12M18 6L6 18'],
  };

  let {
    name,
    size = 18,
    stroke = 2,
    class: className = '',
  }: { name: IconName; size?: number; stroke?: number; class?: string } = $props();
</script>

<svg
  aria-hidden="true"
  width={size}
  height={size}
  viewBox="0 0 24 24"
  fill="none"
  stroke="currentColor"
  stroke-width={stroke}
  stroke-linecap="square"
  stroke-linejoin="miter"
  style="flex-shrink: 0;"
  class={className}
>
  {#if name === 'alert'}<circle cx="12" cy="12" r="9"></circle>{/if}
  {#each PATHS[name] as d (d)}
    <path {d}></path>
  {/each}
</svg>
