// Playwright's pinned PNG decoder expands RGB, RGBA and palette PNGs to RGBA.
import { PNG } from 'playwright-core/lib/utilsBundle';

export function validateViewportOpacity(bytes, label) {
  const { width, height, data } = PNG.sync.read(bytes);
  let nonOpaquePixels = 0;
  let fullyTransparentPixels = 0;
  for (let alpha = 3; alpha < data.length; alpha += 4) {
    if (data[alpha] !== 255) nonOpaquePixels++;
    if (data[alpha] === 0) fullyTransparentPixels++;
  }
  if (nonOpaquePixels) {
    throw new Error(
      `${label} has ${nonOpaquePixels} nonopaque pixels, including ${fullyTransparentPixels} fully transparent, in its ${width}×${height} viewport`,
    );
  }
  return { pixelsChecked: width * height, nonOpaquePixels, fullyTransparentPixels };
}
