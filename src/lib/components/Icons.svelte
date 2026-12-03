<script lang="ts">
  interface Props {
    name:
      | 'home'
      | 'search'
      | 'library'
      | 'play'
      | 'pause'
      | 'next'
      | 'prev'
      | 'shuffle'
      | 'repeat'
      | 'heart'
      | 'heart-outline'
      | 'queue'
      | 'chevron-down'
      | 'plus'
      | 'folder'
      | 'music'
      | 'sliders'
      | 'lyrics'
      | 'trash'
      | 'up'
      | 'down'
      | 'clock'
      | 'mic-off'
      | 'edit'
      | 'sparkles'
      | 'wave';
    size?: number;
    className?: string;
  }

  let { name, size = 22, className = '' }: Props = $props();
</script>

{#if name === 'home'}
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" class={className}>
    <path d="M12 3.2 3 10.4V21h6v-6h6v6h6V10.4L12 3.2z" />
  </svg>
{:else if name === 'search'}
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" class={className}>
    <circle cx="11" cy="11" r="7" />
    <line x1="16.5" y1="16.5" x2="21" y2="21" stroke-linecap="round" />
  </svg>
{:else if name === 'library'}
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" class={className}>
    <path d="M4 4v16M9 4v16M14 5l6 15" stroke-linecap="round" />
  </svg>
{:else if name === 'play'}
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" class={className}>
    <path d="M7 4.5v15l12-7.5-12-7.5z" />
  </svg>
{:else if name === 'pause'}
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" class={className}>
    <rect x="6" y="4" width="4.5" height="16" rx="1" />
    <rect x="13.5" y="4" width="4.5" height="16" rx="1" />
  </svg>
{:else if name === 'next'}
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" class={className}>
    <path d="M5 5v14l10-7L5 5zm11 0v14h3V5h-3z" />
  </svg>
{:else if name === 'prev'}
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" class={className}>
    <path d="M19 5v14L9 12l10-7zM6 5h3v14H6V5z" />
  </svg>
{:else if name === 'shuffle'}
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class={className}>
    <path d="M16 3h5v5M4 20L21 3M21 16v5h-5M15 15l6 6M4 4l5 5" stroke-linecap="round" stroke-linejoin="round" />
  </svg>
{:else if name === 'repeat'}
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class={className}>
    <path d="M17 1l4 4-4 4" stroke-linecap="round" stroke-linejoin="round" />
    <path d="M3 11V9a4 4 0 0 1 4-4h14M7 23l-4-4 4-4" stroke-linecap="round" stroke-linejoin="round" />
    <path d="M21 13v2a4 4 0 0 1-4 4H3" stroke-linecap="round" stroke-linejoin="round" />
  </svg>
{:else if name === 'heart'}
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" class={className}>
    <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
  </svg>
{:else if name === 'heart-outline'}
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class={className}>
    <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
  </svg>
{:else if name === 'queue'}
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class={className}>
    <line x1="4" y1="6" x2="20" y2="6" stroke-linecap="round" />
    <line x1="4" y1="12" x2="20" y2="12" stroke-linecap="round" />
    <line x1="4" y1="18" x2="14" y2="18" stroke-linecap="round" />
  </svg>
{:else if name === 'chevron-down'}
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" class={className}>
    <polyline points="6 9 12 15 18 9" stroke-linecap="round" stroke-linejoin="round" />
  </svg>
{:else if name === 'plus'}
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" class={className}>
    <line x1="12" y1="5" x2="12" y2="19" stroke-linecap="round" />
    <line x1="5" y1="12" x2="19" y2="12" stroke-linecap="round" />
  </svg>
{:else if name === 'folder'}
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class={className}>
    <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" />
  </svg>
{:else if name === 'music'}
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class={className}>
    <path d="M9 18V5l12-2v13" stroke-linecap="round" stroke-linejoin="round" />
    <circle cx="6" cy="18" r="3" />
    <circle cx="18" cy="16" r="3" />
  </svg>
{:else if name === 'sliders'}
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class={className}>
    <line x1="4" y1="21" x2="4" y2="14" /><line x1="4" y1="10" x2="4" y2="3" />
    <line x1="12" y1="21" x2="12" y2="12" /><line x1="12" y1="8" x2="12" y2="3" />
    <line x1="20" y1="21" x2="20" y2="16" /><line x1="20" y1="12" x2="20" y2="3" />
    <line x1="1" y1="14" x2="7" y2="14" /><line x1="9" y1="8" x2="15" y2="8" /><line x1="17" y1="16" x2="23" y2="16" />
  </svg>
{:else if name === 'lyrics'}
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class={className}>
    <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
  </svg>
{:else if name === 'trash'}
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class={className}>
    <polyline points="3 6 5 6 21 6" /><path d="M19 6l-1 14H6L5 6m5 0V4h4v2" />
  </svg>
{:else if name === 'up'}
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" class={className}>
    <polyline points="18 15 12 9 6 15" stroke-linecap="round" stroke-linejoin="round" />
  </svg>
{:else if name === 'down'}
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" class={className}>
    <polyline points="6 9 12 15 18 9" stroke-linecap="round" stroke-linejoin="round" />
  </svg>
{:else if name === 'clock'}
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class={className}>
    <circle cx="12" cy="12" r="9" /><polyline points="12 7 12 12 15 15" stroke-linecap="round" />
  </svg>
{:else if name === 'mic-off'}
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class={className}>
    <line x1="2" y1="2" x2="22" y2="22" stroke-linecap="round" />
    <path d="M18.89 13.23A7.12 7.12 0 0 0 19 12v-2M5 10v2a7 7 0 0 0 12 5M15 9.34V5a3 3 0 0 0-5.68-1.33M9 9v3a3 3 0 0 0 5.12 2.12" stroke-linecap="round" />
    <line x1="12" y1="19" x2="12" y2="22" stroke-linecap="round" />
  </svg>
{:else if name === 'edit'}
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class={className}>
    <path d="M12 20h9" stroke-linecap="round" />
    <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" stroke-linejoin="round" />
  </svg>
{:else if name === 'sparkles'}
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class={className}>
    <path d="M12 3l1.9 5.8L20 10.8l-6.1 1.9L12 18.5l-1.9-5.8L4 10.8l6.1-2z" stroke-linejoin="round" />
    <path d="M19 3v4M17 5h4M5 17v4M3 19h4" stroke-linecap="round" />
  </svg>
{:else if name === 'wave'}
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" class={className}>
    <line x1="4" y1="10" x2="4" y2="14" stroke-linecap="round" />
    <line x1="8" y1="6" x2="8" y2="18" stroke-linecap="round" />
    <line x1="12" y1="3" x2="12" y2="21" stroke-linecap="round" />
    <line x1="16" y1="7" x2="16" y2="17" stroke-linecap="round" />
    <line x1="20" y1="10" x2="20" y2="14" stroke-linecap="round" />
  </svg>
{/if}
