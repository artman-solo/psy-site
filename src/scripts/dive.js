// Сцена погружения: камера опускается за девушкой, граница воды проходит через экран.
// Всё рисуется на одном canvas, один жест прокрутки ведёт к следующей остановке
import {
  LEAP, blendPose, climbBody, composePose, createHair, diveBody, drawFigure, hermite, hoverBody, jumpPose, lotusBody, plantedHip, spline, track,
} from './figure.js';
import { createClouds, createGrain, createRock, createSand } from './textures.js';

const clamp = (value, min = 0, max = 1) => Math.min(max, Math.max(min, value));
const random = (seed) => {
  const value = Math.sin(seed * 127.1) * 43758.5453;
  return value - Math.floor(value);
};

const ENTRY = 0.085; // момент входа в воду
const RETURN_DELAY = 3; // секунд у верхнего края, прежде чем девушка вернётся на скалу
const FLOOR = 4.68; // глубина дна в высотах экрана

// Остановки сцены: первый экран и шесть глубин. Между ними камера не останавливается
const stops = [0, 0.16, 0.31, 0.46, 0.61, 0.77, 1];

// Прыжок в секундах: до касания воды и всего, вместе с плавным погружением
const FLIGHT_END = 2.6;
const JUMP_END = 4.8;
const jumpProgress = [[0, 0], [0.9, 0.012], [FLIGHT_END, ENTRY], [JUMP_END, stops[1]]];

// Граница воды на экране, в долях высоты: меньше нуля — камера целиком под водой
const waterline = [[0, 1.06], [0.012, 1.05], [ENTRY, 0.5], [0.16, 0.2], [0.31, -0.9], [0.46, -1.8], [0.61, -2.64], [0.77, -3.37], [0.9, -3.9], [1, -3.9]];

// edge — край уступа, где стоит девушка; x и y — её положение на экране под водой
const layouts = {
  wide:   { edge: 0.19, cliff: -0.46, peak: 1, body: 0.145, x: [[ENTRY, 0.37], [0.16, 0.54], [0.31, 0.45], [0.46, 0.54], [0.61, 0.45], [0.77, 0.54], [1, 0.5]], y: [[0.16, 0.5], [1, 0.5]] },
  narrow: { edge: 0.31, cliff: -0.41, peak: 0.5, body: 0.095, x: [[ENTRY, 0.72], [0.16, 0.83], [0.31, 0.44], [0.46, 0.57], [0.61, 0.43], [0.77, 0.57], [1, 0.5]], y: [[0.16, 0.5], [0.31, 0.82]] },
};

// Силуэт утёса: x в долях вылета уступа, y в высотах экрана от уступа. Сначала вершина, затем стена
const ridge = [[-0.1, -0.15], [0.1, -0.165], [0.3, -0.158], [0.4, -0.118], [0.5, -0.104], [0.58, -0.05], [0.68, -0.036], [0.76, -0.008], [0.88, 0.002], [1, 0]];
const wall = [[1.0, 0.018], [0.965, 0.045], [0.975, 0.09], [0.92, 0.13], [0.93, 0.2], [0.87, 0.25], [0.9, 0.32], [0.86, 0.38], [0.91, 0.43], [1, 0.47], [1.04, 0.54], [1, 0.62], [1.05, 0.7], [0.93, 0.84], [0.95, 0.96], [0.76, 1.1], [0.78, 1.24], [0.54, 1.42], [0.56, 1.56], [0.28, 1.74], [-0.1, 1.95]];

// Наклон тела вперёд от вертикали: на спуске и после прыжка
const diveLean = [[0, 0], [0.12, 26], [0.34, 152], [0.56, 142], [0.78, 52], [0.93, 0], [1, 0]];
const plungeLean = [[0, 156], [0.45, 132], [1, 72], [1.55, 14], [1.9, 0]];

