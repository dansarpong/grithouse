import { mount } from 'svelte';
import { registerSW } from 'virtual:pwa-register';
import App from './App.svelte';
import './styles/tokens.css';
import './styles/app.css';
import { reloadOnce } from './lib/reload';

// A new deploy installs, takes over (skipWaiting, clientsClaim) and reloads the page; the
// hourly check lets tabs left open for days find it.
registerSW({
  immediate: true,
  onRegisteredSW(_url, registration) {
    if (registration) setInterval(() => void registration.update(), 60 * 60 * 1000);
  },
});

window.addEventListener('vite:preloadError', (e) => {
  e.preventDefault();
  reloadOnce();
});

mount(App, { target: document.getElementById('app')! });
