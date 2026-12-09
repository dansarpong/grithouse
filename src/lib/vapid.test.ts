import { describe, expect, it } from 'vitest';
import config from '../../wrangler.jsonc?raw';

describe('push key', () => {
  it('is the Worker’s public key, which the build reads from wrangler.jsonc', () => {
    const key = /"VAPID_PUBLIC_KEY"\s*:\s*"([^"]+)"/.exec(config)?.[1];
    expect(key).toMatch(/^[A-Za-z0-9_-]{87}$/);
    expect(String(import.meta.env.VITE_VAPID_PUBLIC_KEY)).toBe(key);
  });
});
