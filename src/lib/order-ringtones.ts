export type RingHit = { f: number; at: number; peak: number; dur: number };

/** أربع بصمات مختلفة عمداً: صاعدة دافئة، أجراس حادة، نسيم بطيء، نبض متقطع. */
const PATTERNS: Record<string, RingHit[]> = {
  "warm-chime": [
    { f: 523.25, at: 0, peak: 0.22, dur: 0.36 },
    { f: 659.25, at: 0.12, peak: 0.24, dur: 0.42 },
    { f: 783.99, at: 0.24, peak: 0.26, dur: 0.5 },
    { f: 1046.5, at: 0.38, peak: 0.28, dur: 0.72 },
  ],
  "workshop-bells": [
    { f: 988, at: 0, peak: 0.3, dur: 0.14 },
    { f: 1318.5, at: 0.18, peak: 0.26, dur: 0.16 },
    { f: 988, at: 0.46, peak: 0.28, dur: 0.14 },
    { f: 1568, at: 0.64, peak: 0.24, dur: 0.32 },
  ],
  "baghdad-breeze": [
    { f: 349.23, at: 0, peak: 0.2, dur: 0.62 },
    { f: 440, at: 0.36, peak: 0.18, dur: 0.55 },
    { f: 392, at: 0.72, peak: 0.2, dur: 0.5 },
    { f: 523.25, at: 1.05, peak: 0.22, dur: 0.7 },
  ],
  "craft-pulse": [
    { f: 494, at: 0, peak: 0.32, dur: 0.09 },
    { f: 494, at: 0.14, peak: 0.26, dur: 0.09 },
    { f: 494, at: 0.28, peak: 0.22, dur: 0.09 },
    { f: 740, at: 0.46, peak: 0.28, dur: 0.22 },
    { f: 988, at: 0.68, peak: 0.24, dur: 0.36 },
  ],
};

const VIBES: Record<string, number[]> = {
  "warm-chime": [90, 50, 90, 50, 180],
  "workshop-bells": [35, 25, 35, 90, 35, 25, 80],
  "baghdad-breeze": [160, 70, 200],
  "craft-pulse": [40, 30, 40, 30, 40, 30, 140],
};

export const ORDER_RINGTONE_IDS = Object.keys(PATTERNS);

export function ringtoneHits(id: string | null | undefined, isSubOrder = false): RingHit[] {
  const key = id && PATTERNS[id] ? id : "warm-chime";
  const hits = PATTERNS[key]!;
  if (!isSubOrder) return hits.map((hit) => ({ ...hit }));
  return hits.map((hit) => ({
    f: Math.round(hit.f * 1.18921),
    at: Math.round(hit.at * 0.82 * 1000) / 1000,
    peak: hit.peak,
    dur: Math.round(hit.dur * 0.82 * 1000) / 1000,
  }));
}

export function ringtoneVibe(id: string | null | undefined, isSubOrder = false): number[] {
  const key = id && VIBES[id] ? id : "warm-chime";
  const vibe = VIBES[key]!;
  return isSubOrder ? [...vibe, 40, 120] : [...vibe];
}
