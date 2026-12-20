export type Quality = "low" | "medium" | "high";

export interface QualitySettings {
  pixelRatio: number;
  shadows: boolean;
  shadowMapSize: number;
  ao: boolean;
  bloom: boolean;
  smaa: boolean;
  maxPointLights: number;
  particleScale: number;
}

export const QUALITY: Record<Quality, QualitySettings> = {
  low: { pixelRatio: 1, shadows: false, shadowMapSize: 512, ao: false, bloom: false, smaa: false, maxPointLights: 6, particleScale: 0.3 },
  medium: { pixelRatio: 1, shadows: true, shadowMapSize: 1024, ao: false, bloom: true, smaa: true, maxPointLights: 12, particleScale: 0.6 },
  high: { pixelRatio: 1.5, shadows: true, shadowMapSize: 2048, ao: true, bloom: true, smaa: true, maxPointLights: 20, particleScale: 1 },
};

const ORDER: Quality[] = ["low", "medium", "high"];
const KEY = "dq.quality";

export const nextQuality = (q: Quality): Quality => ORDER[(ORDER.indexOf(q) + 1) % ORDER.length];

export function loadQuality(): Quality {
  try {
    const q = localStorage.getItem(KEY) as Quality | null;
    return q && ORDER.includes(q) ? q : "high";
  } catch {
    return "high";
  }
}

export function saveQuality(q: Quality): void {
  try { localStorage.setItem(KEY, q); } catch { /* private mode: lasts this visit */ }
}
