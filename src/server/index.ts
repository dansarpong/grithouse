import { sendPush, type VapidKeys } from '../core/webpush';
import { notificationFor } from './notification';
import { postgrestStore } from './store';
import { sweep } from './sweep';

/** The Worker's bindings: secrets are set with `wrangler secret put`, the rest are `vars` in wrangler.jsonc. */
interface Env {
  SUPABASE_URL: string;
  SUPABASE_SERVICE_ROLE_KEY: string;
  VAPID_PUBLIC_KEY: string;
  VAPID_PRIVATE_KEY: string;
  VAPID_SUBJECT: string;
}

interface ScheduledEvent {
  scheduledTime: number;
}

function need(env: Env, name: keyof Env): string {
  const v = env[name];
  if (!v) throw new Error(`The ${name} binding is not set`);
  return v;
}

export default {
  /** The pages and API are static assets; this Worker only runs the reminder sweep. */
  async fetch(): Promise<Response> {
    return new Response('Not found', { status: 404 });
  },

  async scheduled(event: ScheduledEvent, env: Env): Promise<void> {
    const keys: VapidKeys = {
      publicKey: need(env, 'VAPID_PUBLIC_KEY'),
      privateKey: need(env, 'VAPID_PRIVATE_KEY'),
      subject: need(env, 'VAPID_SUBJECT'),
    };
    const store = postgrestStore(need(env, 'SUPABASE_URL'), need(env, 'SUPABASE_SERVICE_ROLE_KEY'));
    const now = new Date(event.scheduledTime);
    const result = await sweep(now, {
      store,
      notificationFor,
      send: (target, body, ttl) => sendPush(keys, target, body, { ttl, urgency: 'normal' }, now),
      log: (m) => console.warn(m),
    });
    if (result.due > 0 || result.failed > 0) console.log(JSON.stringify(result));
  },
};
