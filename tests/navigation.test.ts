import { expect, test } from 'bun:test';
import { attachViewportInput } from '../src/ui/navigation';

test('pinch ignores an extra contact and tracks a replacement after capture loss', () => {
  const canvas = Object.assign(new EventTarget(), {
    setPointerCapture() {},
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 100, height: 100 }),
  });
  const zoom: number[] = [], orbit: number[] = [], selected: number[] = [];
  attachViewportInput(canvas as unknown as HTMLCanvasElement, {
    zoom: delta => zoom.push(delta),
    orbit: dx => orbit.push(dx),
    select: x => selected.push(x),
  });
  const send = (type: string, id: number, x: number) =>
    canvas.dispatchEvent(Object.assign(new Event(type), { button: 0, pointerId: id, clientX: x, clientY: 0 }));
  send('pointerdown', 1, 10);
  send('pointerdown', 2, 30);
  send('pointerdown', 3, 70);
  send('pointermove', 3, 80);
  send('pointerup', 3, 80);
  send('pointermove', 2, 50);
  send('lostpointercapture', 1, 10);
  send('pointermove', 2, 60);
  send('pointerdown', 4, 80);
  send('pointermove', 4, 90);
  send('pointercancel', 2, 60);
  send('pointerup', 4, 90);
  send('pointerdown', 5, 20);
  send('pointerup', 5, 20);
  expect(zoom).toEqual([-1000 * Math.log(2), -1000 * Math.log(1.5)]);
  expect(orbit).toEqual([10]);
  expect(selected).toEqual([0.2]);
});
