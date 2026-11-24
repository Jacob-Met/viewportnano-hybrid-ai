import { DEFAULT_PARAMS, type ParamKey, type UIActions } from '../contracts';

export type RailSpec = [ParamKey, string, number, number];

let nextGesture = 0;

export function createRail(
  [key, label, min, max]: RailSpec,
  change: UIActions['param'],
  signal: AbortSignal,
  resetValue: () => number = () => DEFAULT_PARAMS[key]
) {
  const element = document.createElement('div');
  element.className = 'rail';
  element.tabIndex = 0;
  element.setAttribute('role', 'slider');
  element.setAttribute('aria-label', label);
  element.setAttribute('aria-valuemin', String(min));
  element.setAttribute('aria-valuemax', String(max));
  element.title = 'Drag to adjust · Shift for fine control · double-click to reset';
  const name = document.createElement('span');
  name.textContent = label;
  const output = document.createElement('b');
  element.append(name, output, document.createElement('i'));
  let value = DEFAULT_PARAMS[key];
  let drag: { id: number; gesture: number; lastX: number; raw: number; span: number } | null = null;
  const clamp = (n: number) => Math.min(max, Math.max(min, n));
  const update = (next: number) => {
    value = next;
    element.setAttribute('aria-valuenow', String(value));
    const rounded = Math.round(value * 100) / 100;
    output.textContent = value.toFixed(Math.abs(value - rounded) > 0.00001 ? 3 : 2);
    element.style.setProperty('--fill', (100 * (value - min)) / (max - min) + '%');
  };
  const setValue = (next: number, fine = false, gesture?: number) => {
    const precision = fine ? 1000 : 100;
    const rounded = Math.round(clamp(next) * precision) / precision;
    if (rounded !== value) {
      update(rounded);
      change(key, rounded, gesture);
    }
  };
  const finish = (e: PointerEvent) => {
    if (drag?.id !== e.pointerId) return;
    drag = null;
    delete element.dataset.scrubbing;
  };
  element.addEventListener(
    'pointerdown',
    (e) => {
      if (e.button !== 0 || drag) return;
      element.focus({ preventScroll: true });
      element.setPointerCapture(e.pointerId);
      drag = {
        id: e.pointerId,
        gesture: ++nextGesture,
        lastX: e.clientX,
        raw: value,
        span: Math.max(1, element.clientWidth),
      };
      element.dataset.scrubbing = '';
    },
    { signal }
  );
  element.addEventListener(
    'pointermove',
    (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const delta = e.clientX - drag.lastX;
      drag.lastX = e.clientX;
      if (!delta) return;
      drag.raw = clamp(drag.raw + ((delta * (max - min)) / drag.span) * (e.shiftKey ? 0.1 : 1));
      setValue(drag.raw, e.shiftKey, drag.gesture);
    },
    { signal }
  );
  element.addEventListener('pointerup', finish, { signal });
  element.addEventListener('pointercancel', finish, { signal });
  element.addEventListener('lostpointercapture', finish, { signal });
  element.addEventListener('dblclick', () => setValue(resetValue(), false, ++nextGesture), {
    signal,
  });
  element.addEventListener(
    'keydown',
    (e) => {
      const step = e.shiftKey ? 0.001 : 0.01;
      const next: Record<string, number> = {
        ArrowLeft: value - step,
        ArrowDown: value - step,
        ArrowRight: value + step,
        ArrowUp: value + step,
        Home: min,
        End: max,
      };
      if (e.key in next) {
        e.preventDefault();
        setValue(next[e.key]!, e.shiftKey);
      }
    },
    { signal }
  );
  update(value);
  return { element, update };
}
