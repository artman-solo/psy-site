// Фигура девушки из суставов. Углы в градусах: 0 — вправо, 90 — вниз, -90 — вверх
const SKIN = '#C98E6C';
const SKIN_FAR = '#AE7656';
const SUIT = '#16324E';
const DRESS = '#D5705A';
const DRESS_DARK = '#A94E43';
const DRESS_LIGHT = '#E98D75';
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

// Прыжок: at от 0 (стоит на скале) до 1 (руки касаются воды), на LEAP носок отрывается от края
export const LEAP = 0.36;
const jump = [
  { at: 0,    torso: -90, arm: 96,  fore: 90,  thigh: 90,  shin: 90,  foot: 0,   hair: 98,  far: 3, skirt: 90, flare: 7 },
  { at: 0.11, torso: -84, arm: 128, fore: 122, thigh: 78,  shin: 99,  foot: 0,   hair: 100, far: 3, skirt: 87, flare: 10 },
  { at: 0.22, torso: -60, arm: 168, fore: 162, thigh: 50,  shin: 127, foot: 0,   hair: 112, far: 4, skirt: 80, flare: 25 },
  { at: 0.3,  torso: -60, arm: 62,  fore: 50,  thigh: 80,  shin: 114, foot: 34,  hair: 122, far: 4, skirt: 94, flare: 15 },
  { at: LEAP, torso: -60, arm: -38, fore: -44, thigh: 114, shin: 118, foot: 84,  hair: 128, far: 4, skirt: 118, flare: 8 },
  { at: 0.5,  torso: -30, arm: -52, fore: -40, thigh: 158, shin: 163, foot: 168, hair: 148, far: 7, skirt: 146, flare: 9 },
  { at: 0.64, torso: 2,   arm: -32, fore: -18, thigh: 187, shin: 192, foot: 198, hair: 172, far: 6, skirt: 180, flare: 10 },
  { at: 0.82, torso: 38,  arm: 22,  fore: 27,  thigh: 219, shin: 223, foot: 229, hair: 212, far: 4, skirt: 214, flare: 7 },
  { at: 1,    torso: 66,  arm: 67,  fore: 67,  thigh: 245, shin: 247, foot: 252, hair: 240, far: 3, skirt: 243, flare: 5 },
];
const jumpTracks = Object.fromEntries(Object.keys(jump[0]).filter((key) => key !== 'at')
  .map((key) => [key, jump.map((pose) => [pose.at, pose[key]])]));

export function jumpPose(at, time) {
  const pose = Object.fromEntries(Object.entries(jumpTracks).map(([key, points]) => [key, spline(points, at)]));
  const breath = Math.sin(time * 1.2) * 0.8;
  return {
    torso: pose.torso + breath * 0.3,
    armA: pose.arm + breath, foreA: pose.fore + breath,
    armB: pose.arm + pose.far * 2 + breath, foreB: pose.fore + pose.far * 2 + breath,
    thighA: pose.thigh, shinA: pose.shin, footA: pose.foot,
    thighB: pose.thigh + pose.far, shinB: pose.shin + pose.far * 0.3, footB: pose.foot,
    hair: pose.hair, skirt: pose.skirt, flare: pose.flare, hem: 0.36, water: 0,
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
    thighA: heading + 180 + kick, shinA: heading + 184 + kick * 1.5, footA: heading + 192 + kick * 1.5,
    thighB: heading + 176 - kick, shinB: heading + 180 - kick * 1.5, footB: heading + 188 - kick * 1.5,
    hair: heading + 180, skirt: heading + 180, flare: 9 + Math.sin(time * 2.6) * 2, hem: 0.37, water: 1,
  };
}

// Остановка: держится в воде вертикально, разводя руки. base — угол «вверх»
export function treadPose(base, time) {
  const scull = Math.sin(time * 1.1) * 13;
  const kick = Math.sin(time * 1.3) * 9;
  return {
    torso: base,
    armA: base + 104 + scull, foreA: base + 82 + scull * 1.5,
    armB: base - 104 - scull, foreB: base - 82 - scull * 1.5,
    thighA: base + 172 + kick, shinA: base + 188 + kick, footA: base + 184 + kick,
    thighB: base + 186 - kick, shinB: base + 194 - kick, footB: base + 190 - kick,
    hair: base + 180, skirt: base + 180, flare: 20 + Math.sin(time * 1.1) * 4, hem: 0.35, water: 1,
  };
}

