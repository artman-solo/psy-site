// Сцена погружения: камера опускается за девушкой, граница воды проходит через экран.
// Всё рисуется на одном canvas, положение зависит от прокрутки
import { blendPose, drawFigure, jumpPose, lotusPose, swimPose, track } from './figure.js';
import { createClouds, createGrain, createRock, createSand } from './textures.js';

const clamp = (value, min = 0, max = 1) => Math.min(max, Math.max(min, value));
const random = (seed) => {
  const value = Math.sin(seed * 127.1) * 43758.5453;
  return value - Math.floor(value);
};

const ENTRY = 0.085; // момент входа в воду
const LEAP = 0.14; // доля прыжка, на которой девушка отрывается от скалы
const RETURN_DELAY = 3; // секунд у верхнего края, прежде чем девушка вернётся на скалу
const FLOOR = 4.68; // глубина дна в высотах экрана

// Граница воды на экране, в долях высоты: меньше нуля — камера целиком под водой
const waterline = [[0, 0.9], [0.015, 0.88], [ENTRY, 0.5], [0.17, -0.12], [0.28, -0.9], [0.43, -1.7], [0.58, -2.5], [0.73, -3.2], [0.89, -3.9], [1, -3.9]];

// x — положение девушки по ширине экрана: после прыжка она держится середины
const layouts = {
  wide:   { edge: 0.25, cliff: -0.36, body: 0.145, x: [[0, 0.226], [0.012, 0.226], [ENTRY, 0.4], [0.2, 0.49], [0.3, 0.5]], swimY: 0.5 },
  narrow: { edge: 0.36, cliff: -0.25, body: 0.095, x: [[0, 0.3], [0.012, 0.3], [ENTRY, 0.82], [0.2, 0.74], [0.27, 0.5]], swimY: 0.82 },
};

// Куда повёрнута голова: меньше 90 — вправо, больше — влево. Девушка смотрит туда, откуда приплывает текст
const headings = [[ENTRY, 74], [0.12, 56], [0.18, 62], [0.24, 124], [0.33, 118], [0.4, 56], [0.48, 62], [0.55, 124], [0.63, 118], [0.7, 56], [0.79, 64], [0.88, 80]];
const HORIZON = { wide: 0.66, narrow: 0.74 };

// Световой столб рисуется один раз в маленькую картинку: при растягивании край остаётся мягким
function createLightShaft() {
  const image = document.createElement('canvas');
  image.width = 160;
  image.height = 160;
  const ctx = image.getContext('2d');
  const pixels = ctx.createImageData(160, 160);
  for (let y = 0; y < 160; y++) {
    const depth = y / 159;
    for (let x = 0; x < 160; x++) {
      const side = clamp(1 - Math.abs(x - 79.5) / (80 * (0.3 + 0.7 * depth)));
      const alpha = depth * side * side * (3 - 2 * side) * 0.42;
      pixels.data.set([150, 214, 214, alpha * 255], (y * 160 + x) * 4);
    }
  }
  ctx.putImageData(pixels, 0, 0);
  return image;
}

