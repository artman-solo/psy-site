// Фигура девушки из суставов. Углы в градусах: 0 — вправо, 90 — вниз, -90 — вверх
const SKIN = '#C98E6C';
const SKIN_FAR = '#AE7656';
const SUIT = '#16324E';
const HAIR = '#4A2C20';

const ease = (t) => t * t * (3 - 2 * t);
const mix = (a, b, k) => a + (b - a) * k;

export function track(points, p) {
  const next = points.findIndex(([at]) => at >= p);
  if (next === 0) return points[0][1];
  if (next === -1) return points.at(-1)[1];
  const [a, from] = points[next - 1];
  const [b, to] = points[next];
  return mix(from, to, ease((p - a) / (b - a)));
}

// Прыжок: at от 0 (стоит на скале) до 1 (входит в воду)
const jump = [
  { at: 0,    torso: -90, arm: 94,  fore: 88,  thigh: 90,  shin: 92,  far: 4 },
  { at: 0.03, torso: -88, arm: 96,  fore: 90,  thigh: 90,  shin: 92,  far: 4 },
  { at: 0.16, torso: -58, arm: 158, fore: 150, thigh: 48,  shin: 124, far: 6 },
  { at: 0.28, torso: -52, arm: -30, fore: -38, thigh: 118, shin: 126, far: 12 },
  { at: 0.56, torso: 2,   arm: 6,   fore: 2,   thigh: 176, shin: 184, far: 8 },
  { at: 0.82, torso: 56,  arm: 60,  fore: 58,  thigh: 234, shin: 238, far: 4 },
  { at: 1,    torso: 74,  arm: 76,  fore: 75,  thigh: 252, shin: 255, far: 3 },
];
const jumpTracks = Object.fromEntries(['torso', 'arm', 'fore', 'thigh', 'shin', 'far']
  .map((key) => [key, jump.map((pose) => [pose.at, pose[key]])]));

export function jumpPose(at, time) {
  const pose = Object.fromEntries(Object.entries(jumpTracks).map(([key, points]) => [key, track(points, at)]));
  const breath = Math.sin(time * 1.2) * 0.8;
  return {
    torso: pose.torso + breath * 0.4,
    armA: pose.arm + breath, foreA: pose.fore + breath,
    armB: pose.arm + pose.far + breath, foreB: pose.fore + pose.far + breath,
    thighA: pose.thigh, shinA: pose.shin,
    thighB: pose.thigh + pose.far, shinB: pose.shin + pose.far,
    isStanding: at < 0.25, water: 0,
  };
}

// Плавание: heading — куда направлена голова. Гребок руками и мягкая работа ног
export function swimPose(heading, time) {
  const cycle = (time * 0.32) % 1;
  const stroke = cycle < 0.4 ? 0 : Math.sin(((cycle - 0.4) / 0.6) * Math.PI);
  const kick = Math.sin(time * 2.6) * 10;
  return {
    torso: heading,
    armA: heading + 6 + stroke * 105, foreA: heading + 2 + stroke * 70,
    armB: heading - 6 - stroke * 105, foreB: heading - 2 - stroke * 70,
    thighA: heading + 180 + kick, shinA: heading + 184 + kick * 1.5,
    thighB: heading + 176 - kick, shinB: heading + 180 - kick * 1.5,
    isStanding: false, water: 1,
  };
}

// Поза лотоса, вид спереди
export function lotusPose(time) {
  const breath = Math.sin(time * 0.9) * 1.5;
  return {
    torso: -90,
    armA: 126 + breath, foreA: 112,
    armB: 54 - breath, foreB: 68,
    thighA: 168, shinA: 18,
    thighB: 12, shinB: 162,
    isStanding: false, water: 1,
  };
}

export function blendPose(a, b, k) {
  const pose = {};
  for (const key of Object.keys(a)) pose[key] = typeof a[key] === 'number' ? mix(a[key], b[key], k) : (k < 0.5 ? a : b)[key];
  return pose;
}

