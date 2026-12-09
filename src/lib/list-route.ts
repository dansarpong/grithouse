import type { ListKind } from '../core';
import { router } from './router.svelte';

/** The list a Reading or Ideas address is on, and the item open in it (a page on a phone, the panel on a laptop). */
export function listRoute(): { kind: ListKind; itemId: string | null } {
  const m = /^\/lists\/(reading|ideas)(?:\/([^/]+))?$/.exec(router.route);
  return { kind: (m?.[1] as ListKind | undefined) ?? 'reading', itemId: m?.[2] ?? null };
}