export function startDive(section) {
  const lightShaft = createLightShaft();
  const rock = createRock(320, 900);
  const clouds = createClouds(420, 130);
  const sand = createSand(420, 110);
  const canvas = section.querySelector('canvas');
  const ctx = canvas.getContext('2d');
  const grainPattern = ctx.createPattern(createGrain(), 'repeat');
  const hero = section.querySelector('.hero');
  const steps = [...section.querySelectorAll('.depth')].map((el) => ({
    el,
    from: Number(el.dataset.from),
    to: Number(el.dataset.to),
    side: el.classList.contains('left') ? -1 : el.classList.contains('right') ? 1 : 0,
    isAtSurface: el.hasAttribute('data-surface'),
    blocks: [...el.querySelectorAll(':scope > *, :scope > .panel > *')].filter((block) => block.tagName !== 'SCRIPT'),
  }));
  let W = 0;
  let H = 0;
  let layout = layouts.wide;
  let isNarrow = false;
  let shown = 0;
  let isVisible = true;
  let frame = 0;

  section.classList.add('is-animated');

  const resize = () => {
    const ratio = Math.min(window.devicePixelRatio || 1, window.innerWidth < 760 ? 2 : 1.5);
    W = canvas.clientWidth;
    H = canvas.clientHeight;
    canvas.width = Math.round(W * ratio);
    canvas.height = Math.round(H * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    isNarrow = W < 900;
    layout = isNarrow ? layouts.narrow : layouts.wide;
  };

  const target = () => {
    const distance = section.offsetHeight - window.innerHeight;
    return clamp(-section.getBoundingClientRect().top / distance);
  };

  const gradient = (y1, y2, stops) => {
    const fill = ctx.createLinearGradient(0, y1, 0, y2);
    stops.forEach(([at, color]) => fill.addColorStop(at, color));
    return fill;
  };

  const surfaceY = (x, water, time) => water
    + Math.sin(x * 0.008 + time * 1.1) * 7
    + Math.sin(x * 0.019 - time * 1.6) * 4
    + Math.sin(x * 0.0035 + time * 0.6) * 9;

  const surfacePath = (water, time) => {
    ctx.beginPath();
    for (let x = -10; x <= W + 10; x += 12) ctx.lineTo(x, surfaceY(x, water, time));
  };

  function drawSky(water, time) {
    // Дальний план опускается медленнее границы воды — это и даёт глубину
    const horizon = H * (isNarrow ? HORIZON.narrow : HORIZON.wide) - (H * waterline[0][1] - water) * 0.35;
    ctx.fillStyle = gradient(0, horizon, [[0, '#9DC2DA'], [0.5, '#CFE0E4'], [0.82, '#F3E3CC'], [1, '#F6D9B8']]);
    ctx.fillRect(0, 0, W, H);

    const sunX = W * (isNarrow ? 0.78 : 0.6);
    const sunY = horizon - H * 0.07;
    const glow = ctx.createRadialGradient(sunX, sunY, 0, sunX, sunY, H * 0.42);
    glow.addColorStop(0, 'rgba(255,246,224,.95)');
    glow.addColorStop(0.1, 'rgba(255,236,200,.6)');
    glow.addColorStop(1, 'rgba(255,226,184,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, horizon);

    const cloudWidth = Math.max(W * 1.25, 900);
    ctx.drawImage(clouds, -W * 0.1 - ((time * 3) % (W * 0.1)), horizon - H * 0.6, cloudWidth, H * 0.46);

    [[0.075, '#B9C9D2', 1.3], [0.04, '#98B3C2', 2.9]].forEach(([height, color, seed]) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(0, horizon + 1);
      for (let x = 0; x <= W + 20; x += 20) {
        const k = x / Math.max(W, 700);
        const ridge = 0.55 + 0.3 * Math.sin(k * 5 + seed) + 0.15 * Math.sin(k * 13 + seed * 2);
        ctx.lineTo(x, horizon - H * height * Math.max(0, ridge));
      }
      ctx.lineTo(W + 20, horizon + 1);
      ctx.fill();
    });

    ctx.fillStyle = gradient(horizon, Math.max(horizon + 1, water + 20), [[0, '#BFD6D9'], [0.3, '#7FB4C4'], [1, '#3F8DA6']]);
    ctx.fillRect(0, horizon, W, H);

    // Блики: чем ближе к камере, тем крупнее
    const depth = water - horizon;
    for (let i = 0; i < 90; i++) {
      const k = random(i) ** 1.6;
      const y = horizon + 2 + k * depth;
      const nearSun = i % 3 === 0;
      const x = nearSun ? sunX + (random(i + 50) - 0.5) * W * (0.05 + k * 0.3) : random(i + 90) * W;
      const width = (8 + k * 60) * (0.6 + 0.4 * Math.sin(time * 1.3 + i));
      ctx.fillStyle = nearSun ? 'rgba(255,240,212,.6)' : 'rgba(255,255,255,.22)';
      ctx.fillRect(x - width / 2, y, width, 0.8 + k * 1.8);
    }
  }

  function drawWater(water, p, time) {
    const deep = clamp((p - 0.13) / 0.75);
    ctx.save();
    surfacePath(water, time);
    ctx.lineTo(W + 10, H + 10);
    ctx.lineTo(-10, H + 10);
    ctx.closePath();
    ctx.clip();
    ctx.fillStyle = gradient(water, water + H * FLOOR, [[0, '#7CC4CC'], [0.06, '#3E9DB2'], [0.24, '#1F7390'], [0.5, '#125470'], [0.78, '#0B3B56'], [1, '#14506A']]);
    ctx.fillRect(0, 0, W, H);

    // Лучи идут от поверхности и гаснут в глубине
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 6; i++) {
      const x = W * (0.16 + i * 0.16) + Math.sin(time * 0.2 + i * 2) * 36;
      const width = Math.max(W, 700) * (0.05 + random(i + 7) * 0.06);
      const length = H * (1 + random(i + 3) * 1.2);
      const alpha = (0.032 + 0.014 * Math.sin(time * 0.5 + i)) * (1 - deep * 0.3);
      ctx.fillStyle = gradient(water, water + length, [[0, `rgba(206,240,232,${alpha})`], [1, 'rgba(206,240,232,0)']]);
      // Вложенные полосы дают мягкий край без размытия
      for (let layer = 0; layer < 6; layer++) {
        const inset = (layer / 12) * width;
        const slant = length * 0.2;
        ctx.beginPath();
        ctx.moveTo(x + inset, water - 20);
        ctx.lineTo(x + width - inset, water - 20);
        ctx.lineTo(x + slant + (width - inset) * 2.2, water + length);
        ctx.lineTo(x + slant - width * 0.8 + inset * 2.2, water + length);
        ctx.fill();
      }
    }
    ctx.globalCompositeOperation = 'source-over';

    // Взвесь: слои движутся с разной скоростью
    for (let i = 0; i < 70; i++) {
      const layer = 0.5 + random(i + 11);
      const range = H * 1.3;
      const y = ((random(i) * range + water * layer - time * 5 * layer) % range + range) % range - H * 0.1;
      if (y < water + 14) continue;
      ctx.fillStyle = `rgba(226,246,244,${0.12 + layer * 0.14})`;
      ctx.beginPath();
      ctx.arc((random(i + 40) * W + Math.sin(time * 0.3 + i) * 14), y, 0.6 + layer * 1.1, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function cliffPath(water) {
    const top = water + H * layout.cliff;
    const edge = W * layout.edge;
    ctx.beginPath();
    ctx.moveTo(-20, top - H * 0.02);
    ctx.lineTo(edge * 0.35, top - H * 0.012);
    ctx.lineTo(edge, top);
    for (let i = 1; i <= 34; i++) {
      const k = i / 34;
      const jag = (random(i + 21) - 0.5) * Math.min(W, 1100) * 0.022;
      const slope = k < 0.3 ? -k * 0.28 : -0.084 - (k - 0.3) * 1.3;
      ctx.lineTo(edge * (1 + slope) + jag, top + k * H * 1.7);
    }
    ctx.lineTo(-20, top + H * 1.9);
    ctx.closePath();
  }

  function drawCliff(water, time) {
    const top = water + H * layout.cliff;
    const edge = W * layout.edge;
    ctx.save();
    cliffPath(water);
    ctx.clip();
    const rockHeight = Math.max(H * 1.95, (edge * 1.1 * rock.height) / rock.width);
    const rockWidth = (rockHeight * rock.width) / rock.height;
    ctx.drawImage(rock, edge * 1.08 - rockWidth, top - H * 0.03, rockWidth, rockHeight);
    const shade = ctx.createLinearGradient(0, 0, edge * 1.05, 0);
    shade.addColorStop(0, 'rgba(40,38,52,.45)');
    shade.addColorStop(0.7, 'rgba(40,38,52,.05)');
    shade.addColorStop(1, 'rgba(255,226,180,.28)');
    ctx.fillStyle = shade;
    ctx.fillRect(-20, top - 40, edge * 1.2, H * 2);

    ctx.fillStyle = gradient(top - H * 0.03, top + H * 0.02, [[0, '#A3AC70'], [1, '#67784F']]);
    ctx.beginPath();
    ctx.moveTo(-20, top - H * 0.03);
    for (let x = -20; x <= edge * 0.72; x += 9) ctx.lineTo(x, top - H * 0.012 + 5 + random(x + 31) * 9);
    ctx.lineTo(edge * 0.72, top - H * 0.03);
    ctx.fill();
    ctx.restore();

    // Подводная часть скалы окрашена водой
    ctx.save();
    surfacePath(water, time);
    ctx.lineTo(W + 10, water + H * 3);
    ctx.lineTo(-10, water + H * 3);
    ctx.closePath();
    ctx.clip();
    cliffPath(water);
    ctx.fillStyle = gradient(water, water + H * 1.3, [[0, 'rgba(52,142,164,.62)'], [0.5, 'rgba(28,108,136,.84)'], [1, 'rgba(18,84,112,1)']]);
    ctx.fill();
    ctx.restore();
  }

  function drawBubbles(x, water, p, time) {
    const since = p - ENTRY;
    if (since < 0) return;
    const spread = clamp(since / 0.06);
    const fade = 1 - clamp((since - 0.05) / 0.08);
    for (let i = 0; i < 80 && fade > 0; i++) {
      const fall = random(i) * H * 0.55 * spread;
      const bx = x + (random(i + 20) - 0.5) * (20 + H * 0.16 * spread) * (1 - (fall / (H * 0.9)));
      const by = water + 8 + fall + Math.sin(time * 2 + i) * 3;
      ctx.fillStyle = `rgba(240,253,252,${(0.25 + random(i + 9) * 0.5) * fade})`;
      ctx.beginPath();
      ctx.arc(bx, by, 1 + random(i + 33) * 6 * (1 - random(i) * 0.5), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawSplash(x, water, p) {
    const k = (p - ENTRY + 0.008) / 0.06;
    if (k <= 0 || k >= 1) return;
    for (let i = 0; i < 46; i++) {
      const angle = -Math.PI / 2 + (random(i + 2) - 0.5) * 1.7;
      const speed = H * (0.1 + random(i + 12) * 0.26);
      const dx = Math.cos(angle) * speed * k;
      const dy = Math.sin(angle) * speed * k + H * 0.3 * k * k;
      if (dy > 6) continue;
      ctx.fillStyle = `rgba(255,255,255,${0.85 * (1 - k)})`;
      ctx.beginPath();
      ctx.arc(x + dx, water + dy, 1.5 + random(i + 44) * 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawSurface(water, time) {
    if (water < -40 || water > H + 40) return;
    // Кромка воды на «стекле» камеры
    surfacePath(water, time);
    ctx.strokeStyle = 'rgba(18,74,98,.35)';
    ctx.lineWidth = 9;
    ctx.stroke();
    surfacePath(water - 3, time);
    ctx.strokeStyle = 'rgba(244,255,253,.9)';
    ctx.lineWidth = 3;
    ctx.stroke();
  }

  // Светлый столб воды и дно с раковиной
  function drawSeabed(water, time) {
    const floor = water + H * FLOOR;
    if (floor > H * 1.3) return;
    const center = W * 0.5;
    const unit = H * layout.body;

    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.9 + 0.1 * Math.sin(time * 0.6);
    const half = Math.min(W * 0.42, H * 0.42);
    ctx.drawImage(lightShaft, center - half, floor - H * 1.1, half * 2, H * 1.1 + 20);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';

    // Дальние камни и водоросли по краям, середина остаётся свободной
    const spread = Math.max(W, 620);
    [[-0.5, 0.26, 3], [-0.36, 0.12, 8], [0.38, 0.15, 5], [0.52, 0.3, 12]].forEach(([dx, height, seed]) => {
      const x = center + dx * spread;
      const width = spread * (0.13 + random(seed) * 0.06);
      ctx.fillStyle = gradient(floor - H * height, floor + 30, [[0, '#0E4560'], [1, '#2A6272']]);
      ctx.beginPath();
      ctx.moveTo(x - width, floor + 40);
      for (let i = 0; i <= 10; i++) {
        const k = i / 10;
        ctx.lineTo(x - width + k * width * 2, floor + 10 - Math.sin(k * Math.PI) ** 0.7 * H * height * (0.8 + random(seed + i) * 0.28));
      }
      ctx.lineTo(x + width, floor + 40);
      ctx.fill();
    });
    ctx.lineCap = 'round';
    for (let i = 0; i < 14; i++) {
      const side = i % 2 ? 1 : -1;
      const x = center + side * spread * (0.25 + random(i + 4) * 0.25);
      const height = H * (0.05 + random(i + 15) * 0.11);
      const sway = Math.sin(time * 0.8 + i) * height * 0.16;
      ctx.strokeStyle = i % 3 ? '#1E6A6C' : '#2F7F78';
      ctx.lineWidth = 3 + random(i + 6) * 3;
      ctx.beginPath();
      ctx.moveTo(x, floor + 16);
      ctx.bezierCurveTo(x - sway, floor - height * 0.3, x + sway, floor - height * 0.7, x + sway * 1.8, floor - height);
      ctx.stroke();
    }

    const dune = (offset, amplitude, seed, fill) => {
      ctx.fillStyle = fill;
      ctx.beginPath();
      for (let x = -10; x <= W + 20; x += 15) ctx.lineTo(x, floor + offset + Math.sin(x * 0.004 + seed) * amplitude + Math.sin(x * 0.011 + seed * 2) * amplitude * 0.3);
      ctx.lineTo(W + 20, H + 40);
      ctx.lineTo(-10, H + 40);
      ctx.fill();
    };
    dune(0, 7, 1, gradient(floor, floor + H * 0.22, [[0, '#7FA6A4'], [1, '#D8CDB2']]));
    const pool = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    pool.addColorStop(0, 'rgba(255,246,222,.6)');
    pool.addColorStop(1, 'rgba(255,246,222,0)');
    ctx.save();
    ctx.translate(center, floor + H * 0.05);
    ctx.scale(Math.min(W * 0.4, H * 0.5), H * 0.055);
    ctx.fillStyle = pool;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
    dune(H * 0.13, 9, 4, gradient(floor + H * 0.12, floor + H * 0.22, [[0, '#C3C0AA'], [1, '#DCD0B4']]));

    ctx.save();
    ctx.beginPath();
    for (let x = -10; x <= W + 20; x += 15) ctx.lineTo(x, floor + Math.sin(x * 0.004 + 1) * 7 + Math.sin(x * 0.011 + 2) * 2.1);
    ctx.lineTo(W + 20, H + 40);
    ctx.lineTo(-10, H + 40);
    ctx.clip();
    ctx.drawImage(sand, 0, floor - 10, Math.max(W, 800), H * 0.3);
    ctx.restore();

    drawShell(center + unit * 0.85, floor + H * 0.055, unit * 0.2, time);
  }

  function drawShell(x, y, r, time) {
    const valve = (color, edge) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(0, r * 0.25);
      for (let i = 0; i <= 6; i++) {
        const angle = Math.PI + (i / 6) * Math.PI;
        const next = angle + Math.PI / 12;
        ctx.quadraticCurveTo(Math.cos(next - Math.PI / 6) * r * 1.16, Math.sin(next - Math.PI / 6) * r * 1.1, Math.cos(angle) * r, Math.sin(angle) * r * 0.95);
      }
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = edge;
      ctx.lineWidth = 1;
      for (let i = 1; i < 6; i++) {
        const angle = Math.PI + (i / 6) * Math.PI;
        ctx.beginPath();
        ctx.moveTo(0, r * 0.2);
        ctx.lineTo(Math.cos(angle) * r * 0.9, Math.sin(angle) * r * 0.85);
        ctx.stroke();
      }
    };
    ctx.save();
    ctx.translate(x, y);
    valve('#E9D3C2', 'rgba(140,96,84,.35)');
    ctx.fillStyle = '#C9A894';
    ctx.beginPath();
    ctx.ellipse(0, r * 0.22, r * 1.02, r * 0.34, 0, 0, Math.PI * 2);
    ctx.fill();
    const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 1.9);
    glow.addColorStop(0, `rgba(255,250,236,${0.75 + 0.15 * Math.sin(time * 1.4)})`);
    glow.addColorStop(1, 'rgba(255,250,236,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(-r * 2, -r * 2, r * 4, r * 4);
    ctx.fillStyle = '#FFFDF6';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.27, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Дальние стены и стайки рыб заполняют глубину между остановками
  function drawDepth(water, time) {
    const layers = [[0.72, 0.1, 0.24], [0.9, 0.07, 0.36]];
    layers.forEach(([speed, reach, alpha], index) => {
      [-1, 1].forEach((side) => {
        const start = water * speed + H * (1.05 + index * 0.25);
        if (start > H) return;
        ctx.beginPath();
        const wall = side < 0 ? 0 : W;
        ctx.moveTo(wall, start - 20);
        for (let i = 0; i <= 44; i++) {
          const y = start + i * H * 0.085;
          const grow = clamp(i / 5);
          const width = Math.max(W, 620) * reach * grow * (0.55 + random(i + index * 50 + side * 9 + 20) * 0.75);
          ctx.lineTo(wall - side * width, y);
        }
        ctx.lineTo(wall, start + H * 4);
        ctx.fillStyle = `rgba(6,48,72,${alpha})`;
        ctx.fill();
      });
    });

    (isNarrow ? [[2.55, 0.5, 1, 9], [3.34, 0.5, -1, 11]] : [[1.5, 0.84, -1, 15], [2.35, 0.17, 1, 11], [3.05, 0.84, -1, 17], [3.85, 0.17, 1, 13]]).forEach(([depth, from, side, count], school) => {
      const y = water + H * depth;
      if (y < -H * 0.2 || y > H * 1.2) return;
      const center = W * from + side * Math.sin(time * 0.12 + school * 2) * W * 0.05;
      for (let i = 0; i < count; i++) {
        const length = H * (0.011 + random(i + school * 20) * 0.008);
        const fx = center + (random(i + 3 + school) - 0.5) * H * 0.34;
        const fy = y + (random(i + 13 + school) - 0.5) * H * 0.14 + Math.sin(time * 1.1 + i) * 4;
        const tail = Math.sin(time * 7 + i * 2) * length * 0.22;
        ctx.fillStyle = `rgba(176,220,220,${0.2 + random(i + 30) * 0.3})`;
        ctx.beginPath();
        ctx.ellipse(fx, fy, length, length * 0.34, 0, 0, Math.PI * 2);
        ctx.moveTo(fx - side * length * 0.8, fy);
        ctx.lineTo(fx - side * length * 1.6, fy - length * 0.4 + tail);
        ctx.lineTo(fx - side * length * 1.6, fy + length * 0.4 + tail);
        ctx.fill();
      }
    });
  }

  function drawBreath([hx, hy], water, time) {
    for (let i = 0; i < 9; i++) {
      const life = (time * 0.28 + i / 9) % 1;
      const y = hy - 8 - life * H * 0.32;
      if (y < water + 8) continue;
      ctx.fillStyle = `rgba(236,252,252,${0.55 * (1 - life)})`;
      ctx.beginPath();
      ctx.arc(hx + Math.sin(life * 9 + i * 2) * 7, y, 1.2 + random(i + 3) * 2.6 * (0.5 + life), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Вверх девушка не отматывает прыжок, а всплывает: rise плавно меняется от 0 (вниз) до 1 (вверх)
  let isRising = false;
  let rise = 0;
  let returnFade = 0;
  let topTime = 0;
  let turn = 1;
  let extreme = 0;

  function updateDirection(goal, p, dt) {
    if (isRising ? goal < extreme : goal > extreme) extreme = goal;
    const isTurned = Math.abs(goal - extreme) > 0.005;
    if (!isRising && isTurned) {
      extreme = goal;
      if (p > ENTRY + 0.01) {
        isRising = true;
        turn = heading(p) > 90 ? -1 : 1;
      }
    } else if (isRising && isTurned && p > ENTRY + 0.03) {
      isRising = false;
      extreme = goal;
    }
    rise = clamp(rise + (isRising ? dt : -dt) / 0.9);

    // На скалу девушка возвращается, только если страница простояла у верхнего края
    topTime = isRising && goal === 0 ? topTime + dt : 0;
    if (topTime >= RETURN_DELAY || returnFade > 0) returnFade = clamp(returnFade + dt / 0.8);
    if (returnFade === 1) {
      isRising = false;
      rise = 0;
      returnFade = 0;
      extreme = goal;
    }
  }

  const heading = (p) => track(headings, p);

  function drawGirl(water, p, time) {
    const size = H * layout.body;
    const x = W * track(layout.x, p);
    const ground = water + H * layout.cliff - size * 0.5;

    if (p <= ENTRY && !isRising) {
      const at = p / ENTRY;
      const k = clamp((at - LEAP) / (1 - LEAP));
      const y = k > 0 ? water + (ground - water) * (1 - k * k) - Math.sin(k * Math.PI) * H * 0.09 : ground;
      drawFigure(ctx, { x, y, size, pose: jumpPose(at, time), time });
      return;
    }

    const floor = water + H * FLOOR;
    const sit = track([[0.81, 0], [0.89, 1]], p);
    const downY = water + (H * layout.swimY - water) * track([[ENTRY, 0], [0.17, 1]], p);
    const upY = Math.max(downY, water + size * 0.27);
    const bob = Math.sin(time * 0.9) * 5 * (1 - sit);
    let y = downY + (upY - downY) * rise;
    y = y + (floor + H * 0.035 - y) * sit + bob;

    const down = blendPose(jumpPose(1, time), swimPose(heading(p), time), clamp((p - ENTRY) / 0.05));
    const tilt = ((90 - heading(p)) / 34) * 16;
    const up = swimPose((turn > 0 ? -90 : 270) + tilt, time);
    const k = rise * rise * (3 - 2 * rise);
    const pose = blendPose(blendPose(down, up, k), lotusPose(time), sit);
    const head = drawFigure(ctx, { x: p < ENTRY ? W * track(layout.x, ENTRY) : x, y, size, pose, time, alpha: 1 - returnFade });
    drawBreath(head, water, time);
    if (returnFade > 0) drawFigure(ctx, { x: W * track(layout.x, 0), y: ground, size, pose: jumpPose(0, time), time, alpha: returnFade });
  }

  function draw(p, time) {
    const water = H * track(waterline, p);
    const entryX = W * track(layout.x, ENTRY);
    ctx.clearRect(0, 0, W, H);
    if (water > -40) drawSky(water, time);
    drawWater(water, p, time);
    drawDepth(water, time);
    if (water > -H * 1.9) drawCliff(water, time);
    drawSeabed(water, time);
    if (!isRising) drawBubbles(entryX, water, p, time);
    drawGirl(water, p, time);
    if (p > ENTRY || isRising) {
      // Дымка воды поверх фигуры: девушка на дальнем плане
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, Math.max(0, water), W, H);
      ctx.clip();
      ctx.fillStyle = `rgba(26,104,130,${0.2 * (isRising ? 1 : clamp((p - ENTRY) / 0.08)) * (1 - clamp((p - 0.78) / 0.1))})`;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
    if (!isRising) drawSplash(entryX, water, p);
    drawSurface(water, time);

    ctx.fillStyle = grainPattern;
    ctx.fillRect(0, 0, W, H);
  }

  // Первый экран уходит вправо вместе с прыжком, дальше блоки по одному приплывают со своей стороны
  function updateSteps(p) {
    const gone = clamp((p - 0.003) / (isNarrow ? 0.028 : 0.045));
    hero.style.opacity = 1 - gone;
    hero.style.transform = `translateX(${gone ** 1.5 * W * 0.7}px)`;
    hero.style.visibility = gone < 1 ? 'visible' : 'hidden';

    const distance = isNarrow ? 90 : 220;
    steps.forEach(({ el, from, to, side, isAtSurface, blocks }) => {
      const leave = to >= 1 ? 0 : clamp((p - to) / 0.028);
      const isShown = p > from && leave < 1;
      el.style.visibility = isShown ? 'visible' : 'hidden';
      if (!isShown) return;
      el.style.opacity = 1 - leave;
      const surface = isAtSurface ? Math.max(0, H * (track(waterline, p) + 0.05) - H * (isNarrow ? 0.14 : 0.26)) : 0;
      el.style.transform = `translateY(${surface - leave * 90}px)`;
      const pause = Math.min(0.009, 0.045 / blocks.length);
      blocks.forEach((block, i) => {
        const enter = 1 - (1 - clamp((p - from - i * pause) / 0.032)) ** 3;
        block.style.opacity = enter;
        block.style.transform = side ? `translateX(${(1 - enter) * side * distance}px)` : `translateY(${(1 - enter) * 60}px)`;
      });
    });
  }

  let last = 0;
  function tick(now) {
    frame = 0;
    const goal = target();
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    shown += (goal - shown) * (1 - Math.exp(-dt * 9));
    if (Math.abs(goal - shown) < 0.0004) shown = goal;
    updateDirection(goal, shown, dt);
    draw(shown, now / 1000);
    updateSteps(shown);
    if (isVisible && !document.hidden) frame = requestAnimationFrame(tick);
  }
  const wake = () => {
    if (!frame) frame = requestAnimationFrame(tick);
  };

  new IntersectionObserver(([entry]) => {
    isVisible = entry.isIntersecting;
    if (isVisible) wake();
  }).observe(section);
  new ResizeObserver(() => {
    resize();
    wake();
  }).observe(canvas);
  document.addEventListener('visibilitychange', wake);

  resize();
  shown = target();
  extreme = shown;
  wake();

  const stepTop = (el) => {
    const middle = Number(el.dataset.to) === 1 ? 1 : Number(el.dataset.to) - 0.005;
    return section.offsetTop + (section.offsetHeight - window.innerHeight) * middle;
  };

  // Ссылка вида /#reviews ведёт на нужную глубину
  const openHash = () => {
    const step = steps.find(({ el }) => el.id && `#${el.id}` === window.location.hash);
    if (step) window.scrollTo({ top: stepTop(step.el), behavior: 'instant' });
  };
  window.addEventListener('hashchange', openHash);
  if (document.readyState === 'complete') openHash();
  else window.addEventListener('load', openHash);

  // «Сделать шаг» проигрывает прыжок. Любое действие посетителя останавливает прокрутку
  section.querySelector('[data-dive-start]')?.addEventListener('click', (event) => {
    event.preventDefault();
    const from = window.scrollY;
    const top = stepTop(section.querySelector('#depths'));
    const duration = 2600;
    let isStopped = false;
    const stop = () => { isStopped = true; };
    ['wheel', 'touchstart', 'keydown'].forEach((name) => window.addEventListener(name, stop, { once: true, passive: true }));
    const started = performance.now();
    const step = (now) => {
      if (isStopped) return;
      const k = clamp((now - started) / duration);
      window.scrollTo({ top: from + (top - from) * (k * k * (3 - 2 * k)), behavior: 'instant' });
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
}
