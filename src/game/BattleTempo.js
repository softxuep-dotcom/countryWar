// 档位和倍率分开，二档沿用原来的单步速度。快档分两步推进，避免跳过遭遇战。
export const SPEED_RATES = [0.5, 1, 2];
export const DEFAULT_SPEED = 2;

export function advanceBattle(world, ais, dt, gear) {
  const rate = SPEED_RATES[gear - 1];
  const steps = Math.ceil(rate);
  const step = dt * rate / steps;
  for (let i = 0; i < steps && !world.result; i++) {
    world.update(step);
    if (world.result) break;
    for (const ai of ais) ai.update(step);
  }
}
