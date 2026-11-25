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
  let pinch: [Point, Point] | null = null;
  let previousSpan = 0;
  function span(a: Point, b: Point) {
    return Math.hypot(a.x - b.x, a.y - b.y);
  }
  function release(e: PointerEvent) {
    if (pointers.delete(e.pointerId)) pinch = null;
  }
  canvas.addEventListener(
    'pointerdown',
    (e) => {
      if (e.button !== 0 || pointers.size >= 2 || pointers.has(e.pointerId)) return;
      actions.begin?.();
      canvas.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, travel: 0, canSelect: true });
      if (pointers.size === 2) {
        const [a, b] = pointers.values();
        a.canSelect = b.canSelect = false;
        pinch = [a, b];
        previousSpan = span(a, b);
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
      if (pinch) {
        const nextSpan = span(pinch[0], pinch[1]);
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
      release(e);
    },
    listener
  );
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
