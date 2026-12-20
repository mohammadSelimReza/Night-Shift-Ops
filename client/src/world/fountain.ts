export const GRAVITY = 9.81;

/** Fountain dimensions in metres; the fountain stands on the ground at the origin. */
export const FOUNTAIN = {
  radius: 2.865,
  basin: { waterY: 0.6, waterR: 2.16, floorY: 0.14, rimY: 0.762 },
  pedestal: { r: 0.625, topY: 0.795 },
  bowl: { waterY: 2.7, waterR: 1.065, floorY: 2.6, rimR: 1.26 },
  stream: { count: 8, r: 1.36, y: 2.715, speed: 0.75, angle: 0.08 },
  jet: { y: 3.33, speed: 2.2, minAngle: 1.22, maxAngle: 1.4 },
} as const;

/** Ballistic arc: horizontal distance `x` from the spout and absolute height `y` after `t` seconds. */
export function sprayPoint(t: number, speed: number, angle: number, height: number): { x: number; y: number } {
  return {
    x: speed * Math.cos(angle) * t,
    y: height + speed * Math.sin(angle) * t - 0.5 * GRAVITY * t * t,
  };
}

/** When an arc launched at `height` falls back through `targetY`; NaN if it never gets that high. */
export function sprayLandingTime(speed: number, angle: number, height: number, targetY: number): number {
  const vy = speed * Math.sin(angle);
  const disc = vy * vy + 2 * GRAVITY * (height - targetY);
  return disc < 0 ? NaN : (vy + Math.sqrt(disc)) / GRAVITY;
}
