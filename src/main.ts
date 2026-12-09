import { mount } from 'svelte';
import { registerSW } from 'virtual:pwa-register';
import App from './App.svelte';
import { update } from './lib/update.svelte';
import './styles/tokens.css';
import './styles/app.css';

// A new deploy installs and takes over (skipWaiting, clientsClaim); the page reloads for it at a
// quiet moment (lib/update.svelte.ts). The hourly check lets tabs left open for days find it.
registerSW({
  immediate: true,
  onNeedReload: () => update.ready(),
  onRegisteredSW(_url, registration) {
    if (registration) setInterval(() => void registration.update(), 60 * 60 * 1000);
  },
});

mount(App, { target: document.getElementById('app')! });
