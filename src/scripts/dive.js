// Сцена погружения: камера опускается за девушкой, граница воды проходит через экран.
// Всё рисуется на одном canvas, положение зависит от прокрутки
import { drawFigure, track } from './figure.js';

const clamp = (value, min = 0, max = 1) => Math.min(max, Math.max(min, value));
const random = (seed) => {
  const value = Math.sin(seed * 127.1) * 43758.5453;
  return value - Math.floor(value);
};

const ENTRY = 0.36; // момент входа в воду

// Граница воды на экране, в долях высоты: меньше нуля — камера целиком под водой
const waterline = [[0, 0.9], [0.12, 0.88], [ENTRY, 0.46], [0.52, -0.2], [1, -1.5]];

const layouts = {
  wide:   { edge: 0.25, cliff: -0.36, horizon: 0.66, body: 0.2, x: [[0, 0.222], [0.17, 0.222], [0.26, 0.3], [ENTRY, 0.36], [0.6, 0.33], [1, 0.27]], screenY: [[0.52, 0.46], [1, 0.52]] },
  narrow: { edge: 0.36, cliff: -0.25, horizon: 0.74, body: 0.13, x: [[0, 0.28], [0.17, 0.28], [0.26, 0.46], [ENTRY, 0.58], [0.6, 0.46], [1, 0.5]], screenY: [[0.52, 0.6], [0.66, 0.56], [0.82, 0.22], [1, 0.22]] },
};

export function startDive(section) {
  const canvas = section.querySelector('canvas');
  const ctx = canvas.getContext('2d');
  const steps = [...section.querySelectorAll('[data-from]')].map((el) => ({
    el,
    from: Number(el.dataset.from),
    to: Number(el.dataset.to),
    shift: Number(el.dataset.shift || 60),
  }));
  let W = 0;
  let H = 0;
  let layout = layouts.wide;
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
    layout = W < 900 ? layouts.narrow : layouts.wide;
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
    const horizon = H * layout.horizon - (H * waterline[0][1] - water) * 0.35;
    ctx.fillStyle = gradient(0, horizon, [[0, '#9DC2DA'], [0.5, '#CFE0E4'], [0.82, '#F3E3CC'], [1, '#F6D9B8']]);
    ctx.fillRect(0, 0, W, H);

    const sunX = W * (W < 900 ? 0.78 : 0.6);
    const sunY = horizon - H * 0.07;
    const glow = ctx.createRadialGradient(sunX, sunY, 0, sunX, sunY, H * 0.42);
    glow.addColorStop(0, 'rgba(255,246,224,.95)');
    glow.addColorStop(0.1, 'rgba(255,236,200,.6)');
    glow.addColorStop(1, 'rgba(255,226,184,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, horizon);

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
    const deep = clamp((p - 0.3) / 0.7);
    ctx.save();
    surfacePath(water, time);
    ctx.lineTo(W + 10, H + 10);
    ctx.lineTo(-10, H + 10);
    ctx.closePath();
    ctx.clip();
    ctx.fillStyle = gradient(water, water + H * 2.5, [[0, '#7CC4CC'], [0.1, '#3E9DB2'], [0.34, '#1F7390'], [0.7, '#125470'], [1, '#0F4A66']]);
    ctx.fillRect(0, Math.min(0, water - 30), W, H * 4);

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
      const jag = (random(i + 21) - 0.5) * W * 0.022;
      const slope = k < 0.3 ? -k * 0.28 : -0.084 - (k - 0.3) * 0.75;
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
    ctx.fillStyle = gradient(top, top + H * 1.2, [[0, '#E3CDA8'], [0.12, '#C9AC84'], [0.36, '#A0876C'], [1, '#6F6A62']]);
    ctx.fill();
    ctx.clip();

    const shade = ctx.createLinearGradient(0, 0, edge * 1.05, 0);
    shade.addColorStop(0, 'rgba(62,54,58,.5)');
    shade.addColorStop(0.65, 'rgba(62,54,58,.1)');
    shade.addColorStop(1, 'rgba(255,236,204,.3)');
    ctx.fillStyle = shade;
    ctx.fillRect(-20, top - 40, edge * 1.2, H * 2);

    // Грани породы
    for (let i = 0; i < 46; i++) {
      const y = top + 14 + random(i + 5) * H * 1.5;
      const x = random(i + 60) * edge;
      const w = edge * (0.08 + random(i + 70) * 0.2);
      const h = H * (0.02 + random(i + 80) * 0.07);
      ctx.fillStyle = i % 2 ? 'rgba(74,60,56,.08)' : 'rgba(255,240,214,.07)';
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + w, y + h * 0.3);
      ctx.lineTo(x + w * 0.7, y + h);
      ctx.lineTo(x - w * 0.15, y + h * 0.7);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(126,138,92,.85)';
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
    const spread = clamp(since / 0.1);
    const fade = 1 - clamp((since - 0.1) / 0.16);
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
    const k = (p - ENTRY + 0.012) / 0.1;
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

  function draw(p, time) {
    const water = H * track(waterline, p);
    const size = H * layout.body * (1 + clamp((p - 0.3) / 0.4) * (W < 900 ? 0.75 : 0.9));
    const x = W * track(layout.x, p);
    const standing = water + H * layout.cliff - H * layout.body * 0.5;
    const swimming = H * track(layout.screenY, p);
    // В прыжке — дуга от края скалы до воды, дальше камера держит девушку в кадре
    let y = standing;
    if (p > 0.17 && p <= ENTRY) {
      const k = (p - 0.17) / (ENTRY - 0.17);
      const height = H * (layout.cliff - layout.body * 0.5);
      y = water + height * (1 - k * k) - Math.sin(k * Math.PI) * H * 0.09;
    } else if (p > ENTRY) {
      const k = clamp((p - ENTRY) / (0.52 - ENTRY));
      y = water + (swimming - water) * k;
      if (k === 1) y = swimming;
    }
    if (p > 0.5) y += Math.sin(time * 0.9) * 6;

    ctx.clearRect(0, 0, W, H);
    if (water > -40) drawSky(water, time);
    drawWater(water, p, time);
    drawCliff(water, time);
    drawBubbles(W * track(layout.x, ENTRY), water, p, time);
    drawFigure(ctx, { x, y, size, p, time });
    if (p > ENTRY) {
      // Лёгкая дымка воды поверх фигуры
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, Math.max(0, water), W, H);
      ctx.clip();
      ctx.fillStyle = `rgba(30,116,142,${0.2 * clamp((p - ENTRY) / 0.1)})`;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
    drawSplash(W * track(layout.x, ENTRY), water, p);
    drawSurface(water, time);
  }

  function updateSteps(p) {
    steps.forEach(({ el, from, to, shift }) => {
      const enter = from <= 0 ? 1 : clamp((p - from) / 0.07);
      const leave = to >= 1 ? 0 : clamp((p - to) / 0.07);
      const opacity = enter * (1 - leave);
      el.style.opacity = opacity;
      el.style.transform = `translateY(${(1 - enter) * shift * 1.6 - leave * shift * 2.4}px)`;
      el.style.visibility = opacity > 0.02 ? 'visible' : 'hidden';
    });
  }

  function tick(now) {
    frame = 0;
    const goal = target();
    shown += (goal - shown) * 0.14;
    if (Math.abs(goal - shown) < 0.0004) shown = goal;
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
  wake();
}
