type Point = { x: number; y: number; travel: number; canSelect: boolean };
interface NavigationActions {
  orbit(dx: number, dy: number): void;
  zoom(delta: number): void;
  select?(x: number, y: number): void;
  begin?(): void;
}

export function attachViewportInput(
  canvas: HTMLCanvasElement,
  actions: NavigationActions,
  signal?: AbortSignal
) {
  const pointers = new Map<number, Point>();
  const listener = { signal };
  let previousSpan = 0;
  function span() {
    const [a, b] = pointers.values();
    return Math.hypot(a.x - b.x, a.y - b.y);
  }
  canvas.addEventListener(
    'pointerdown',
    (e) => {
      if (e.button !== 0 || pointers.size >= 2) return;
      actions.begin?.();
      canvas.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, travel: 0, canSelect: true });
      if (pointers.size === 2) {
        for (const point of pointers.values()) point.canSelect = false;
        previousSpan = span();
      }
    },
    listener
  );
  canvas.addEventListener(
    'pointermove',
    (e) => {
      const point = pointers.get(e.pointerId);
      if (!point) return;
      const dx = e.clientX - point.x,
        dy = e.clientY - point.y;
      point.x = e.clientX;
      point.y = e.clientY;
      point.travel += Math.hypot(dx, dy);
      if (pointers.size === 2) {
        const nextSpan = span();
        if (nextSpan > 1 && previousSpan > 1)
          actions.zoom(-1000 * Math.log(nextSpan / previousSpan));
        previousSpan = nextSpan;
      } else actions.orbit(dx, dy);
    },
    listener
  );
  canvas.addEventListener(
    'pointerup',
    (e) => {
      const point = pointers.get(e.pointerId);
      if (point?.canSelect && point.travel < 4) {
        const rect = canvas.getBoundingClientRect();
        actions.select?.(
          (e.clientX - rect.left) / rect.width,
          (e.clientY - rect.top) / rect.height
        );
      }
      pointers.delete(e.pointerId);
    },
    listener
  );
  const release = (e: PointerEvent) => {
    pointers.delete(e.pointerId);
  };
  canvas.addEventListener('pointercancel', release, listener);
  canvas.addEventListener('lostpointercapture', release, listener);
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      actions.zoom(e.deltaY);
    },
    { ...listener, passive: false }
  );
}
