/**
 * The first poster, blurred, behind a card: made once, tiny, and stretched. A blur that big done by the
 * page (CSS) is done again for every frame of anything that moves over it, which a phone can't keep up with.
 */
import { poster } from './format.js';

const WIDE = 64;                                       // pixels across the tiny one
const BLUR = 3;                                        // each of three passes, to this many pixels either side: about 80 on the card
const FADE = 160;                                      // pixels on the card: how far it fades out, right and below (app.css, .sc-glow)

/** One pass over a line of `n` pixels, `step` apart: each the average of the ones around it. The start goes on
 *  for ever (it's off the card), and there's nothing after the end. */
function smooth(from, to, start, step, n) {
  for (let c = 0; c < 4; c++) {
    for (let i = 0; i < n; i++) {
      let sum = 0;
      for (let j = i - BLUR; j <= i + BLUR; j++) if (j < n) sum += from[start + Math.max(0, j) * step + c];
      to[start + i * step + c] = sum / (2 * BLUR + 1);
    }
  }
}

/** Blurs and livens up pixels (RGBA, w × h) in place. */
export function blurred(pixels, w, h) {
  let a = Float32Array.from(pixels), b = new Float32Array(a.length);
  for (let pass = 0; pass < 3; pass++) {
    for (let y = 0; y < h; y++) smooth(a, b, y * w * 4, 4, w);
    for (let x = 0; x < w; x++) smooth(b, a, x * 4, w * 4, h);
  }
  for (let i = 0; i < a.length; i += 4) {
    const alpha = a[i + 3] / 255 || 1, [r, g, bl] = [a[i] / alpha, a[i + 1] / alpha, a[i + 2] / alpha];
    const grey = 0.213 * r + 0.715 * g + 0.072 * bl;
    [r, g, bl].forEach((v, c) => { pixels[i + c] = Math.max(0, Math.min(255, grey + (v - grey) * 1.4)); });
    pixels[i + 3] = a[i + 3];
  }
  return pixels;
}

const made = new Map();                                // key: its picture (a data: address), or '' if there's none to be had
const making = new Map();
const keyOf = (path, { width, height }) => `${path} ${width}x${height}`;

/** The glow of a poster on a card this size, if it's been made: else undefined. */
export const glowNow = (path, size) => made.get(keyOf(path, size));

export function glowOf(path, size) {
  const key = keyOf(path, size);
  if (!making.has(key)) {
    making.set(key, (async () => {
      const image = new Image();
      image.crossOrigin = 'anonymous';
      image.src = `${poster(path, 'w92')}?glow`;        // its own address: one kept from showing the poster can't be read
      await image.decode();
      const wide = size.width, high = size.height * 0.75, k = WIDE / (wide + FADE);
      const canvas = Object.assign(document.createElement('canvas'), { width: WIDE, height: Math.round((high + FADE) * k) });
      const pen = canvas.getContext('2d', { willReadFrequently: true });
      // As object-fit: cover would put it.
      const cover = Math.max(wide / image.width, high / image.height), [w, h] = [wide / cover, high / cover];
      pen.drawImage(image, (image.width - w) / 2, (image.height - h) / 2, w, h, 0, 0, Math.round(wide * k), Math.round(high * k));
      const pixels = pen.getImageData(0, 0, canvas.width, canvas.height);
      blurred(pixels.data, canvas.width, canvas.height);
      pen.putImageData(pixels, 0, 0);
      return canvas.toDataURL();
    })().catch(() => '').then(src => { made.set(key, src); return src; }));
  }
  return making.get(key);
}
