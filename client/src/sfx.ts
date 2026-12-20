// Tiny synthesized sounds: no audio files to ship. Soft sine tones, low volume.
let ctx: AudioContext | null = null;

function tone(freq: number, start: number, length: number, volume = 0.06) {
  ctx ??= new AudioContext();
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "sine";
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(volume, ctx.currentTime + start);
  gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + start + length);
  osc.connect(gain).connect(ctx.destination);
  osc.start(ctx.currentTime + start);
  osc.stop(ctx.currentTime + start + length);
}

export const sfx = {
  tick: () => { tone(660, 0, 0.12); tone(990, 0.08, 0.18); },
  complete: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.12, 0.4)),
  blip: () => tone(440, 0, 0.06, 0.03),
};
