// Фигура девушки — объёмный скелет. Поза задана в плоскости «вперёд — вверх» лицом вправо,
// разворот к зрителю и влево делает yaw: 0 — вправо, 90 — на зрителя, 180 — влево.
// Углы в градусах: 0 — вперёд, 90 — вниз, -90 — вверх. *S — отведение конечностей в сторону
const SKIN = [207, 148, 114];
const SKIN_FAR = [168, 112, 82];
const SUIT = '#16324E';
const SUIT_LIGHT = '#24496B';
const HAIR = '#4A2C20';
const HAIR_LIGHT = '#6A4230';

const RAD = Math.PI / 180;
const clamp = (value, min = 0, max = 1) => Math.min(max, Math.max(min, value));
const mix = (a, b, k) => a + (b - a) * k;
const ease = (t) => t * t * (3 - 2 * t);

export function track(points, p) {
  const next = points.findIndex(([at]) => at >= p);
  if (next === 0) return points[0][1];
  if (next === -1) return points.at(-1)[1];
  const [a, from] = points[next - 1];
  const [b, to] = points[next];
  return mix(from, to, ease((p - a) / (b - a)));
}

// Плавная кривая через точки: без остановок в промежуточных ключах и без выбросов
export function spline(points, p) {
  const next = points.findIndex(([at]) => at >= p);
  if (next === 0) return points[0][1];
  if (next === -1) return points.at(-1)[1];
  const slope = (i) => (points[i + 1][1] - points[i][1]) / (points[i + 1][0] - points[i][0]);
  const tangent = (i) => {
    if (i === 0 || i === points.length - 1) return 0;
    const [a, b] = [slope(i - 1), slope(i)];
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  };
  const [a, from] = points[next - 1];
  const [b, to] = points[next];
  return hermite(from, to, tangent(next - 1) * (b - a), tangent(next) * (b - a), (p - a) / (b - a));
}

export function hermite(from, to, startSpeed, endSpeed, k) {
  const k2 = k * k;
  const k3 = k2 * k;
  return (2 * k3 - 3 * k2 + 1) * from + (k3 - 2 * k2 + k) * startSpeed + (3 * k2 - 2 * k3) * to + (k3 - k2) * endSpeed;
}

// Таблица ключевых поз → функция позы от времени
function keyframes(names, rows) {
  const tracks = names.map((name, i) => [name, rows.map((row) => [row[0], row[i + 1]])]);
  return (at) => Object.fromEntries(tracks.map(([name, points]) => [name, spline(points, at)]));
}

export function blendPose(a, b, k) {
  const pose = {};
  for (const key of Object.keys(a)) pose[key] = mix(a[key], b[key], k);
  return pose;
}

// Прыжок: at от 0 (стоит на скале) до 1 (руки касаются воды), на LEAP носок отрывается от края
export const LEAP = 0.36;
const jump = keyframes(
  ['torso', 'bend', 'look', 'arm', 'fore', 'armS', 'thigh', 'shin', 'foot'],
  [
    [0,    -90, 0,   0,   96,  88,  5,  90,  91,  0],
    [0.11, -84, 4,   0,   130, 120, 8,  78,  99,  0],
    [0.22, -62, 16,  -22, 172, 160, 12, 50,  127, 0],
    [0.3,  -62, 6,   -16, 66,  44,  10, 80,  114, 34],
    [LEAP, -62, -5,  -8,  -36, -46, 8,  114, 119, 84],
    [0.5,  -32, -13, -6,  -48, -38, 30, 159, 166, 172],
    [0.64, 1,   -14, -4,  -22, -12, 42, 188, 195, 200],
    [0.82, 38,  -2,  6,   26,  28,  20, 219, 224, 229],
    [1,    66,  0,   2,   66,  67,  3,  246, 248, 252],
  ],
);

