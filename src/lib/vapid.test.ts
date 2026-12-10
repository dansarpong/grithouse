import { describe, expect, it } from 'vitest';
import deploy from '../../.github/workflows/deploy.yml?raw';
import config from '../../wrangler.jsonc?raw';

describe('push key', () => {
  it('is the build environment’s VITE_VAPID_PUBLIC_KEY, empty when unset', () => {
    const key = String(import.meta.env.VITE_VAPID_PUBLIC_KEY);
    if (key) expect(key).toMatch(/^[A-Za-z0-9_-]{87}$/);
  });

  it('comes from one deploy variable for both the build and the Worker', () => {
    expect(deploy).toContain('VITE_VAPID_PUBLIC_KEY: ${{ vars.VAPID_PUBLIC_KEY }}');
    expect(deploy).toContain('--var "VAPID_PUBLIC_KEY:$VAPID_PUBLIC_KEY"');
    expect(deploy).toContain('VAPID_PUBLIC_KEY: ${{ vars.VAPID_PUBLIC_KEY }}');
  });

  it('is not hardcoded in wrangler.jsonc', () => {
    expect(config).not.toMatch(/VAPID_PUBLIC_KEY|"routes"/);
  });
});
