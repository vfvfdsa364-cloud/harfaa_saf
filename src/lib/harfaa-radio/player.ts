import { stopRadio } from "@/lib/radio-player";
import { HARFAA_RADIO_ENABLED } from "@/lib/harfaa-radio/flag";
import { channelById, isPlayableChannel, nextReconnectDelay, type HarfaaChannel } from "@/lib/harfaa-radio/channels";
import { getRadioPolicy } from "@/lib/harfaa-radio/policy";
import { readRadioClip } from "@/lib/radio-desk";

export type DeskSnap = {
  channelId: string;
  playing: boolean;
  paused: boolean;
  volume: number;
  error: string;
  reconnecting: boolean;
};

const listeners = new Set<() => void>();
const VOLUME_KEY = "harfaa-desk-volume";

let snap: DeskSnap = {
  channelId: "quran",
  playing: false,
  paused: false,
  volume: 80,
  error: "",
  reconnecting: false,
};

let audio: HTMLAudioElement | null = null;
let wantPlay = false;
let userStop = false;
let token = 0;
let retries = 0;
let retryTimer = 0;
let wired = false;

function readVolume() {
  if (typeof localStorage === "undefined") return 80;
  const raw = Number(localStorage.getItem(VOLUME_KEY));
  if (!Number.isFinite(raw)) return 80;
  return Math.max(0, Math.min(100, Math.round(raw)));
}

export function hydrateDeskVolume() {
  const next = readVolume();
  if (next === snap.volume) return;
  if (audio) audio.volume = next / 100;
  setSnap({ volume: next });
}

