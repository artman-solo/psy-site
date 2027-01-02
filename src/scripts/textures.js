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

// Рельеф камня освещён справа, со стороны солнца
export function createRock(width, height) {
  const relief = new Float32Array((width + 2) * (height + 2));
  for (let y = 0; y < height + 2; y++) {
    for (let x = 0; x < width + 2; x++) {
      // Пласты с уступами, поперёк них редкие трещины
      const bend = layered(x * 0.007, y * 0.006, 3) * 5;
      const level = y * 0.021 + x * 0.004 + bend;
      const step = level - Math.floor(level);
      const ledge = Math.min(step * 1.5, (1 - step) * 3.6, 1) * 0.3;
      const facets = Math.abs(layered(x * 0.014 + Math.floor(level) * 3.7, y * 0.01, 2) - 0.37) * 0.9;
      relief[y * (width + 2) + x] = ledge + facets + layered(x * 0.05, y * 0.06, 4) * 0.42;
    }
  }
  const at = (x, y) => relief[y * (width + 2) + x];
  return paint(width, height, (x, y) => {
    const slope = (at(x, y + 1) - at(x + 2, y + 1)) * 3.2 + (at(x + 1, y + 2) - at(x + 1, y)) * 2.6;
    const light = clamp(0.5 + slope * 0.9 + (at(x + 1, y + 1) - 0.5) * 0.55);
    const color = light < 0.5 ? mix([84, 68, 64], [176, 144, 112], light * 2) : mix([176, 144, 112], [246, 224, 188], light * 2 - 1);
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
