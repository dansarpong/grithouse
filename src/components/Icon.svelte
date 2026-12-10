<script lang="ts">
  export type IconName =
    | 'grip'
    | 'bell'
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
    | 'chevron-right'
    | 'shield'
    | 'calendar'
    | 'alert'
    | 'close'
    | 'tick'
    | 'minus'
    | 'flag'
    | 'book'
    | 'pen'
    | 'target'
    | 'sun'
    | 'palette'
    | 'moon'
    | 'repeat'
    | 'star'
    | 'restore'
    | 'link'
    | 'lock'
    | 'download'
    | 'inbox'
    | 'tasks'
    | 'key'
    | 'trash'
    | 'chevron-down'
    | 'snow'
    | 'bulb'
    | 'trophy'
    | 'coffee'
    | 'message'
    | 'home'
    | 'up'
    | 'down'
    | 'more';

  const PATHS: Record<IconName, string[]> = {
    bell: ['M6 16V11a6 6 0 0 1 12 0v5l2 2H4z', 'M10 21h4'],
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
    'chevron-right': ['M9 6l6 6-6 6'],
    shield: ['M12 3l8 3v6c0 4.5-3.4 8-8 9-4.6-1-8-4.5-8-9V6z'],
    alert: ['M12 7v6M12 16.5v.5'],
    calendar: ['M4 6h16v15H4z', 'M4 10h16M8 3v4M16 3v4'],
    close: ['M6 6l12 12M18 6L6 18'],
    tick: ['M4 12l5 5L20 6'],
    minus: ['M5 12h14'],
    lock: ['M6 11h12v10H6z', 'M8.5 11V8a3.5 3.5 0 0 1 7 0v3'],
    download: ['M12 4v11M7 10l5 5 5-5', 'M5 20h14'],
    tasks: ['M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01'],
    inbox: ['M4 13l3-8h10l3 8v6H4z', 'M4 13h5l1 2h4l1-2h5'],
    flag: ['M5 21V4', 'M5 4h12l-2 4 2 4H5'],
    book: [
      'M4 5h6a2 2 0 0 1 2 2v13a2 2 0 0 0-2-2H4z',
      'M20 5h-6a2 2 0 0 0-2 2v13a2 2 0 0 1 2-2h6z',
    ],
    pen: ['M4 20l4-1 11-11-3-3L5 16z', 'M14 6l3 3'],
    target: ['M12 12h.01'],
    sun: ['M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M5 19l1.5-1.5M17.5 6.5L19 5'],
    palette: [
      'M12 3a9 9 0 0 0 0 18c1.1 0 1.7-.8 1.7-1.7 0-.5-.2-.9-.5-1.2-.3-.3-.5-.7-.5-1.2 0-.9.8-1.7 1.7-1.7H16a5 5 0 0 0 5-5c0-4-4-7.2-9-7.2z',
    ],
    moon: ['M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z'],
    repeat: [
      'M17 2l3 3-3 3',
      'M4 11V9a4 4 0 0 1 4-4h12',
      'M7 22l-3-3 3-3',
      'M20 13v2a4 4 0 0 1-4 4H4',
    ],
    restore: ['M4 12a8 8 0 1 0 2.5-5.8L4 8.5', 'M4 4v4.5h4.5'],
    link: ['M10 14l4-4', 'M8.5 11.5l-2 2a3 3 0 0 0 4 4l2-2', 'M15.5 12.5l2-2a3 3 0 0 0-4-4l-2 2'],
    key: ['M4 15a4 4 0 1 0 8 0 4 4 0 1 0-8 0', 'M11 12l9-9M17 6l3 3'],
    trash: ['M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13'],
    'chevron-down': ['M6 9l6 6 6-6'],
    more: ['M5 12h.01M12 12h.01M19 12h.01'],
    snow: [
      'M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9',
      'M9.5 4.5L12 7l2.5-2.5M9.5 19.5L12 17l2.5 2.5',
    ],
    bulb: [
      'M9 18h6M10 21h4',
      'M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z',
    ],
    trophy: [
      'M8 4h8v5a4 4 0 0 1-8 0z',
      'M8 6H4v1a3 3 0 0 0 4 3M16 6h4v1a3 3 0 0 1-4 3',
      'M12 13v4M8 20h8',
    ],
    coffee: [
      'M4 9h12v6a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z',
      'M16 11h2a2 2 0 0 1 0 4h-2',
      'M8 3v3M12 3v3',
    ],
    message: ['M4 5h16v11H9l-5 4z'],
    home: ['M4 11l8-7 8 7v9H4z'],
    grip: ['M9 6h.01M9 12h.01M9 18h.01M15 6h.01M15 12h.01M15 18h.01'],
    up: ['M12 19V5M6 11l6-6 6 6'],
    down: ['M12 5v14M6 13l6 6 6-6'],
    star: ['M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z'],
  };

  const CIRCLES: Partial<Record<IconName, number[]>> = {
    alert: [9],
    target: [8, 4],
    sun: [4],
  };

  const DOTS: Partial<Record<IconName, [number, number, number][]>> = {
    palette: [
      [7.5, 11, 1.2],
      [10, 7.2, 1.2],
      [14.5, 7.2, 1.2],
    ],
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
  {#each CIRCLES[name] ?? [] as r (r)}<circle cx="12" cy="12" {r}></circle>{/each}
  {#each DOTS[name] ?? [] as [cx, cy, r] (cx)}<circle {cx} {cy} {r}></circle>{/each}
  {#each PATHS[name] as d (d)}
    <path {d}></path>
  {/each}
</svg>