export function subscribeDesk(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getDesk(): DeskSnap {
  return snap;
}

function emit() {
  for (const listener of listeners) listener();
}

function setSnap(partial: Partial<DeskSnap>) {
  snap = { ...snap, ...partial };
  emit();
  syncSession();
}

function markSession() {
  const nav = navigator as Navigator & { audioSession?: { type: string } };
  try {
    if (nav.audioSession) nav.audioSession.type = "playback";
  } catch {
    /* بعض الأجهزة ترفض نوع الجلسة */
  }
}

function syncSession() {
  if (typeof navigator === "undefined") return;
  const session = navigator.mediaSession;
  if (!session) return;
  const channel = channelById(snap.channelId);
  if (!snap.playing) {
    session.playbackState = snap.paused ? "paused" : "none";
    return;
  }
  session.playbackState = "playing";
  if (typeof MediaMetadata === "function") {
    session.metadata = new MediaMetadata({
      title: channel.program,
      artist: "مكتبة حرفة الصوتية",
      album: channel.name,
      artwork: [{ src: `${location.origin}/icon-192.png?v=mark1`, sizes: "192x192", type: "image/png" }],
    });
  }
}

function clearRetry() {
  if (retryTimer) window.clearTimeout(retryTimer);
  retryTimer = 0;
}

let deskSink = "";

export async function setDeskOutput(deviceId: string) {
  deskSink = deviceId;
  const el = audio;
  if (!el || !("setSinkId" in el)) return false;
  try {
    await el.setSinkId(deviceId);
    return true;
  } catch {
    return false;
  }
}

function ensureAudio() {
  if (audio) return audio;
  const el = document.createElement("audio");
  el.preload = "none";
  el.setAttribute("playsinline", "true");
  el.hidden = true;
  (document.body ?? document.documentElement).appendChild(el);
  el.volume = snap.volume / 100;
  if (deskSink) void setDeskOutput(deskSink);
  el.addEventListener("playing", () => {
    retries = 0;
    setSnap({ playing: true, paused: false, error: "", reconnecting: false });
  });
  el.addEventListener("pause", () => {
    if (userStop || !wantPlay || el.loop) return;
    const mine = token;
    window.setTimeout(() => {
      if (mine !== token || userStop || !wantPlay || !el.paused) return;
      void el.play().catch(() => undefined);
    }, 300);
  });
  el.addEventListener("ended", () => {
    if (!wantPlay || userStop) return;
    el.currentTime = 0;
    void el.play().catch(() => undefined);
  });
  el.addEventListener("error", () => {
    if (!el.error || el.error.code === 1 || userStop) return;
    scheduleRetry();
  });
  audio = el;
  armLife();
  return el;
}

function scheduleRetry() {
  if (!wantPlay || userStop) return;
  const delay = nextReconnectDelay(retries + 1);
  if (delay == null) {
    wantPlay = false;
    setSnap({ playing: false, paused: false, reconnecting: false, error: "انقطع البث. اضغط تشغيل عندما يعود الاتصال." });
    return;
  }
  retries += 1;
  setSnap({ playing: false, reconnecting: true, error: "انقطع الاتصال. تجري استعادته." });
  clearRetry();
  retryTimer = window.setTimeout(() => {
    if (!wantPlay || userStop) return;
    const channel = channelById(snap.channelId);
    if (!isPlayableChannel(channel) || !audio) return;
    audio.src = channel.streamUrl!;
    void audio.play().catch(() => scheduleRetry());
  }, delay);
}

function armLife() {
  if (wired || typeof window === "undefined") return;
  wired = true;
  window.addEventListener("online", () => {
    if (!wantPlay || userStop) return;
    retries = 0;
    const channel = channelById(snap.channelId);
    if (!audio || !isPlayableChannel(channel)) return;
    setSnap({ reconnecting: true, error: "" });
    void audio.play().catch(() => scheduleRetry());
  });
  window.addEventListener("offline", () => {
    if (!wantPlay) return;
    setSnap({ reconnecting: true, error: "لا يوجد اتصال. سيعود البث عند رجوع الشبكة." });
  });
  document.addEventListener("visibilitychange", () => {
    if (!wantPlay || userStop || !audio) return;
    if (audio.paused) void audio.play().catch(() => undefined);
  });
  window.addEventListener("harfaa-studio-play", () => {
    if (wantPlay || snap.paused) stopDesk();
  });
  const session = navigator.mediaSession;
  if (!session) return;
  try {
    session.setActionHandler("play", () => {
      void startDesk(snap.channelId);
    });
    session.setActionHandler("pause", () => pauseDesk());
    session.setActionHandler("stop", () => stopDesk());
  } catch {
    /* أزرار القفل اختيارية */
  }
}

export function selectDesk(channelId: string): Promise<void> {
  const channel = channelById(channelId);
  if (!HARFAA_RADIO_ENABLED) return Promise.resolve();
  if (wantPlay && isPlayableChannel(channel)) return startDesk(channel.id);
  userStop = true;
  wantPlay = false;
  clearRetry();
  if (audio) {
    audio.pause();
    audio.removeAttribute("src");
    try {
      audio.load();
    } catch {
      /* تجاهل */
    }
  }
  const pending = !isPlayableChannel(channel) && !getRadioPolicy().clips.includes(channel.id);
  setSnap({
    channelId: channel.id,
    playing: false,
    paused: false,
    reconnecting: false,
    error: pending ? "القناة معتمدة، ولا يوجد لها تسجيل صوتي بعد." : "",
  });
  return Promise.resolve();
}

const clipUrls = new Map<string, string>();

function bytesOf(audio: string) {
  const raw = atob(audio);
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

async function sourceFor(channelId: string, streamUrl?: string) {
  if (getRadioPolicy().clips.includes(channelId)) {
    const cached = clipUrls.get(channelId);
    if (cached) return cached;
    const row = await readRadioClip({ data: { channelId } });
    if (row.audio) {
      const url = URL.createObjectURL(new Blob([bytesOf(row.audio)], { type: row.mime || "audio/mpeg" }));
      clipUrls.set(channelId, url);
      return url;
    }
  }
  if (streamUrl && (streamUrl.startsWith("https://") || streamUrl.startsWith("/library/"))) return streamUrl;
}

export function seekDesk(seconds: number) {
  const el = audio;
  if (!el || !Number.isFinite(el.duration) || el.duration === Infinity) return false;
  el.currentTime = Math.max(0, Math.min(el.duration, el.currentTime + seconds));
  return true;
}

export function canSeekDesk() {
  const el = audio;
  return Boolean(el && Number.isFinite(el.duration) && el.duration !== Infinity && el.duration > 0);
}
export function startDesk(channelId = snap.channelId): Promise<void> {
  if (!HARFAA_RADIO_ENABLED) return Promise.resolve();
  const channel = channelById(channelId);
  const clip = getRadioPolicy().clips.includes(channel.id);
  if (!clip && !isPlayableChannel(channel)) return selectDesk(channel.id);
  const el = ensureAudio();
  userStop = false;
  wantPlay = true;
  token += 1;
  const mine = token;
  retries = 0;
  clearRetry();
  markSession();
  try {
    stopRadio();
  } catch {
    /* الاستوديو القديم اختياري */
  }
  setSnap({ channelId: channel.id, error: "", reconnecting: false });
  return sourceFor(channel.id, channel.streamUrl).then((url) => {
    if (mine !== token) return;
    if (!url) {
      setSnap({ playing: false, error: "القناة معتمدة، ولا يوجد لها تسجيل صوتي بعد." });
      return;
    }
    if (el.src !== url) {
      el.pause();
      el.src = url;
    }
    el.loop = url.startsWith("/library/") || url.startsWith("blob:");
    el.volume = snap.volume / 100;
    return el.play().then(() => {
      if (mine !== token) return;
      setSnap({ playing: true, paused: false, channelId: channel.id, error: "", reconnecting: false });
    });
  }).catch(() => {
    if (mine !== token) return;
    wantPlay = false;
    setSnap({ playing: false, paused: false, error: "لم يبدأ البث. اضغط تشغيل مرة أخرى." });
  });
}

export function pauseDesk() {
  if (!audio) return;
  userStop = false;
  wantPlay = false;
  token += 1;
  clearRetry();
  audio.pause();
  setSnap({ playing: false, paused: Boolean(audio.src), reconnecting: false });
}

export function resumeDesk(): Promise<void> {
  if (!snap.paused) return startDesk(snap.channelId);
  return startDesk(snap.channelId);
}

export function stopDesk() {
  userStop = true;
  wantPlay = false;
  token += 1;
  clearRetry();
  retries = 0;
  if (audio) {
    audio.pause();
    audio.removeAttribute("src");
    try {
      audio.load();
    } catch {
      /* تجاهل */
    }
  }
  setSnap({ playing: false, paused: false, reconnecting: false, error: "" });
}

export function setDeskVolume(volume: number) {
  const next = Math.max(0, Math.min(100, Math.round(volume)));
  try {
    localStorage.setItem(VOLUME_KEY, String(next));
  } catch {
    /* مستوى الصوت يبقى في الذاكرة */
  }
  if (audio) audio.volume = next / 100;
  setSnap({ volume: next });
}

export function deskChannel(): HarfaaChannel {
  return channelById(snap.channelId);
}
