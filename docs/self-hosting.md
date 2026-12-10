# Self-hosting GritHouse

GritHouse is a static app plus one Cloudflare Worker (the cron that sends reminders), backed by a Supabase project. This guide sets up your own copy. It is one account per deployment: sign-ups are off and you create the account yourself.

You need: a Supabase project, a Cloudflare account with a domain on it, a GitHub repository (your fork or a copy), Node 22+, pnpm and the Supabase CLI.

> The repository uses the SHA-256 git object format. If forking is unavailable, clone it and push to a new repository.

## 1. Supabase project

1. Create a project at https://supabase.com. Note the project ref (the `xxxx` in `https://xxxx.supabase.co`), the database password you set, the API URL and the `anon` key (Project Settings > API).
2. Link it and push the schema:

   ```sh
   supabase login
   supabase link --project-ref <your-project-ref>
   supabase db push
   ```

   The migrations create every table, the row-level security policies, the sync functions and the daily `pg_cron` job that purges old tombstones.

3. Set these in the dashboard. Migrations don't carry Auth settings; they should match `supabase/config.jsonc`:
   - Authentication > Sign In / Providers: "Allow new users to sign up" **off**, "Confirm email" **on**.
   - Authentication > URL Configuration: Site URL is `https://<your-domain>`; the redirect allow-list is `https://<your-domain>` only, with no localhost.
   - Magic-link and code lifetime 15 minutes (900 seconds); the email rate limit stays at the 60 second default.
   - Secure password change on.
4. Create your account once: Authentication > Users > Add user, with your email, auto-confirmed. No one else can sign in.

### The 6-digit code and custom SMTP

Sign-in sends a magic link (PKCE: it works only in the browser that asked). The 6-digit code UI is built but off. On Supabase's built-in sender the email template can't be edited, so the email carries the link only, and the hosted code is 8 digits while the UI expects 6.

To turn the code on: set up custom SMTP, then in Authentication > Emails > Magic link paste the subject `GritHouse sign-in code: {{ .Token }}` and the body of `supabase/templates/magic_link.html` (it must contain both `{{ .ConfirmationURL }}` and `{{ .Token }}`; the CLI applies it only to the local stack). Set the code length (`mailer_otp_length`) to 6, then build with `VITE_EMAIL_CODE=1`.

## 2. VAPID keys (reminders)

Reminders use Web Push, which needs one ECDSA P-256 key pair. Generate it once:

```sh
node -e "(async()=>{const c=require('node:crypto').webcrypto;const p=await c.subtle.generateKey({name:'ECDH',namedCurve:'P-256'},true,['deriveBits']);const j=await c.subtle.exportKey('jwk',p.privateKey);console.log('public: ',Buffer.from(await c.subtle.exportKey('raw',p.publicKey)).toString('base64url'));console.log('private:',j.d)})()"
```

(`npx web-push generate-vapid-keys` gives the same format.) The public key is 87 characters, the private key 43. The public key goes in a repository variable (below); keep the private key out of the repo and set it as a Worker secret.

## 3. Cloudflare

1. Add your domain to Cloudflare (DNS must be on Cloudflare for a Worker custom domain).
2. Create an API token and note your account ID. Start from the "Edit Cloudflare Workers" template and restrict it: set Account Resources to the one account and Zone Resources to the one zone (your domain), not All accounts or All zones. Check that a deploy with `--domain` works with it before you rely on it.
3. Set the Worker's secrets once. The first deploy creates the Worker; if `wrangler secret put` complains it doesn't exist, run the deploy first and set them after:

   ```sh
   pnpm exec wrangler secret put VAPID_PRIVATE_KEY          # the private key from step 2
   pnpm exec wrangler secret put SUPABASE_SERVICE_ROLE_KEY  # Project Settings > API > service_role
   ```

   The service-role key bypasses row-level security: only the Worker holds it, never the repo or the app.

The deploy workflow serves the app on your domain as a Worker custom domain (the domain is created for you; workers.dev and preview URLs are off) and runs the reminder sweep every minute (`wrangler.jsonc` `triggers`).

## 4. GitHub repository settings

Create an environment named `production` (Settings > Environments), limited to the `main` branch (Deployment branches: Selected branches, `main`). The `database` and `deploy` jobs run in it, so its secrets reach no other workflow or branch.

Environment secrets (`production`):

| Name                    | Value                                                            |
| ----------------------- | ---------------------------------------------------------------- |
| `CLOUDFLARE_API_TOKEN`  | the Workers token from step 3                                    |
| `CLOUDFLARE_ACCOUNT_ID` | your Cloudflare account ID                                       |
| `SUPABASE_ACCESS_TOKEN` | a Supabase access token (Account > Access Tokens), for `db push` |
| `SUPABASE_DB_PASSWORD`  | the database password from step 1                                |
| `SUPABASE_PROJECT_REF`  | the project ref                                                  |

Repository secrets (Settings > Secrets and variables > Actions; the build job reads them, and both end up in the public app):

| Name                     | Value                                                                   |
| ------------------------ | ----------------------------------------------------------------------- |
| `VITE_SUPABASE_URL`      | the project's API URL                                                   |
| `VITE_SUPABASE_ANON_KEY` | the `anon` key (public by design; row-level security protects the data) |

Repository variables:

| Name               | Value                                                               |
| ------------------ | ------------------------------------------------------------------- |
| `APP_DOMAIN`       | your hostname, no scheme or path (for example `habits.example.com`) |
| `SUPABASE_URL`     | the same API URL as the secret (the Worker's `SUPABASE_URL`)        |
| `VAPID_PUBLIC_KEY` | the public key from step 2                                          |

`VAPID_SUBJECT` is `https://<APP_DOMAIN>`, set by the workflow. The workflow passes these as `--var` values, so the Cloudflare dashboard shows them as hidden; the repository variables are the source of truth. The deploy step stops with an error naming any variable that is missing.

Then push to `main`. The workflow lints and tests, builds with your values (the CSP's API origin comes from `VITE_SUPABASE_URL`), pushes migrations, deploys the Worker and checks the site is live.

## 5. Check it

Open `https://<APP_DOMAIN>`, sign in with the account from step 1 (the link opens in the same browser), add a habit, and tick it. In More > Settings > Reminders, turn reminders on for this device.

## Running locally against your own project

`pnpm dev` with `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` and `VITE_VAPID_PUBLIC_KEY` in `.env.local` (see `.env.example`). For the Worker, `pnpm exec wrangler dev --var SUPABASE_URL:<url> --var VAPID_PUBLIC_KEY:<key> --var VAPID_SUBJECT:https://<domain>` with the two secrets in a `.dev.vars` file (git-ignored; never commit it).

## License

GritHouse is AGPL-3.0-or-later. If you modify it and let others use it over a network, you must offer them the source of your version.
