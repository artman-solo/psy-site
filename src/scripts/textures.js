// Фактуры сцены: камень, песок, облака и зерно. Считаются один раз при загрузке, картинки не нужны
const hash = (x, y) => {
  const n = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  const m = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((m ^ (m >>> 16)) >>> 0) / 4294967295;
};

function noise(x, y) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const top = hash(ix, iy) + (hash(ix + 1, iy) - hash(ix, iy)) * sx;
  const bottom = hash(ix, iy + 1) + (hash(ix + 1, iy + 1) - hash(ix, iy + 1)) * sx;
  return top + (bottom - top) * sy;
}

function layered(x, y, octaves) {
  let sum = 0;
  let size = 0.5;
  for (let i = 0; i < octaves; i++) {
    sum += noise(x, y) * size;
    x = x * 2.03 + 17;
    y = y * 2.03 + 31;
    size /= 2;
  }
  return sum;
}

function paint(width, height, color) {
  const image = document.createElement('canvas');
  image.width = width;
  image.height = height;
  const ctx = image.getContext('2d');
  const pixels = ctx.createImageData(width, height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) pixels.data.set(color(x, y), (y * width + x) * 4);
  }
  ctx.putImageData(pixels, 0, 0);
  return image;
}

const mix = (a, b, k) => a.map((value, i) => value + (b[i] - value) * k);
const clamp = (value) => Math.min(1, Math.max(0, value));

// Ближайший скол: номер грани, смещение от центра и расстояние до соседней грани
function facet(x, y, seed) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  let best = [9, 0, 0, 0];
  let second = 9;
  for (let cy = iy - 1; cy <= iy + 1; cy++) {
    for (let cx = ix - 1; cx <= ix + 1; cx++) {
      const dx = x - cx - hash(cx + seed, cy);
      const dy = y - cy - hash(cx, cy + seed);
      const distance = Math.abs(dx) + Math.abs(dy) * 0.8;
      if (distance < best[0]) {
        second = best[0];
        best = [distance, hash(cx * 7 + seed, cy * 13), dx, dy];
      } else if (distance < second) second = distance;
    }
  }
  return [best[1], best[2], best[3], second - best[0]];
}

// Гранёный камень: крупные и мелкие сколы, свет справа, со стороны солнца
export function createRock(width, height) {
  return paint(width, height, (x, y) => {
    const wx = x + layered(x * 0.03, y * 0.03, 3) * 16;
    const wy = y + layered(x * 0.03 + 9, y * 0.03, 3) * 16;
    const [big, bx, by, bigEdge] = facet((wx + wy * 0.3) / 62, (wy - wx * 0.22) / 104, 3);
    const [small, sx, , smallEdge] = facet((wx - wy * 0.25) / 21, (wy + wx * 0.3) / 34, 11);
    const crack = clamp(1 - bigEdge / 0.07) * 0.3 + clamp(1 - smallEdge / 0.08) * 0.1;
    const light = clamp(0.47 + (big - 0.5) * 0.56 + bx * 0.16 - by * 0.14 + (small - 0.5) * 0.24 + sx * 0.06 + (layered(x * 0.09, y * 0.09, 3) - 0.44) * 0.3 - crack);
    const color = light < 0.5 ? mix([66, 62, 72], [158, 142, 130], light * 2) : mix([158, 142, 130], [244, 226, 198], light * 2 - 1);
    return [...color, 255];
  });
}

export function createClouds(width, height) {
  return paint(width, height, (x, y) => {
    const shape = layered(x * 0.016, y * 0.045, 5);
    const body = clamp((shape - 0.47) * 4.2);
    const edge = Math.sin((y / height) * Math.PI) * Math.min(1, x / 30, (width - x) / 30);
    const lit = clamp(0.5 + (layered(x * 0.016, y * 0.045 + 0.35, 4) - shape) * -3);
    return [...mix([236, 214, 204], [255, 252, 246], lit), body * edge * 205];
  });
}

// Рябь на песке
export function createSand(width, height) {
  return paint(width, height, (x, y) => {
    const k = y / height;
    const wave = Math.sin(y * (0.9 - k * 0.55) + layered(x * 0.02, y * 0.05, 3) * 11);
    const grain = hash(x, y) - 0.5;
    const value = wave * 0.55 + grain * 0.5;
    return value > 0 ? [255, 246, 222, value * 80] : [66, 84, 84, -value * 64];
  });
}

export function createGrain() {
  return paint(160, 160, (x, y) => (hash(x + 7, y + 3) > 0.5 ? [255, 255, 255, hash(x, y) * 9] : [0, 20, 40, hash(x, y) * 9]));
}
