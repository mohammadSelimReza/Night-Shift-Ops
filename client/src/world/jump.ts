const LAUNCH_SPEED = 6.5;
const GRAVITY = 20;

/** Vertical jump physics; update() returns the current height above ground. */
export function createJump() {
  let height = 0;
  let velocity = 0;
  return {
    start(): boolean {
      if (height > 0 || velocity !== 0) return false;
      velocity = LAUNCH_SPEED;
      return true;
    },
    update(dt: number): number {
      if (velocity === 0 && height === 0) return 0;
      velocity -= GRAVITY * dt;
      height += velocity * dt;
      if (height <= 0) { height = 0; velocity = 0; }
      return height;
    },
    airborne: () => height > 0 || velocity !== 0,
  };
}
