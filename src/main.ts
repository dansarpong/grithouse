import { mount } from 'svelte';
import { registerSW } from 'virtual:pwa-register';
import App from './App.svelte';
import './styles/tokens.css';
import './styles/app.css';

registerSW({ immediate: true });

mount(App, { target: document.getElementById('app')! });
