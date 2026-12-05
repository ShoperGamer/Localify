// src/lib/actions/horizontalSwipe.ts
export interface HorizontalSwipeOptions {
  onSwipeLeft?: () => void;
  onSwipeRight?: () => void;
  onDrag?: (offsetX: number) => void;
  threshold?: number;
}

export function horizontalSwipe(node: HTMLElement, options: HorizontalSwipeOptions) {
  let opts = options;
  let startX = 0;
  let startY = 0;
  let currentX = 0;
  let isTracking = false;
  let isHorizontalLocked = false;
  let suppressClick = false;

  const getThreshold = () => opts.threshold ?? 64;

  function onPointerDown(e: PointerEvent) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    // ไม่ดักจับหากกดโดนปุ่ม Play/Pause หรือปุ่มหัวใจโดยตรง
    const target = e.target as HTMLElement | null;
    if (target?.closest('button[data-no-swipe="true"]')) return;

    startX = e.clientX;
    startY = e.clientY;
    currentX = 0;
    isTracking = true;
    isHorizontalLocked = false;
  }

  function onPointerMove(e: PointerEvent) {
    if (!isTracking) return;

    const dx = e.clientX - startX;
    const dy = e.clientY - startY;

    if (!isHorizontalLocked) {
      if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
      if (Math.abs(dx) > Math.abs(dy)) {
        isHorizontalLocked = true;
        try {
          node.setPointerCapture(e.pointerId);
        } catch {}
      } else {
        isTracking = false;
        return;
      }
    }

    // หน่วงแรงดึงเล็กน้อยเมื่อลากเกินระยะ Threshold
    const maxDrag = 120;
    currentX = Math.max(-maxDrag, Math.min(maxDrag, dx * 0.85));
    opts.onDrag?.(currentX);
  }

  function finishGesture(e: PointerEvent) {
    if (!isTracking) return;

    if (isHorizontalLocked) {
      try {
        if (node.hasPointerCapture(e.pointerId)) {
          node.releasePointerCapture(e.pointerId);
        }
      } catch {}

      const threshold = getThreshold();
      if (currentX <= -threshold) {
        suppressClick = true;
        opts.onSwipeLeft?.();
      } else if (currentX >= threshold) {
        suppressClick = true;
        opts.onSwipeRight?.();
      } else if (Math.abs(currentX) > 12) {
        suppressClick = true;
      }
    }

    isTracking = false;
    isHorizontalLocked = false;
    currentX = 0;
    opts.onDrag?.(0);
  }

  function onClickCapture(e: MouseEvent) {
    if (suppressClick) {
      e.stopPropagation();
      e.preventDefault();
      suppressClick = false;
    }
  }

  node.addEventListener('pointerdown', onPointerDown);
  node.addEventListener('pointermove', onPointerMove);
  node.addEventListener('pointerup', finishGesture);
  node.addEventListener('pointercancel', finishGesture);
  node.addEventListener('click', onClickCapture, true);

  return {
    update(newOptions: HorizontalSwipeOptions) {
      opts = newOptions;
    },
    destroy() {
      node.removeEventListener('pointerdown', onPointerDown);
      node.removeEventListener('pointermove', onPointerMove);
      node.removeEventListener('pointerup', finishGesture);
      node.removeEventListener('pointercancel', finishGesture);
      node.removeEventListener('click', onClickCapture, true);
    }
  };
}