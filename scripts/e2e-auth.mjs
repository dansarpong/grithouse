// Runs Playwright against the local Supabase stack (`supabase start`) with the magic-link test on.
// Reads the local keys from `supabase status` into the child's environment; nothing is printed.
import { execFileSync, spawnSync } from 'node:child_process';

const status = execFileSync('supabase', ['status', '-o', 'env'], { encoding: 'utf8' });
const values = Object.fromEntries(
  [...status.matchAll(/^([A-Z_]+)="?([^"\n]*)"?$/gm)].map((m) => [m[1], m[2]]),
);
for (const key of ['API_URL', 'ANON_KEY', 'SERVICE_ROLE_KEY']) {
  if (!values[key]) {
    console.error(`supabase status has no ${key}; is the stack running?`);
    process.exit(1);
  }
}

const result = spawnSync('pnpm', ['exec', 'playwright', 'test', ...process.argv.slice(2)], {
  stdio: 'inherit',
  env: {
    ...process.env,
    E2E_AUTH: '1',
    VITE_SUPABASE_URL: values.API_URL,
    VITE_SUPABASE_ANON_KEY: values.ANON_KEY,
    SUPABASE_SERVICE_ROLE_KEY: values.SERVICE_ROLE_KEY,
  },
});
process.exit(result.status ?? 1);