export function jumpPose(at, time) {
  const key = jump(at);
  const breath = Math.sin(time * 1.2) * 0.8;
  return {
    belly: key.torso - key.bend * 0.5, chest: key.torso + key.bend + breath * 0.4, neck: key.torso + key.bend + key.look,
    armA: key.arm + breath, foreA: key.fore + breath, armB: key.arm + breath + 3, foreB: key.fore + breath + 4,
    armS: key.armS, foreS: key.armS * 0.7,
    thighA: key.thigh, shinA: key.shin, footA: key.foot, thighB: key.thigh + 3, shinB: key.shin + 1, footB: key.foot,
    legS: 2, shinS: 1,
  };
}

// Движения в воде заданы относительно тела: 0 — к голове, 90 — вперёд, 180 — к ногам
const bodyKeys = ['curl', 'look', 'arm', 'fore', 'armS', 'foreS', 'thigh', 'shin', 'foot', 'legS', 'shinS'];

// Один спуск: группировка, вытягивание, гребок с толчком ног, прогиб и торможение
const dive = keyframes(bodyKeys, [
  [0,    0,   0,   118, 92,  62, 48, 168, 190, 172, 6,  3],
  [0.14, 30,  18,  152, 96,  34, 16, 92,  205, 190, 6,  2],
  [0.3,  10,  4,   16,  6,   9,  3,  176, 190, 186, 3,  1],
  [0.42, -8,  -4,  6,   2,   6,  2,  190, 198, 196, 2,  1],
  [0.52, 6,   0,   42,  26,  46, 40, 172, 190, 190, 4,  2],
  [0.62, 8,   2,   112, 92,  58, 34, 138, 236, 214, 24, 10],
  [0.72, -8,  -8,  166, 158, 20, 10, 180, 186, 186, 7,  3],
  [0.84, -18, -12, 128, 98,  50, 34, 184, 200, 192, 5,  2],
  [1,    0,   0,   118, 92,  62, 48, 168, 190, 172, 6,  3],
]);

// Всплытие брассом: скольжение, гребок, подтягивание ног, толчок
const climb = keyframes(bodyKeys, [
  [0,    -4, -6,  10,  4,   8,  3,  181, 185, 184, 3,  1],
  [0.3,  -6, -8,  8,   3,   7,  2,  184, 190, 188, 3,  1],
  [0.52, 0,  -6,  74,  50,  58, 48, 176, 192, 188, 5,  3],
  [0.68, 8,  0,   138, 52,  34, 8,  134, 234, 206, 24, 8],
  [0.84, 4,  -4,  56,  22,  16, 4,  152, 212, 196, 30, 20],
  [1,    -4, -6,  10,  4,   8,  3,  181, 185, 184, 3,  1],
]);

const paired = (key) => ({
  curl: key.curl, look: key.look,
  armA: key.arm, foreA: key.fore, armB: key.arm + 3, foreB: key.fore + 4, armS: key.armS, foreS: key.foreS,
  thighA: key.thigh, shinA: key.shin, footA: key.foot, thighB: key.thigh + 4, shinB: key.shin + 5, footB: key.foot + 5, legS: key.legS, shinS: key.shinS,
});

export const diveBody = (k) => paired(dive(k));
export const climbBody = (k) => paired(climb(k));

// Парит на месте: ладони загребают воду, ноги медленно переступают
export function hoverBody(time) {
  const step = Math.sin(time * 1.15);
  const late = Math.sin(time * 1.15 - 0.9);
  const scull = Math.sin(time * 1.5);
  return {
    curl: Math.sin(time * 0.7) * 2, look: Math.sin(time * 0.5) * 3,
    armA: 116 + scull * 7, foreA: 90 + Math.sin(time * 1.5 - 0.8) * 16,
    armB: 122 - scull * 5, foreB: 96 + Math.sin(time * 1.5 - 1.1) * 14,
    armS: 60 + scull * 5, foreS: 46 + Math.sin(time * 1.5 - 0.8) * 14,
    thighA: 164 + step * 15, shinA: 194 + late * 15, footA: 176 + late * 12,
    thighB: 166 - step * 15, shinB: 196 - late * 15, footB: 178 - late * 12,
    legS: 7, shinS: 3,
  };
}

