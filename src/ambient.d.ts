// src/ambient.d.ts
/// <reference types="svelte" />
/// <reference types="vite/client" />

declare module '*.css' {
  const content: string;
  export default content;
}
