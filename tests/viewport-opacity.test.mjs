import { expect, test } from 'bun:test';
import { PNG } from 'playwright-core/lib/utilsBundle';
import { validateViewportOpacity } from './support/viewport-opacity.mjs';

test('viewport validation rejects the archived selected-material capture with missing pixels', async () => {
  const path = new URL('../media/v16-rejected-selected-material-390x844.png', import.meta.url);
  const bytes = Buffer.from(await Bun.file(path).arrayBuffer());
  expect(() => validateViewportOpacity(bytes, 'selected material')).toThrow(
    '90320 nonopaque pixels, including 89297 fully transparent, in its 390×844 viewport',
  );
});

test('opaque pixels pass and a single partly transparent border pixel fails', () => {
  const img = new PNG({ width: 3, height: 3 });
  img.data.fill(255);
  expect(validateViewportOpacity(PNG.sync.write(img), 'intact')).toEqual({
    pixelsChecked: 9,
    nonOpaquePixels: 0,
    fullyTransparentPixels: 0,
  });
  img.data[3] = 254;
  expect(() => validateViewportOpacity(PNG.sync.write(img), 'border')).toThrow(
    '1 nonopaque pixels, including 0 fully transparent',
  );
});
