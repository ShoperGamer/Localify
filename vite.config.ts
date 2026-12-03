import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import tailwindcss from '@tailwindcss/vite';
import { nodePolyfills } from 'vite-plugin-node-polyfills';

export default defineConfig({
  plugins: [
    svelte(),
    tailwindcss(),
    nodePolyfills({
      include: ['buffer', 'process', 'stream', 'util'],
      globals: {
        Buffer: true,
        global: true,
        process: true
      }
    })
  ],
  server: {
    watch: {
      ignored: [
        '**/.venv/**',
        '**/whisper-th-small/**',
        '**/whisper-th-small-onnx/**',
        '**/whisper-th-tiny/**',
        '**/whisper-th-tiny-onnx/**',
        '**/public/models/**'
      ]
    }
  },
  build: {
    target: 'esnext'
  }
});