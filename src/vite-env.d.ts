/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL: string;
  readonly VITE_SUPABASE_ANON_KEY: string;
  readonly VITE_EMAIL_CODE?: string;
  /** The Worker's VAPID public key (the `VAPID_PUBLIC_KEY` repo variable at deploy); without it reminders can't subscribe. */
  readonly VITE_VAPID_PUBLIC_KEY?: string;
}

declare const __APP_VERSION__: string;
declare const __BUILD_ID__: string;