// Куда смотрит девушка на остановках: вполоборота к тексту, на дне — к зрителю
const facing = [52, 52, 128, 52, 128, 52, 90];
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
    steps.forEach((step) => { step.restTop = parseFloat(getComputedStyle(step.el).paddingTop); });
  };

  const sceneEnd = () => section.offsetTop + section.offsetHeight - window.innerHeight;
  const target = () => Math.round(clamp((window.scrollY - section.offsetTop) / (sceneEnd() - section.offsetTop)) * (stops.length - 1));

  const gradient = (y1, y2, stops) => {
    const fill = ctx.createLinearGradient(0, y1, 0, y2);
    stops.forEach(([at, color]) => fill.addColorStop(at, color));
    return fill;
  };

  // Почти штиль: едва заметная длинная волна
  const surfaceY = (x, water, time) => water
    + Math.sin(x * 0.007 + time * 0.5) * 1.6
    + Math.sin(x * 0.017 - time * 0.7) * 0.8
    + Math.sin(x * 0.003 + time * 0.3) * 2.2;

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

    if (isNarrow) drawLighthouse(W * 0.85, horizon - H * 0.026, H * 0.085, time);

    ctx.fillStyle = gradient(horizon, Math.max(horizon + 1, water + 20), [[0, '#BFD6D9'], [0.3, '#7FB4C4'], [1, '#3F8DA6']]);
    ctx.fillRect(0, horizon, W, H);

    // Блики: чем ближе к камере, тем крупнее
    const depth = water - horizon;
    for (let i = 0; i < 90; i++) {
      const k = random(i) ** 1.6;
      const y = horizon + 2 + k * depth;
      const nearSun = i % 3 === 0;
      const x = nearSun ? sunX + (random(i + 50) - 0.5) * W * (0.05 + k * 0.3) : random(i + 90) * W;
      const width = (8 + k * 60) * (0.6 + 0.4 * Math.sin(time * 0.8 + i));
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
      const x = W * (0.16 + i * 0.16) + Math.sin(time * 0.14 + i * 2) * 16;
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

  // Белая башня с красными поясами. y — основание, h — высота
  function drawLighthouse(x, y, h, time) {
    const bottom = h * 0.13;
    const top = h * 0.078;
    const level = (k) => y - h * 0.76 * k;
    const half = (k) => bottom + (top - bottom) * k;
    const band = (from, to, color) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(x - half(from), level(from));
      ctx.lineTo(x - half(to), level(to));
      ctx.lineTo(x + half(to), level(to));
      ctx.lineTo(x + half(from), level(from));
      ctx.fill();
    };
    const lampY = level(1) - h * 0.075;
    const glow = ctx.createRadialGradient(x, lampY, 0, x, lampY, h * 0.5);
    glow.addColorStop(0, `rgba(255,240,200,${0.62 + 0.22 * Math.sin(time * 0.9)})`);
    glow.addColorStop(1, 'rgba(255,240,200,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(x - h * 0.5, lampY - h * 0.5, h, h);

    band(-0.04, 1, '#F7F1E6');
    band(0.2, 0.4, '#C4553F');
    band(0.62, 0.82, '#C4553F');
    const shade = ctx.createLinearGradient(x - bottom, 0, x + bottom, 0);
    shade.addColorStop(0, 'rgba(36,52,84,.5)');
    shade.addColorStop(0.6, 'rgba(36,52,84,.08)');
    shade.addColorStop(1, 'rgba(255,224,176,.25)');
    band(-0.04, 1, shade);
    ctx.fillStyle = '#33475C';
    ctx.fillRect(x - h * 0.016, level(0.5) - h * 0.03, h * 0.032, h * 0.055);
    ctx.fillRect(x - h * 0.11, level(1) - h * 0.025, h * 0.22, h * 0.03);
    ctx.fillRect(x - h * 0.06, level(1) - h * 0.13, h * 0.12, h * 0.11);
    ctx.fillStyle = '#FFE9B4';
    ctx.fillRect(x - h * 0.043, level(1) - h * 0.118, h * 0.086, h * 0.088);
    ctx.fillStyle = '#A94432';
    ctx.beginPath();
    ctx.moveTo(x - h * 0.08, level(1) - h * 0.125);
    ctx.quadraticCurveTo(x, level(1) - h * 0.25, x + h * 0.08, level(1) - h * 0.125);
    ctx.fill();
  }

  const cliffPoints = (water) => {
    const top = water + H * layout.cliff;
    const edge = W * layout.edge;
    return {
      ridge: ridge.map(([x, y]) => [x * edge, top + y * H * layout.peak]),
      wall: wall.map(([x, y]) => [x * edge, top + y * H]),
    };
  };

  function cliffPath(water) {
    const points = cliffPoints(water);
    ctx.beginPath();
    [...points.ridge, ...points.wall].forEach((point) => ctx.lineTo(...point));
    ctx.closePath();
  }

  function drawCliff(water, time) {
    const top = water + H * layout.cliff;
    const edge = W * layout.edge;
    const points = cliffPoints(water);
    if (!isNarrow) drawLighthouse(edge * 0.15, top - H * 0.155, H * 0.215, time);

    ctx.save();
    cliffPath(water);
    ctx.clip();
    const rockWidth = Math.max(edge * 1.2, H * 0.34);
    const rockHeight = (rockWidth * rock.height) / rock.width;
    // Каждый второй кусок камня перевёрнут, чтобы не было шва
    for (let y = top - H * 0.17, i = 0; y < Math.min(H, top + H * 2); y += rockHeight, i++) {
      ctx.save();
      ctx.translate(edge * 1.07 - rockWidth, i % 2 ? y + rockHeight : y);
      ctx.scale(1, i % 2 ? -1 : 1);
      ctx.drawImage(rock, 0, 0, rockWidth, rockHeight + 1);
      ctx.restore();
    }

    // Под уступом тень, к краю камень светлее
    const shade = ctx.createLinearGradient(0, 0, edge, 0);
    shade.addColorStop(0, 'rgba(44,40,58,.34)');
    shade.addColorStop(0.75, 'rgba(34,40,62,.04)');
    shade.addColorStop(1, 'rgba(255,226,180,.3)');
    ctx.fillStyle = shade;
    ctx.fillRect(-20, top - H * 0.2, edge * 1.2, H * 2.3);
    ctx.fillStyle = gradient(top + H * 0.02, top + H * 0.3, [[0, 'rgba(30,38,60,0)'], [0.25, 'rgba(30,38,60,.26)'], [1, 'rgba(30,38,60,0)']]);
    ctx.beginPath();
    ctx.moveTo(edge * 0.96, top + H * 0.022);
    ctx.lineTo(edge * 0.46, top + H * 0.05);
    ctx.lineTo(edge * 0.4, top + H * 0.3);
    ctx.lineTo(edge, top + H * 0.3);
    ctx.fill();

    // Трава только на пологой вершине
    const grass = points.ridge.slice(0, 7);
    ctx.fillStyle = gradient(top - H * 0.17, top, [[0, '#9AA66C'], [1, '#6C7D52']]);
    ctx.beginPath();
    grass.forEach((point) => ctx.lineTo(...point));
    for (let i = 26; i >= 0; i--) {
      const x = -0.1 * edge + (i / 26) * 0.78 * edge;
      const next = Math.max(1, grass.findIndex(([gx]) => gx >= x));
      const [ax, ay] = grass[next - 1];
      const [bx, by] = grass[next];
      ctx.lineTo(x, ay + (by - ay) * ((x - ax) / (bx - ax)) + H * 0.004 + random(i + 31) * H * 0.014 * (1 - i / 30));
    }
    ctx.fill();
    ctx.restore();

    // Солнечный кант по верхней кромке уступа
    ctx.strokeStyle = 'rgba(255,238,206,.75)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    points.ridge.slice(6).forEach((point) => ctx.lineTo(...point));
    ctx.stroke();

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

  // Пузыри и брызги живут по времени от касания воды: остановка сцены их не замораживает
  function drawBubbles(x, water, since) {
    const fade = 1 - clamp((since - 0.7) / 2.2);
    if (since < 0 || fade <= 0) return;
    const spread = 1 - Math.exp(-since * 2.2);
    for (let i = 0; i < 70; i++) {
      const fall = random(i) * H * 0.48 * spread - Math.max(0, since - 0.5) * H * (0.05 + random(i + 5) * 0.1);
      if (fall < 4) continue;
      ctx.fillStyle = `rgba(240,253,252,${(0.2 + random(i + 9) * 0.45) * fade})`;
      ctx.beginPath();
      ctx.arc(x + fall * 0.34 + (random(i + 20) - 0.5) * (14 + H * 0.12 * spread), water + fall + Math.sin(since * 3 + i) * 2, 0.8 + random(i + 33) * 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawSplash(x, water, since) {
    const k = since / 0.95;
    if (k <= 0 || k >= 1) return;
    for (let i = 0; i < 34; i++) {
      const angle = -Math.PI / 2 + (random(i + 2) - 0.5) * 1.1;
      const speed = H * (0.07 + random(i + 12) * 0.2);
      const dx = Math.cos(angle) * speed * k;
      const dy = Math.sin(angle) * speed * k + H * 0.24 * k * k;
      if (dy > 4) continue;
      ctx.fillStyle = `rgba(255,255,255,${0.8 * (1 - k)})`;
      ctx.beginPath();
      ctx.arc(x + dx, water + dy, 1 + random(i + 44) * 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = `rgba(255,255,255,${0.6 * (1 - k)})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(x, water, H * 0.16 * k, H * 0.012 * k, 0, 0, Math.PI * 2);
    ctx.stroke();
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

  // Состояние сцены. index — остановка, где сцена стоит или куда идёт, move — текущий переход
  let index = 0;
  let move = null;
  let isOnCliff = true;
  let jumpTime = null; // секунды от начала прыжка, null — прыжка нет
  const flow = { head: 0, chest: 0, hip: 0, thigh: 0, shin: 0 }; // наклон частей тела, волна идёт от головы
  let body = hoverBody(0);
  let yaw = 0;
  let lead = 0; // насколько девушка опережает камеру, в высотах экрана
  const hair = createHair();
  let lastWater = null;
  let sit = 0;
  let topTime = 0;
  let returnFade = 0;

  const smooth = (k) => k * k * (3 - 2 * k);

  function startMove(to) {
    if (returnFade > 0) {
      isOnCliff = true;
      returnFade = 0;
    }
    if (isOnCliff) {
      index = 1; // со скалы всегда сначала прыжок, дальние остановки — после него
      jumpTime = 0;
      move = { isJump: true };
      return;
    }
    const span = Math.abs(stops[to] - shown);
    move = { from: shown, to: stops[to], time: 0, duration: clamp(2.3 + span * 7, 3.2, 5.2), isDown: to > index };
    index = to;
  }

  // Чего тело хочет сейчас. Сама фигура догоняет цель плавно, поэтому позы не перескакивают
  function bodyGoal(time) {
    const calm = { lean: 0, lead: 0, yaw: facing[index], body: hoverBody(time) };
    if (move?.isJump) {
      const since = jumpTime - FLIGHT_END;
      if (since < 0) return { ...calm, lean: 156, yaw: 0, body: diveBody(0.42) };
      const k = clamp(since / 2);
      return {
        ...calm,
        lean: spline(plungeLean, since),
        yaw: since < 0.9 ? 0 : facing[1],
        body: blendPose(diveBody(0.42 + 0.58 * k), calm.body, smooth(clamp((k - 0.75) / 0.25))),
      };
    }
    if (!move) return calm;
    const k = clamp(move.time / move.duration);
    const wave = Math.sin(k * Math.PI);
    if (!move.isDown) {
      const swim = climbBody(((move.time / 1.7) + 0.45) % 1);
      return { lean: 12 * wave, lead: -0.05 * wave, yaw: facing[index], body: blendPose(swim, calm.body, smooth(clamp((k - 0.72) / 0.2))) };
    }
    const landing = index === stops.length - 1 ? 0.78 : 1;
    const way = clamp(k / landing);
    const isLeft = index === stops.length - 1 ? facing[index - 1] < 90 && spline(layout.x, shown) > 0.5 : facing[index] > 90;
    return {
      lean: spline(diveLean, way),
      lead: 0.07 * wave,
      yaw: way < 0.74 ? (isLeft ? 170 : 10) : facing[index],
      body: blendPose(diveBody(way), calm.body, smooth(clamp((way - 0.84) / 0.16))),
    };
  }

  function follow(goal, dt, isFlying) {
    const pull = (speed) => (isFlying ? 1 : 1 - Math.exp(-dt * speed));
    flow.head += (goal.lean - flow.head) * pull(13);
    flow.chest += (flow.head - flow.chest) * pull(15);
    flow.hip += (flow.chest - flow.hip) * pull(11);
    flow.thigh += (flow.hip - flow.thigh) * pull(10);
    flow.shin += (flow.thigh - flow.shin) * pull(9);
    yaw += (goal.yaw - yaw) * pull(4.2);
    lead += (goal.lead - lead) * pull(8);
    body = blendPose(body, goal.body, pull(11));
  }

  function update(goal, dt, time) {
    if (!move && goal !== index) startMove(goal);
    if (move?.isJump) {
      jumpTime += dt;
      shown = spline(jumpProgress, jumpTime);
      if (jumpTime >= JUMP_END) {
        move = null;
        isOnCliff = false;
      }
    } else if (move) {
      move.time += dt;
      const k = clamp(move.time / move.duration);
      shown = move.from + (move.to - move.from) * smooth(k);
      if (k === 1) move = null;
    }
    // Хвост пузырей после прыжка
    if (!move?.isJump && jumpTime !== null) jumpTime = jumpTime > JUMP_END + 1.5 || index === 0 ? null : jumpTime + dt;

    follow(bodyGoal(time), dt, move?.isJump && jumpTime < FLIGHT_END);
    const isLanding = index === stops.length - 1 && (!move || move.time > move.duration * 0.74);
    // Со дна поднимается, когда текст над ней уже исчез
    const isWaiting = move && !move.isJump && !move.isDown && move.from > 0.9 && shown > 0.88;
    if (!isWaiting) sit = clamp(sit + (isLanding ? dt : -dt) / 0.9);

    // На скалу девушка возвращается, только если сцена простояла у верхнего края
    const isAfloat = !move && index === 0 && !isOnCliff;
    topTime = isAfloat ? topTime + dt : 0;
    if (topTime >= RETURN_DELAY) returnFade = clamp(returnFade + dt / 0.8);
    if (returnFade === 1) {
      isOnCliff = true;
      returnFade = 0;
      yaw = 0;
      hair.reset();
    }
  }

  // Прыжок от носка на краю уступа: толчок, дуга полёта и погружение с той же скоростью
  function jumpPosition(water, size, at) {
    const edge = [W * layout.edge - size * 0.012, H * layout.cliff - size * 0.008];
    if (at <= LEAP) {
      const [x, y] = plantedHip(jumpPose(at, 0), edge, size);
      return [x, water + y];
    }
    const [startX, startY] = plantedHip(jumpPose(LEAP, 0), edge, size);
    const entryX = W * layout.x[0][1] - size * 0.24;
    const entryY = -size * 0.5;
    const lift = Math.sqrt(2 * H * 0.075);
    const pull = lift + Math.sqrt(lift * lift + 2 * (entryY - startY));
    if (at <= 1) {
      const k = (at - LEAP) / (1 - LEAP);
      return [startX + (entryX - startX) * k, water + startY - lift * pull * k + (pull * pull * k * k) / 2];
    }
    const flight = FLIGHT_END * (1 - LEAP);
    const since = jumpTime - FLIGHT_END;
    const glide = JUMP_END - FLIGHT_END;
    const endX = W * spline(layout.x, stops[1]);
    const endY = H * (spline(layout.y, stops[1]) - spline(waterline, stops[1]));
    // Под водой дуга: вниз по инерции, затем чуть вверх, к месту остановки
    const turnAt = glide * 0.48;
    const lowest = endY + H * 0.07;
    const x = hermite(entryX, endX, ((entryX - startX) / flight) * glide, 0, clamp(since / glide));
    const y = since < turnAt
      ? hermite(entryY, lowest, ((pull * pull - lift * pull) / flight) * turnAt, 0, since / turnAt)
      : hermite(lowest, endY, 0, 0, clamp((since - turnAt) / (glide - turnAt)));
    return [x, water + y];
  }

  function drawGirl(water, p, time) {
    const size = H * layout.body;
    const bob = Math.sin(time * 0.8) * 4;
    const seated = smooth(sit);
    const swimming = composePose(blendPose(body, lotusBody(time), seated), flow);
    const drift = lastWater === null ? 0 : water - lastWater;
    lastWater = water;
    const dressHair = ({ nape }, isWater) => hair.update(nape, size, frameTime, isWater, drift, time);

    if (isOnCliff) {
      const at = jumpTime === null ? 0 : jumpTime / FLIGHT_END;
      const since = (at - 1) * FLIGHT_END;
      const [x, y] = jumpPosition(water, size, at);
      const pose = at <= 1 ? jumpPose(at, time) : blendPose(jumpPose(1, time), swimming, smooth(clamp(since / 0.45)));
      const spot = drawFigure(ctx, { x, y: y + bob * smooth(clamp(since / (JUMP_END - FLIGHT_END))), size, pose, yaw: at > 1 ? yaw : 0, hair: hair.nodes });
      dressHair(spot, at > 1);
      if (at > 1) drawBreath(spot.head, water, time);
      return;
    }

    // У поверхности плечи остаются над водой. Пока кромка ниже экрана, девушка держится на море перед скалой
    const line = Math.min(water, H * 0.9);
    const floor = water + H * FLOOR;
    const dived = line + (H * spline(layout.y, p) - line) * track([[ENTRY, 0], [0.16, 1]], p);
    let y = Math.max(dived + H * lead, line + size * 0.27);
    y += (floor + H * 0.035 - y) * seated + bob * (1 - seated);
    const figure = { x: W * spline(layout.x, p), y, size, pose: swimming, yaw, hair: hair.nodes };

    const isOnSea = water > line;
    if (isOnSea) {
      // Сквозь гладь моря тело видно едва-едва
      const depth = clamp((water - line) / (H * 0.1));
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, line, W, H);
      ctx.clip();
      drawFigure(ctx, { ...figure, alpha: (1 - returnFade) * (1 - depth * 0.78) });
      ctx.restore();
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, W, line);
      ctx.clip();
      dressHair(drawFigure(ctx, { ...figure, alpha: 1 - returnFade }), true);
      ctx.restore();
      for (let i = 0; i < 3; i++) {
        const k = (time * 0.22 + i / 3) % 1;
        ctx.strokeStyle = `rgba(255,255,255,${0.5 * (1 - k) * depth * (1 - returnFade)})`;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.ellipse(figure.x, line, size * (0.2 + k * 0.5), size * (0.03 + k * 0.07), 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    } else {
      const spot = drawFigure(ctx, figure);
      dressHair(spot, true);
      drawBreath(spot.head, water, time);
    }
    if (returnFade > 0) {
      const [cliffX, cliffY] = jumpPosition(water, size, 0);
      drawFigure(ctx, { x: cliffX, y: cliffY, size, pose: jumpPose(0, time), alpha: returnFade });
    }
  }

  function draw(p, time) {
    const water = H * spline(waterline, p);
    const entryX = W * layout.x[0][1];
    const sinceEntry = jumpTime === null ? -1 : jumpTime - FLIGHT_END;
    ctx.clearRect(0, 0, W, H);
    if (water > -40) drawSky(water, time);
    drawWater(water, p, time);
    drawDepth(water, time);
    if (water > -H * 1.9) drawCliff(water, time);
    drawSeabed(water, time);
    drawBubbles(entryX, water, sinceEntry);
    drawGirl(water, p, time);
    if (!isOnCliff || sinceEntry > 0) {
      // Дымка воды поверх фигуры: девушка на дальнем плане
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, Math.max(0, water), W, H);
      ctx.clip();
      ctx.fillStyle = `rgba(26,104,130,${0.2 * (isOnCliff ? clamp(sinceEntry) : 1) * (1 - clamp((p - 0.78) / 0.1))})`;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
    drawSplash(entryX, water, sinceEntry);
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
    steps.forEach(({ el, from, to, side, isAtSurface, restTop, blocks }) => {
      const leave = to >= 1 ? 0 : clamp((p - to) / 0.028);
      const isShown = p > from && leave < 1;
      el.style.visibility = isShown ? 'visible' : 'hidden';
      if (!isShown) return;
      el.style.opacity = 1 - leave;
      const surface = isAtSurface ? Math.max(0, H * (spline(waterline, p) + 0.06) - restTop) : 0;
      el.style.transform = `translateY(${surface - leave * 90}px)`;
      const pause = Math.min(0.009, 0.045 / blocks.length);
      blocks.forEach((block, i) => {
        const enter = 1 - (1 - clamp((p - from - i * pause) / 0.032)) ** 3;
        block.style.opacity = enter;
        block.style.transform = side ? `translateX(${(1 - enter) * side * distance}px)` : `translateY(${(1 - enter) * 60}px)`;
      });
    });
  }

  let frameTime = 0;
  let last = performance.now();
  function tick(now) {
    frame = 0;
    const dt = frameTime = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    // Клавиша End или быстрый уход в подвал: сцена сразу на дне, без долгой догонки
    const bottom = stops.length - 1;
    if (shown < stops[bottom - 1] && window.scrollY > sceneEnd() + H * 0.3) land(bottom);
    update(target(), dt, now / 1000);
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
  const land = (to) => {
    index = to;
    shown = stops[to];
    move = null;
    jumpTime = null;
    isOnCliff = to === 0;
    Object.keys(flow).forEach((part) => { flow[part] = 0; });
    yaw = to === 0 ? 0 : facing[to];
    hair.reset();
    sit = to === stops.length - 1 ? 1 : 0;
  };
  land(target());
  wake();

  // Прокрутка лишь выбирает остановку: экран закреплён, поэтому сам скачок не виден
  let scrolledAt = 0;
  const goTo = (to) => {
    scrolledAt = performance.now();
    window.scrollTo({ top: section.offsetTop + ((sceneEnd() - section.offsetTop) * to) / (stops.length - 1), behavior: 'instant' });
  };
  const isBusy = () => Boolean(move) && (move.isJump ? jumpTime < JUMP_END * 0.8 : move.time < move.duration * 0.8);
  const isZoomed = () => (window.visualViewport?.scale ?? 1) > 1.05;
  // Ниже сцены и за её крайними остановками прокрутка обычная
  const controls = (direction) => {
    if (isZoomed() || window.scrollY > sceneEnd() + 1) return false;
    return direction > 0 ? target() < stops.length - 1 : target() > 0;
  };
  const stepBy = (direction) => {
    if (!isBusy()) goTo(target() + direction);
  };

  // Колесо и тачпад: один жест — одна остановка, инерция не считается новым жестом
  let wheelAt = 0;
  let wheelSize = 0;
  let wheelLocked = false;
  window.addEventListener('wheel', (event) => {
    if (event.ctrlKey || Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
    const direction = Math.sign(event.deltaY);
    const size = Math.abs(event.deltaY);
    const now = performance.now();
    const isNewGesture = now - wheelAt > 160 || size > wheelSize * 1.6 + 8 || (size >= 40 && size === wheelSize && now - scrolledAt > 900);
    wheelAt = now;
    wheelSize = size;
    if (!direction || !controls(direction)) {
      // Инерция у нижнего края не должна проскочить остановку и уехать в подвал
      if (direction > 0 && (isBusy() || (wheelLocked && !isNewGesture)) && window.scrollY <= sceneEnd() + 1) event.preventDefault();
      return;
    }
    event.preventDefault();
    if (!isNewGesture || isBusy()) return;
    wheelLocked = true;
    stepBy(direction);
  }, { passive: false });

  // Касание: вертикальный свайп ведёт к соседней остановке, горизонтальный остаётся отзывам
  let touch = null;
  section.addEventListener('touchstart', (event) => {
    touch = event.touches.length === 1 ? { x: event.touches[0].clientX, y: event.touches[0].clientY, isOurs: null, isDone: false } : null;
  }, { passive: true });
  section.addEventListener('touchmove', (event) => {
    if (!touch || event.touches.length > 1) return;
    const dx = event.touches[0].clientX - touch.x;
    const dy = touch.y - event.touches[0].clientY;
    if (touch.isOurs === null && (dx || dy)) {
      const isLastBusy = dy > 0 && isBusy() && window.scrollY <= sceneEnd() + 1;
      touch.isOurs = Math.abs(dy) >= Math.abs(dx) && (controls(Math.sign(dy)) || isLastBusy);
    }
    if (!touch.isOurs) return;
    if (event.cancelable) event.preventDefault();
    if (touch.isDone || Math.abs(dy) < 30) return;
    touch.isDone = true;
    if (controls(Math.sign(dy))) stepBy(Math.sign(dy));
  }, { passive: false });

  window.addEventListener('keydown', (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.target.closest?.('input, textarea, select, [role="region"]')) return;
    const isOnControl = event.target.closest?.('a, button');
    const direction = { ArrowDown: 1, PageDown: 1, ArrowUp: -1, PageUp: -1, ' ': isOnControl ? 0 : event.shiftKey ? -1 : 1 }[event.key];
    if (!direction || !controls(direction)) return;
    event.preventDefault();
    if (!event.repeat) stepBy(direction);
  });

  // Возврат из подвала: быстрый жест вверх останавливается на дне, а не пролетает всю глубину
  let wasBelow = window.scrollY > sceneEnd() + 1;
  let holdUntil = 0;
  window.addEventListener('scroll', () => {
    const now = performance.now();
    if (window.scrollY > sceneEnd() + 1) wasBelow = true;
    else if (wasBelow) {
      wasBelow = false;
      if (now - scrolledAt > 100) holdUntil = now + 500;
    }
    if (now < holdUntil && window.scrollY < sceneEnd() - 1) goTo(stops.length - 1);
  }, { passive: true });

  // Ссылка вида /#reviews ведёт на нужную глубину
  const openHash = () => {
    const step = steps.findIndex(({ el }) => el.id && `#${el.id}` === window.location.hash);
    if (step < 0) return;
    goTo(step + 1);
    land(step + 1);
  };
  window.addEventListener('hashchange', openHash);
  if (document.readyState === 'complete') openHash();
  else window.addEventListener('load', openHash);

  section.querySelector('[data-dive-start]')?.addEventListener('click', (event) => {
    event.preventDefault();
    goTo(1);
  });
}
