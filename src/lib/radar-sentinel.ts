/** يُبقي قناة صوت حية ما دام رادار الكابتن يعمل، حتى لا يُسكت الهاتف رنة الطلب عند القفل أو عند فتح تطبيق آخر. */

let wanted = false;
let audio: HTMLAudioElement | null = null;
let alarmUntil = 0;
let alarmTimer = 0;
let wired = false;
let tickUrl = "";
let alarmUrl = "";

export function setRadarSentinelWanted(on: boolean) {
  if (!on) {
    disarmRadarSentinel();
    return;
  }
  void armRadarSentinel();
}

export function radarSentinelWanted() {
  return wanted;
}

function toneWav(parts: Array<{ freq: number; ms: number; gain: number }>, gapMs: number) {
  const rate = 8000;
  const samples: number[] = [];
  for (const part of parts) {
    const count = Math.max(1, Math.floor((rate * part.ms) / 1000));
    for (let i = 0; i < count; i += 1) {
      const edge = Math.min(1, i / 60, (count - i) / 60);
      samples.push(Math.sin((2 * Math.PI * part.freq * i) / rate) * part.gain * edge);
    }
    const gap = Math.floor((rate * gapMs) / 1000);
    for (let i = 0; i < gap; i += 1) samples.push(0);
  }
  const bytes = samples.length * 2;
  const buffer = new ArrayBuffer(44 + bytes);
  const view = new DataView(buffer);
  const mark = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i += 1) view.setUint8(offset + i, text.charCodeAt(i));
  };
  mark(0, "RIFF");
  view.setUint32(4, 36 + bytes, true);
  mark(8, "WAVE");
  mark(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  mark(36, "data");
  view.setUint32(40, bytes, true);
  let offset = 44;
  for (const sample of samples) {
    const clamped = Math.max(-1, Math.min(1, sample));
    view.setInt16(offset, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
    offset += 2;
  }
  const raw = new Uint8Array(buffer);
  let text = "";
  for (let i = 0; i < raw.length; i += 1) text += String.fromCharCode(raw[i]);
  return `data:audio/wav;base64,${btoa(text)}`;
}

function urls() {
  if (!tickUrl) {
    tickUrl = toneWav([{ freq: 196, ms: 90, gain: 0.22 }], 1400);
    alarmUrl = toneWav(
      [
        { freq: 740, ms: 160, gain: 0.95 },
        { freq: 988, ms: 180, gain: 0.95 },
      ],
      70,
    );
  }
  return { tickUrl, alarmUrl };
}

function sessionOn() {
  const nav = navigator as Navigator & { audioSession?: { type: string } };
  try {
    if (nav.audioSession) nav.audioSession.type = "playback";
  } catch {
    /* بعض الأجهزة ترفض نوع الجلسة */
  }
  const session = navigator.mediaSession;
  if (!session) return;
  session.playbackState = "playing";
  if (typeof MediaMetadata === "function") {
    session.metadata = new MediaMetadata({
      title: alarmUntil > Date.now() ? "طلب حرفة جديد" : "رادار حرفة",
      artist: "حرفة",
      album: "تنبيه الكابتن",
    });
  }
}

function ensure() {
  if (audio) return audio;
  const el = document.createElement("audio");
  el.preload = "auto";
  el.loop = true;
  el.setAttribute("playsinline", "true");
  el.hidden = true;
  (document.body ?? document.documentElement).appendChild(el);
  audio = el;
  if (!wired) {
    wired = true;
    document.addEventListener("visibilitychange", () => {
      if (!wanted && alarmUntil <= Date.now()) return;
      if (el.paused) void el.play().catch(() => undefined);
      sessionOn();
    });
  }
  return el;
}

export function armRadarSentinel() {
  if (typeof document === "undefined") return Promise.resolve();
  wanted = true;
  const el = ensure();
  const clip = urls();
  const ringing = alarmUntil > Date.now();
  el.loop = true;
  if (ringing) {
    if (el.src !== clip.alarmUrl) el.src = clip.alarmUrl;
    el.volume = 1;
  } else if (el.src !== clip.tickUrl) {
    el.src = clip.tickUrl;
    el.volume = 0.06;
  }
  sessionOn();
  return el.play().then(() => undefined).catch(() => undefined);
}

export function disarmRadarSentinel() {
  wanted = false;
  if (alarmUntil > Date.now()) return;
  if (!audio) return;
  audio.pause();
  audio.removeAttribute("src");
  try {
    audio.load();
  } catch {
    /* تجاهل */
  }
}

export function blastOrderAlarm(ms: number) {
  if (typeof document === "undefined") return;
  alarmUntil = Date.now() + Math.max(1000, ms);
  if (alarmTimer) window.clearTimeout(alarmTimer);
  alarmTimer = window.setTimeout(() => hushOrderAlarm(), ms);
  if (!wanted && !audio) return;
  const el = ensure();
  const clip = urls();
  el.loop = true;
  el.volume = 1;
  if (el.src !== clip.alarmUrl) el.src = clip.alarmUrl;
  sessionOn();
  void el.play().catch(() => undefined);
  if (typeof navigator !== "undefined" && navigator.vibrate) {
    navigator.vibrate([500, 150, 500, 150, 800, 200, 800]);
  }
}

export function hushOrderAlarm() {
  alarmUntil = 0;
  if (alarmTimer) window.clearTimeout(alarmTimer);
  alarmTimer = 0;
  if (wanted) {
    void armRadarSentinel();
    return;
  }
  disarmRadarSentinel();
}

export function wavLooksPlayable(uri: string) {
  return uri.startsWith("data:audio/wav;base64,") && uri.length > 80;
}

export function sentinelClips() {
  return urls();
}
