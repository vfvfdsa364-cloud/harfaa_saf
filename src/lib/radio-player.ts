import { RADIO_STATIONS, type RadioStation } from "@/lib/radio-stations";

export type RadioSnap = {
  stationId: string;
  playing: boolean;
  volume: number;
  bassBoost: boolean;
  stereoWide: boolean;
  amplifierGain: number;
  error: string;
};

const listeners = new Set<() => void>();

let snap: RadioSnap = {
  stationId: RADIO_STATIONS[0].id,
  playing: false,
  volume: 85,
  bassBoost: true,
  stereoWide: true,
  amplifierGain: 1.5,
  error: "",
};

let audio: HTMLAudioElement | null = null;
let ctx: AudioContext | null = null;
let source: MediaElementAudioSourceNode | null = null;
let gain: GainNode | null = null;
let bass: BiquadFilterNode | null = null;
let panner: StereoPannerNode | null = null;
let analyser: AnalyserNode | null = null;
let userStop = false;
let explicitPause = false;
let token = 0;
let lifeWired = false;
let sessionWired = false;
let resumes = 0;

export function subscribeRadio(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getRadio(): RadioSnap {
  return snap;
}

export function radioStation(id = snap.stationId): RadioStation {
  return RADIO_STATIONS.find((station) => station.id === id) ?? RADIO_STATIONS[0];
}

export function radioAnalyser() {
  return analyser;
}

function emit() {
  for (const listener of listeners) listener();
}

function remember() {
  try {
    if (snap.playing) sessionStorage.setItem("harfaa-radio", "on");
    else sessionStorage.removeItem("harfaa-radio");
  } catch {
    /* الجلسة اختيارية */
  }
  if (typeof document !== "undefined") {
    if (snap.playing) document.documentElement.dataset.radio = "on";
    else delete document.documentElement.dataset.radio;
  }
}

function setSnap(partial: Partial<RadioSnap>) {
  snap = { ...snap, ...partial };
  remember();
  syncMediaSession();
  emit();
}

function markPlaybackSession() {
  const nav = navigator as Navigator & { audioSession?: { type: string } };
  try {
    if (nav.audioSession) nav.audioSession.type = "playback";
  } catch {
    /* بعض المتصفحات ترفض نوع الجلسة */
  }
}

function syncMediaSession() {
  const session = navigator.mediaSession;
  if (!session) return;
  const station = radioStation();
  if (!snap.playing) {
    session.playbackState = "none";
    return;
  }
  session.playbackState = "playing";
  if (typeof MediaMetadata === "function") {
    const origin = location.origin;
    session.metadata = new MediaMetadata({
      title: station.name,
      artist: "راديو حرفة",
      album: station.city,
      artwork: [
        { src: `${origin}/icon-192.png?v=mark1`, sizes: "192x192", type: "image/png" },
        { src: `${origin}/icon-512.png?v=mark1`, sizes: "512x512", type: "image/png" },
      ],
    });
  }
  if (sessionWired) return;
  sessionWired = true;
  try {
    session.setActionHandler("play", () => {
      void startRadio(snap.stationId);
    });
    session.setActionHandler("pause", () => {
      explicitPause = true;
      audio?.pause();
      setSnap({ playing: false });
    });
    session.setActionHandler("stop", () => {
      stopRadio();
    });
  } catch {
    /* أزرار القفل اختيارية */
  }
}

let sinkId = "";

export async function setRadioOutput(deviceId: string) {
  sinkId = deviceId;
  const target = ctx as (AudioContext & { setSinkId?: (id: string) => Promise<void> }) | null;
  try {
    if (target?.setSinkId) {
      await target.setSinkId(deviceId);
      return true;
    }
    if (audio && "setSinkId" in audio) {
      await audio.setSinkId(deviceId);
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

function applyDsp() {
  if (audio) audio.volume = Math.min(1, snap.volume / 100);
  if (!ctx) return;
  const at = ctx.currentTime;
  if (gain) gain.gain.setValueAtTime((snap.volume / 100) * snap.amplifierGain, at);
  if (bass) bass.gain.setValueAtTime(snap.bassBoost ? 14 : 0, at);
  if (panner) panner.pan.setValueAtTime(snap.stereoWide ? 0.22 : 0, at);
}

function wireGraph() {
  const el = audio;
  if (!el || source) return;
  const AudioContextClass = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioContextClass) return;
  try {
    ctx = new AudioContextClass();
    source = ctx.createMediaElementSource(el);
    gain = ctx.createGain();
    bass = ctx.createBiquadFilter();
    bass.type = "lowshelf";
    bass.frequency.value = 200;
    analyser = ctx.createAnalyser();
    analyser.fftSize = 64;
    const out = analyser;
    if (ctx.createStereoPanner) {
      panner = ctx.createStereoPanner();
      source.connect(gain);
      gain.connect(bass);
      bass.connect(panner);
      panner.connect(out);
    } else {
      source.connect(gain);
      gain.connect(bass);
      bass.connect(out);
    }
    out.connect(ctx.destination);
    if (sinkId) void setRadioOutput(sinkId);
    ctx.addEventListener("statechange", () => {
      if (ctx?.state === "suspended" && snap.playing && !userStop) void ctx.resume();
    });
    applyDsp();
  } catch {
    try {
      source?.disconnect();
      if (ctx) source?.connect(ctx.destination);
    } catch {
      /* يبقى صوت العنصر إن فشل المخطط */
    }
  }
}

function keepAlive() {
  if (!snap.playing || userStop || !audio || !audio.paused) return;
  if (resumes > 3) return;
  resumes += 1;
  void audio.play().then(() => {
    resumes = 0;
    if (ctx?.state === "suspended") void ctx.resume();
  }).catch(() => {
    if (resumes > 3) setSnap({ playing: false, error: "البث يحتاج ضغطة تشغيل ليكمل." });
  });
}

function wireLife(el: HTMLAudioElement) {
  if (lifeWired) return;
  lifeWired = true;
  el.addEventListener("pause", () => {
    if (userStop || explicitPause) {
      explicitPause = false;
      return;
    }
    const mine = token;
    window.setTimeout(() => {
      if (mine !== token || userStop || explicitPause) return;
      keepAlive();
    }, 280);
  });
  el.addEventListener("error", () => {
    if (!el.error || el.error.code === 1) return;
    setSnap({ playing: false, error: "انقطع البث. جرّب إذاعة أخرى." });
  });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") keepAlive();
    else if (snap.playing) keepAlive();
  });
  window.addEventListener("pagehide", () => {
    /* لا نوقف البث عند مغادرة الصفحة أو قفل الشاشة */
  });
  window.addEventListener("pageshow", () => keepAlive());
}

function ensureAudio() {
  if (audio) return audio;
  const el = document.createElement("audio");
  el.preload = "none";
  el.crossOrigin = "anonymous";
  el.setAttribute("playsinline", "true");
  el.setAttribute("webkit-playsinline", "true");
  el.hidden = true;
  (document.body ?? document.documentElement).appendChild(el);
  audio = el;
  wireLife(el);
  return el;
}

export function startRadio(stationId = snap.stationId) {
  if (typeof window !== "undefined") window.dispatchEvent(new Event("harfaa-studio-play"));
  const station = radioStation(stationId);
  const el = ensureAudio();
  userStop = false;
  explicitPause = false;
  resumes = 0;
  token += 1;
  const mine = token;
  markPlaybackSession();
  if (el.src !== station.url) {
    el.pause();
    el.src = station.url;
  }
  setSnap({ stationId: station.id, error: "" });
  wireGraph();
  if (ctx?.state === "suspended") void ctx.resume();
  applyDsp();
  return el.play().then(() => {
    if (mine !== token) return;
    if (ctx?.state === "suspended") void ctx.resume();
    setSnap({ playing: true, stationId: station.id, error: "" });
  }).catch(() => {
    if (mine !== token) return;
    setSnap({ playing: false, error: "لم يبدأ البث. اضغط مرة أخرى أو اختر إذاعة أخرى." });
  });
}

export function stopRadio() {
  userStop = true;
  explicitPause = true;
  token += 1;
  if (audio) {
    audio.pause();
    audio.removeAttribute("src");
    try {
      audio.load();
    } catch {
      /* تجاهل */
    }
  }
  setSnap({ playing: false, error: "" });
}

export function toggleRadio(stationId = snap.stationId) {
  if (snap.playing && snap.stationId === stationId) {
    stopRadio();
    return Promise.resolve();
  }
  return startRadio(stationId);
}

export function selectRadio(stationId: string) {
  if (snap.playing) return startRadio(stationId);
  setSnap({ stationId, error: "" });
  return Promise.resolve();
}

export function setRadioMix(partial: Partial<Pick<RadioSnap, "volume" | "bassBoost" | "stereoWide" | "amplifierGain">>) {
  setSnap(partial);
  applyDsp();
}