const move = ([x, y], angle, length) => {
  const rad = (angle * Math.PI) / 180;
  return [x + Math.cos(rad) * length, y + Math.sin(rad) * length];
};

// Сужающаяся форма между двумя окружностями
function limb(ctx, [x1, y1], r1, [x2, y2], r2, color) {
  const angle = Math.atan2(y2 - y1, x2 - x1);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x1, y1, r1, angle + Math.PI / 2, angle - Math.PI / 2);
  ctx.arc(x2, y2, r2, angle - Math.PI / 2, angle + Math.PI / 2);
  ctx.closePath();
  ctx.fill();
}

// size — рост, x и y — положение таза. Возвращает положение головы
export function drawFigure(ctx, { x, y, size: s, pose, time, alpha = 1 }) {
  const { torso, water } = pose;
  const hip = [x, y];
  const waist = move(hip, torso, s * 0.11);
  const chest = move(hip, torso, s * 0.24);
  const neck = move(hip, torso, s * 0.3);
  const head = move(neck, torso, s * 0.085);

  const leg = (thigh, shin, color) => {
    const knee = move(hip, thigh, s * 0.25);
    const ankle = move(knee, shin, s * 0.23);
    limb(ctx, hip, s * 0.052, knee, s * 0.034, color);
    limb(ctx, knee, s * 0.034, ankle, s * 0.018, color);
    limb(ctx, ankle, s * 0.018, move(ankle, pose.isStanding ? 8 : shin + 10, s * 0.07), s * 0.009, color);
  };
  const arm = (upper, fore, color) => {
    const elbow = move(chest, upper, s * 0.155);
    const wrist = move(elbow, fore, s * 0.145);
    limb(ctx, chest, s * 0.028, elbow, s * 0.02, color);
    limb(ctx, elbow, s * 0.02, wrist, s * 0.013, color);
    limb(ctx, wrist, s * 0.014, move(wrist, fore, s * 0.045), s * 0.007, color);
  };

  ctx.save();
  ctx.globalAlpha = alpha;
  arm(pose.armB, pose.foreB, SKIN_FAR);
  leg(pose.thighB, pose.shinB, SKIN_FAR);
  leg(pose.thighA, pose.shinA, SKIN);

  // Волосы тянутся против движения, в воде плывут
  const back = pose.isStanding ? 100 : torso + 180;
  const length = s * (0.16 + 0.08 * water);
  const tip = move(head, back + Math.sin(time * 1.6) * (4 + 14 * water), length);
  const bend = move(head, back + 26 + Math.sin(time * 1.6 + 1) * 10 * water, length * 0.6);
  ctx.strokeStyle = HAIR;
  ctx.lineCap = 'round';
  for (const [width, spread] of [[0.06, 0], [0.04, 0.03], [0.025, -0.035]]) {
    ctx.lineWidth = s * width;
    ctx.beginPath();
    ctx.moveTo(...head);
    ctx.quadraticCurveTo(bend[0], bend[1], tip[0] + s * spread, tip[1] + s * spread * (1 + water));
    ctx.stroke();
  }

  limb(ctx, chest, s * 0.026, head, s * 0.024, SKIN);
  limb(ctx, hip, s * 0.056, waist, s * 0.04, SUIT);
  limb(ctx, waist, s * 0.04, chest, s * 0.053, SUIT);

  ctx.fillStyle = SKIN;
  ctx.beginPath();
  ctx.arc(...head, s * 0.05, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = HAIR;
  ctx.beginPath();
  ctx.arc(...move(head, torso - 50 * (1 - water), s * 0.016), s * 0.052, ((torso - 120) * Math.PI) / 180, ((torso + 85) * Math.PI) / 180);
  ctx.fill();

  arm(pose.armA, pose.foreA, SKIN);
  ctx.restore();
  return head;
}
