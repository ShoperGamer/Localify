import { Buffer } from 'buffer';
import './app.css';
import App from './App.svelte';
import { mount } from 'svelte';

// Polyfill Buffer for music-metadata inside Browser/WebView
if (typeof window !== 'undefined' && !(window as unknown as { Buffer?: typeof Buffer }).Buffer) {
  (window as unknown as { Buffer: typeof Buffer }).Buffer = Buffer;
}

const app = mount(App, {
  target: document.getElementById('app')!
});

export default app;