// Поза лотоса
export function lotusBody(time) {
  const breath = Math.sin(time * 0.9) * 1.5;
  return {
    curl: breath * 0.5, look: 4,
    armA: 168 + breath, foreA: 124, armB: 168 + breath, foreB: 124, armS: 24, foreS: 22,
    thighA: 104, shinA: 100, footA: 100, thighB: 104, shinB: 108, footB: 108, legS: 64, shinS: -76,
  };
}

// Тело гнётся: flow — наклоны головы, груди, таза, бёдер и голеней, каждый следующий чуть отстаёт
export function composePose(body, flow) {
  const up = (lean) => lean - 90;
  return {
    belly: up(flow.hip) - body.curl * 0.5, chest: up(flow.chest) + body.curl, neck: up(flow.head) + body.curl + body.look,
    armA: up(flow.chest) + body.armA, foreA: up(flow.chest) + body.foreA,
    armB: up(flow.chest) + body.armB, foreB: up(flow.chest) + body.foreB,
    armS: body.armS, foreS: body.foreS,
    thighA: up(flow.thigh) + body.thighA, shinA: up(flow.shin) + body.shinA, footA: up(flow.shin) + body.footA,
    thighB: up(flow.thigh) + body.thighB, shinB: up(flow.shin) + body.shinB, footB: up(flow.shin) + body.footB,
    legS: body.legS, shinS: body.shinS,
  };
}

// Таз при ноге, стоящей носком в точке toe: присед и толчок идут от опоры, стопа не скользит
export function plantedHip(pose, toe, size) {
  const step = ([x, y], angle, length) => [x - Math.cos(angle * RAD) * length * size, y - Math.sin(angle * RAD) * length * size];
  return step(step(step(toe, pose.footA, 0.07), pose.shinA, 0.23), pose.thighA, 0.25);
}

// Конечность или корпус: точки с толщиной, одна слитная заливка
function tube(ctx, points, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 1; i < points.length; i++) {
    const [x1, y1, r1] = points[i - 1];
    const [x2, y2, r2] = points[i];
    const angle = Math.atan2(y2 - y1, x2 - x1);
    ctx.moveTo(x1 + Math.cos(angle + Math.PI / 2) * r1, y1 + Math.sin(angle + Math.PI / 2) * r1);
    ctx.arc(x1, y1, r1, angle + Math.PI / 2, angle + Math.PI * 1.5);
    ctx.arc(x2, y2, r2, angle - Math.PI / 2, angle + Math.PI / 2);
    ctx.closePath();
  }
  ctx.fill();
}

// Прядь волос: пять узлов, которые вода сносит и тянет за головой
export function createHair() {
  const nodes = Array.from({ length: 6 }, () => ({ x: 0, y: 0, px: 0, py: 0 }));
  let isReady = false;
  return {
    nodes,
    reset() { isReady = false; },
    update([x, y], size, dt, isWater, drift, time) {
      const gap = size * 0.046;
      if (!isReady || Math.hypot(nodes[0].x - x, nodes[0].y - y) > size * 1.5) {
        nodes.forEach((node, i) => Object.assign(node, { x, y: y + i * gap, px: x, py: y + i * gap }));
        isReady = true;
      }
      const keep = Math.exp(-dt * (isWater ? 4.5 : 1.6));
      nodes.forEach((node, i) => {
        if (i === 0) return;
        const vx = (node.x - node.px) * keep;
        const vy = (node.y - node.py) * keep;
        node.px = node.x;
        node.py = node.y;
        // В воде пряди мягко плавают и понемногу опускаются, на воздухе просто висят
        const wave = Math.sin(time * 1.3 - i * 0.7);
        node.x += vx + (isWater ? wave * size * 0.5 : Math.sin(time * 2.3 + i) * size * 0.3) * dt * dt;
        node.y += vy + (isWater ? size * (0.55 + 0.25 * wave) : size * 2.6) * dt * dt;
        if (isWater) {
          node.y += drift * 0.5;
          node.py += drift * 0.5;
        }
      });
      Object.assign(nodes[0], { x, y });
      for (let pass = 0; pass < 4; pass++) {
        for (let i = 1; i < nodes.length; i++) {
          const a = nodes[i - 1];
          const b = nodes[i];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const distance = Math.hypot(dx, dy) || 1;
          const k = (distance - gap) / distance;
          if (i === 1) {
            b.x -= dx * k;
            b.y -= dy * k;
          } else {
            a.x += dx * k * 0.5;
            a.y += dy * k * 0.5;
            b.x -= dx * k * 0.5;
            b.y -= dy * k * 0.5;
          }
        }
      }
    },
  };
}

