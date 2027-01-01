// Фигура девушки из суставов. Углы в градусах: 0 — вправо, 90 — вниз, -90 — вверх
const SKIN = '#C98E6C';
const SKIN_FAR = '#AE7656';
const SUIT = '#16324E';
const HAIR = '#4A2C20';

// Позы по ходу прокрутки: at — доля сцены
const poses = [
  { at: 0,    torso: -90, arm: 94,  fore: 88,  thigh: 90,  shin: 92,  far: 4 },
  { at: 0.12, torso: -88, arm: 96,  fore: 90,  thigh: 90,  shin: 92,  far: 4 },
  { at: 0.17, torso: -58, arm: 158, fore: 150, thigh: 48,  shin: 124, far: 6 },
  { at: 0.20, torso: -52, arm: -30, fore: -38, thigh: 118, shin: 126, far: 12 },
  { at: 0.26, torso: 2,   arm: 6,   fore: 2,   thigh: 176, shin: 184, far: 8 },
  { at: 0.32, torso: 58,  arm: 62,  fore: 60,  thigh: 236, shin: 240, far: 4 },
  { at: 0.38, torso: 74,  arm: 76,  fore: 75,  thigh: 254, shin: 256, far: 3 },
  { at: 0.50, torso: 62,  arm: 66,  fore: 64,  thigh: 236, shin: 246, far: 12 },
  { at: 0.64, torso: 36,  arm: 120, fore: 150, thigh: 206, shin: 226, far: 18 },
  { at: 0.80, torso: 20,  arm: 34,  fore: 20,  thigh: 196, shin: 214, far: 20 },
  { at: 1,    torso: 14,  arm: 24,  fore: 10,  thigh: 190, shin: 208, far: 20 },
];

const ease = (t) => t * t * (3 - 2 * t);

export function track(points, p) {
  const next = points.findIndex(([at]) => at >= p);
  if (next === 0) return points[0][1];
  if (next === -1) return points.at(-1)[1];
  const [a, from] = points[next - 1];
  const [b, to] = points[next];
  return from + (to - from) * ease((p - a) / (b - a));
}

const joints = ['torso', 'arm', 'fore', 'thigh', 'shin', 'far'];
const tracks = Object.fromEntries(joints.map((key) => [key, poses.map((pose) => [pose.at, pose[key]])]));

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

// size — рост, x и y — положение таза
export function drawFigure(ctx, { x, y, size: s, p, time }) {
  const pose = Object.fromEntries(joints.map((key) => [key, track(tracks[key], p)]));
  const swim = Math.min(1, Math.max(0, (p - 0.42) / 0.12));
  const kick = Math.sin(time * 2.4) * 9 * swim;
  const sway = Math.sin(time * 1.2) * (swim ? 5 * swim : 0.8);

  const hip = [x, y];
  const torso = pose.torso + sway * 0.4;
  const waist = move(hip, torso, s * 0.11);
  const chest = move(hip, torso, s * 0.24);
  const neck = move(hip, torso, s * 0.3);
  const head = move(neck, torso + (p < 0.16 ? 4 : -8 * swim), s * 0.085);

  const leg = (thighAngle, shinAngle, color) => {
    const knee = move(hip, thighAngle, s * 0.25);
    const ankle = move(knee, shinAngle, s * 0.23);
    const isStanding = p < 0.19;
    limb(ctx, hip, s * 0.052, knee, s * 0.033, color);
    limb(ctx, knee, s * 0.033, ankle, s * 0.017, color);
    limb(ctx, ankle, s * 0.018, move(ankle, isStanding ? 8 : shinAngle + 14, s * 0.07), s * 0.009, color);
  };
  const arm = (upper, fore, color) => {
    const elbow = move(chest, upper, s * 0.155);
    const wrist = move(elbow, fore, s * 0.145);
    limb(ctx, chest, s * 0.027, elbow, s * 0.019, color);
    limb(ctx, elbow, s * 0.019, wrist, s * 0.012, color);
    limb(ctx, wrist, s * 0.014, move(wrist, fore, s * 0.045), s * 0.006, color);
  };

  arm(pose.arm + pose.far + sway, pose.fore + pose.far + sway, SKIN_FAR);
  leg(pose.thigh + pose.far - kick, pose.shin + pose.far - kick * 1.5, SKIN_FAR);
  leg(pose.thigh + kick, pose.shin + kick * 1.5, SKIN);

  // Волосы тянутся против движения, в воде плывут
  const back = p < 0.18 ? 100 : torso + 180;
  const hairLength = s * (0.16 + 0.1 * swim);
  const tip = move(head, back + Math.sin(time * 1.6) * (4 + 14 * swim), hairLength);
  const bend = move(head, back + 26 + Math.sin(time * 1.6 + 1) * 10 * swim, hairLength * 0.6);
  ctx.strokeStyle = HAIR;
  ctx.lineCap = 'round';
  for (const [width, spread] of [[0.06, 0], [0.04, 0.03], [0.025, -0.035]]) {
    ctx.lineWidth = s * width;
    ctx.beginPath();
    ctx.moveTo(...head);
    ctx.quadraticCurveTo(bend[0], bend[1], tip[0] + s * spread, tip[1] + s * spread * (1 + swim));
    ctx.stroke();
  }

  limb(ctx, chest, s * 0.026, head, s * 0.024, SKIN);
  limb(ctx, hip, s * 0.056, waist, s * 0.04, SUIT);
  limb(ctx, waist, s * 0.04, chest, s * 0.053, SUIT);

  ctx.fillStyle = SKIN;
  ctx.beginPath();
  ctx.arc(...head, s * 0.05, 0, Math.PI * 2);
  ctx.fill();
  const crown = move(head, torso - 50, s * 0.014);
  ctx.fillStyle = HAIR;
  ctx.beginPath();
  ctx.arc(...crown, s * 0.053, ((torso - 165) * Math.PI) / 180, ((torso + 40) * Math.PI) / 180);
  ctx.fill();

  arm(pose.arm + sway, pose.fore + sway, SKIN);
}
