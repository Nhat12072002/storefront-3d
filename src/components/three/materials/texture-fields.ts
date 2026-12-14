/**
 * The field helpers the texture recipes are written with. Plain math on typed arrays, free of
 * three.js and the DOM, so the recipes run unchanged in the texture worker (texture-worker.ts)
 * and, when the worker is unavailable, on the main thread.
 */

/** Encodes a height field (values ~0..1, row-major, tiling) as a tangent-space normal map. */
export function heightToNormalData(height: Float32Array, width: number, rows: number, strength: number): Uint8Array {
  const data = new Uint8Array(width * rows * 4);
  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const left = height[y * width + ((x - 1 + width) % width)];
      const right = height[y * width + ((x + 1) % width)];
      const down = height[((y - 1 + rows) % rows) * width + x];
      const up = height[((y + 1) % rows) * width + x];
      const nx = -(right - left) * strength;
      const ny = -(up - down) * strength;
      const length = Math.hypot(nx, ny, 1);
      const offset = (y * width + x) * 4;
      data[offset] = Math.round(((nx / length) * 0.5 + 0.5) * 255);
      data[offset + 1] = Math.round(((ny / length) * 0.5 + 0.5) * 255);
      data[offset + 2] = Math.round(((1 / length) * 0.5 + 0.5) * 255);
      data[offset + 3] = 255;
    }
  }
  return data;
}

/** Fills a height field by calling `sample(u, v)` with u, v ∈ [0, 1). */
export function sampleField(width: number, rows: number, sample: (u: number, v: number) => number): Float32Array {
  const field = new Float32Array(width * rows);
  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < width; x += 1) field[y * width + x] = sample(x / width, y / rows);
  }
  return field;
}
