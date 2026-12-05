// src/lib/actions/longpress.ts
export interface LongPressOptions {
  duration?: number;
  moveThreshold?: number;
  onLongPress: () => void;
}

export function longpress(node: HTMLElement, options: LongPressOptions | (() => void)) {
  let opts: LongPressOptions =
    typeof options === 'function' ? { onLongPress: options } : options;

  let timer: ReturnType<typeof setTimeout> | null = null;
  let startX = 0;
  let startY = 0;
  let triggered = false;

  const clearTimer = () => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  };

  const handlePointerDown = (e: PointerEvent) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    triggered = false;
    startX = e.clientX;
    startY = e.clientY;
    clearTimer();

    timer = setTimeout(() => {
      triggered = true;
      timer = null;
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(35);
      }
      opts.onLongPress();
    }, opts.duration ?? 450);
  };

  const handlePointerMove = (e: PointerEvent) => {
    if (timer === null) return;
    const threshold = opts.moveThreshold ?? 10;
    if (Math.abs(e.clientX - startX) > threshold || Math.abs(e.clientY - startY) > threshold) {
      clearTimer();
    }
  };

  const handlePointerEnd = () => {
    clearTimer();
    if (triggered) {
      setTimeout(() => {
        triggered = false;
      }, 120);
    }
  };

  const handleClickCapture = (e: MouseEvent) => {
    if (triggered) {
      e.preventDefault();
      e.stopImmediatePropagation();
      triggered = false;
    }
  };

  const handleContextMenu = (e: MouseEvent) => {
    e.preventDefault();
    clearTimer();
    opts.onLongPress();
  };

  node.addEventListener('pointerdown', handlePointerDown);
  node.addEventListener('pointermove', handlePointerMove);
  node.addEventListener('pointerup', handlePointerEnd);
  node.addEventListener('pointercancel', handlePointerEnd);
  node.addEventListener('click', handleClickCapture, true);
  node.addEventListener('contextmenu', handleContextMenu);

  return {
    update(newOptions: LongPressOptions | (() => void)) {
      opts = typeof newOptions === 'function' ? { onLongPress: newOptions } : newOptions;
    },
    destroy() {
      clearTimer();
      node.removeEventListener('pointerdown', handlePointerDown);
      node.removeEventListener('pointermove', handlePointerMove);
      node.removeEventListener('pointerup', handlePointerEnd);
      node.removeEventListener('pointercancel', handlePointerEnd);
      node.removeEventListener('click', handleClickCapture, true);
      node.removeEventListener('contextmenu', handleContextMenu);
    }
  };
}