// Поза лотоса, вид спереди
export function lotusPose(time) {
  const breath = Math.sin(time * 0.9) * 1.5;
  return {
    torso: -90,
    armA: 126 + breath, foreA: 112,
    armB: -306 - breath, foreB: -292, // те же 54 и 68: рука опускается коротким путём
    thighA: 168, shinA: 18, footA: 28,
    thighB: 12, shinB: 162, footB: 172,
    hair: 90, skirt: 90, flare: 64, hem: 0.29, water: 1,
  };
}

export function blendPose(a, b, k) {
  const pose = {};
  for (const key of Object.keys(a)) pose[key] = mix(a[key], b[key], k);
  return pose;
}

const move = ([x, y], angle, length) => {
  const rad = (angle * Math.PI) / 180;
  return [x + Math.cos(rad) * length, y + Math.sin(rad) * length];
};

// Таз при ноге, стоящей носком в точке toe: присед и толчок идут от опоры, стопа не скользит
export function plantedHip(pose, toe, size) {
  const ankle = move(toe, pose.footA, -size * 0.07);
  return move(move(ankle, pose.shinA, -size * 0.23), pose.thighA, -size * 0.25);
}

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

// Подол отстаёт от тела (lag, градусы) и колышется: снизу тёмная изнанка, сверху ткань со складками
function drawSkirt(ctx, { hip, waist, s, pose, time, lag }) {
  const layer = (color, length, phase) => {
    const point = (k, reach) => move(hip, pose.skirt + (k - 0.5) * 2 * pose.flare + lag * reach, s * length * reach
      + Math.sin(time * 2 + k * 9 + phase) * s * 0.011 * reach * (0.5 + pose.water));
    const side = (sign) => move(waist, pose.skirt + sign * 90, s * 0.04);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(...side(-1));
    ctx.quadraticCurveTo(...move(hip, pose.skirt - 90 + lag * 0.3, s * 0.064), ...point(0, 1));
    for (let i = 1; i <= 6; i++) ctx.quadraticCurveTo(...point((i - 0.5) / 6, 1.05), ...point(i / 6, 1));
    ctx.quadraticCurveTo(...move(hip, pose.skirt + 90 + lag * 0.3, s * 0.064), ...side(1));
    ctx.closePath();
    ctx.fill();
    return point;
  };
  layer(DRESS_DARK, pose.hem + 0.025, 2);
  const point = layer(DRESS, pose.hem, 0);
  ctx.lineCap = 'round';
  [[0.22, DRESS_DARK], [0.42, DRESS_LIGHT], [0.62, DRESS_DARK], [0.82, DRESS_LIGHT]].forEach(([k, color]) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = s * 0.009;
    ctx.beginPath();
    ctx.moveTo(...point(k, 0.3));
    ctx.quadraticCurveTo(...point(k, 0.65), ...point(k, 0.96));
    ctx.stroke();
  });
}

// size — рост, x и y — положение таза. Возвращает положение головы
export function drawFigure(ctx, { x, y, size: s, pose, time, alpha = 1, outfit = 'dress', lag = 0 }) {
  const { torso, water } = pose;
  const hip = [x, y];
  const waist = move(hip, torso, s * 0.11);
  const chest = move(hip, torso, s * 0.24);
  const neck = move(hip, torso, s * 0.3);
  const head = move(neck, torso, s * 0.085);

  const leg = (thigh, shin, foot, color) => {
    const knee = move(hip, thigh, s * 0.25);
    const ankle = move(knee, shin, s * 0.23);
    limb(ctx, hip, s * 0.052, knee, s * 0.034, color);
    limb(ctx, knee, s * 0.034, ankle, s * 0.018, color);
    limb(ctx, ankle, s * 0.018, move(ankle, foot, s * 0.07), s * 0.009, color);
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
  leg(pose.thighB, pose.shinB, pose.footB, SKIN_FAR);
  leg(pose.thighA, pose.shinA, pose.footA, SKIN);
  if (outfit === 'dress') drawSkirt(ctx, { hip, waist, s, pose, time, lag });

  // Волосы тянутся против движения, в воде плывут
  const back = pose.hair + lag;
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
  limb(ctx, hip, s * 0.056, waist, s * 0.04, outfit === 'dress' ? DRESS : SUIT);
  limb(ctx, waist, s * 0.04, chest, s * 0.053, outfit === 'dress' ? DRESS : SUIT);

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