// size — рост, x и y — положение таза. Возвращает голову и затылок
export function drawFigure(ctx, { x, y, size: s, pose, yaw = 0, alpha = 1, hair = null }) {
  const turnX = Math.cos(yaw * RAD);
  const turnZ = Math.sin(yaw * RAD);
  // Точка тела: f — вперёд, v — вниз, z — вбок (плюс — ближе к зрителю, когда девушка смотрит вправо)
  const flat = ([f, v, z]) => [x + (f * turnX - z * turnZ) * s, y + v * s];
  const near = ([f, , z]) => z * turnX + f * turnZ;
  const go = ([f, v, z], angle, length, spread = 0) => {
    const side = Math.cos(spread * RAD) * length;
    return [f + Math.cos(angle * RAD) * side, v + Math.sin(angle * RAD) * side, z + Math.sin(spread * RAD) * length];
  };
  const along = (a, b, k) => a.map((value, i) => mix(value, b[i], k));
  const dot = (point, radius) => [...flat(point), radius * s];

  const hip = [0, 0, 0];
  const waist = go(hip, pose.belly, 0.115);
  const chest = go(waist, pose.chest, 0.125);
  const collar = go(chest, pose.chest, 0.06);
  const head = go(collar, pose.neck, 0.095);
  const front = Math.abs(turnZ); // анфас корпус шире, чем в профиль

  const skin = (depth) => `rgb(${SKIN.map((value, i) => Math.round(mix(SKIN_FAR[i], value, clamp(0.62 + depth * 4)))).join()})`;
  const limbs = [1, -1].flatMap((side) => {
    const name = side > 0 ? 'A' : 'B';
    const shoulder = go(along(chest, collar, 0.55), 0, 0);
    shoulder[2] = side * 0.066;
    const elbow = go(shoulder, pose[`arm${name}`], 0.15, side * pose.armS);
    const wrist = go(elbow, pose[`fore${name}`], 0.135, side * pose.foreS);
    const fingers = go(wrist, pose[`fore${name}`] + 6, 0.065, side * pose.foreS);
    const joint = [0, 0, side * 0.038];
    const knee = go(joint, pose[`thigh${name}`], 0.25, side * pose.legS);
    const ankle = go(knee, pose[`shin${name}`], 0.23, side * pose.shinS);
    const toe = go(ankle, pose[`foot${name}`], 0.07, side * pose.shinS);
    const armDepth = near(along(elbow, wrist, 0.5));
    const legDepth = near(along(knee, ankle, 0.3));
    return [
      {
        depth: armDepth,
        draw: () => tube(ctx, [dot(shoulder, 0.027), dot(along(shoulder, elbow, 0.4), 0.0235), dot(elbow, 0.0175), dot(along(elbow, wrist, 0.3), 0.018), dot(wrist, 0.011), dot(along(wrist, fingers, 0.45), 0.0125), dot(fingers, 0.005)], skin(armDepth)),
      },
      {
        // Нога закрывает корпус, только когда заметно вынесена к зрителю
        depth: legDepth - 0.1,
        draw: () => tube(ctx, [dot(joint, 0.047), dot(along(joint, knee, 0.35), 0.046), dot(knee, 0.0285), dot(along(knee, ankle, 0.3), 0.031), dot(along(knee, ankle, 0.7), 0.02), dot(ankle, 0.0135), dot(along(ankle, toe, 0.4), 0.0145), dot(toe, 0.006)], skin(legDepth)),
      },
    ];
  });

  const nape = go(go(head, pose.neck, 0.012), pose.neck - 90, 0.04);
  const drawHair = () => {
    const root = flat(nape);
    const nodes = hair ?? Array.from({ length: 6 }, (_, i) => ({ x: root[0], y: root[1] + i * s * 0.046 }));
    const last = nodes.length - 1;
    // Три пряди расходятся к концам
    [[HAIR, -1, 0.9], [HAIR, 1, 0.9], [HAIR, 0, 1.1], [HAIR_LIGHT, 0.45, 0.28]].forEach(([color, spread, width]) => {
      tube(ctx, nodes.map((node, i) => {
        const a = nodes[Math.max(0, i - 1)];
        const b = nodes[Math.min(last, i + 1)];
        const length = Math.hypot(b.x - a.x, b.y - a.y) || 1;
        const offset = spread * s * 0.02 * (i / last) ** 1.4;
        const reach = 1 - Math.abs(spread) * 0.12 * (i / last);
        return [root[0] + (node.x - root[0]) * reach - ((b.y - a.y) / length) * offset, root[1] + (node.y - root[1]) * reach + ((b.x - a.x) / length) * offset, s * width * [0.03, 0.033, 0.028, 0.022, 0.014, 0.004][i]];
      }), color);
    });
  };
  // Вполоборота к зрителю волосы уходят за спину
  const hairPart = { depth: turnZ > 0.45 ? -0.03 : 0.004, draw: drawHair };

  const torso = {
    depth: 0,
    draw: () => {
      const wide = (side, full) => mix(side, full, front);
      tube(ctx, [dot(along(chest, collar, 0.4), 0.03), dot(collar, 0.0225), dot(head, 0.021)], skin(0.02));
      if (front > 0.2) tube(ctx, [dot([chest[0], along(chest, collar, 0.55)[1], 0.06], 0.026), dot([chest[0], along(chest, collar, 0.55)[1], -0.06], 0.026)], skin(0.02));
      const fold = clamp(Math.sin((pose.thighA - pose.belly) * RAD)); // бёдра вперёд — низ корпуса прячется за ногами
      const suit = [dot(go(hip, pose.belly + 180, 0.016 * (1 - fold)), wide(0.05, 0.058) - 0.016 * fold), dot(along(hip, waist, 0.3), wide(0.053, 0.066)), dot(waist, wide(0.037, 0.045)), dot(along(waist, chest, 0.6), wide(0.046, 0.054)), dot(chest, wide(0.047, 0.056)), dot(along(chest, collar, 0.3), wide(0.033, 0.045))];
      tube(ctx, suit, SUIT);
      ctx.globalAlpha = alpha * 0.55;
      tube(ctx, suit.slice(1, 5).map(([px, py, radius]) => [px + radius * 0.4, py - radius * 0.1, radius * 0.34]), SUIT_LIGHT);
      ctx.globalAlpha = alpha;
    },
  };
  const headPart = {
    depth: 0.005,
    draw: () => {
      const crown = go(go(head, pose.neck, 0.008), pose.neck - 90, 0.012);
      const face = go(go(head, pose.neck + 180, 0.008), pose.neck + 90, 0.017);
      const nose = go(face, pose.neck + 96, 0.043);
      tube(ctx, [dot(crown, 0.053), dot(nape, 0.036)], HAIR);
      tube(ctx, [dot(face, 0.0405), dot(go(face, pose.neck + 168, 0.018), 0.031)], skin(0.06));
      if (front < 0.75) tube(ctx, [dot(face, 0.03), dot(nose, 0.0055)], skin(0.06));
      // Чёлка и пробор
      const brow = go(go(head, pose.neck, 0.032), pose.neck + 90, 0.012);
      tube(ctx, [dot(crown, 0.044), dot(brow, 0.029)], HAIR);
    },
  };

  ctx.save();
  ctx.globalAlpha = alpha;
  [...limbs, torso, hairPart, headPart].sort((a, b) => a.depth - b.depth).forEach((part) => part.draw());
  ctx.restore();
  return { head: flat(head), nape: flat(nape) };
}
