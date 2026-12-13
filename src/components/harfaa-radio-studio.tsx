import { Radio, Volume2, Bluetooth, Disc, Play, Square, Sliders, Zap } from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { cn } from "@/lib/cn";
import { stopDesk } from "@/lib/harfaa-radio/player";
import { getRadioPolicy, subscribeRadioPolicy } from "@/lib/harfaa-radio/policy";
import { RADIO_STATIONS } from "@/lib/radio-stations";
import { getRadio, radioAnalyser, radioStation, selectRadio, setRadioMix, setRadioOutput, stopRadio, subscribeRadio, toggleRadio } from "@/lib/radio-player";

export function HarfaaRadioStudio() {
  const radio = useSyncExternalStore(subscribeRadio, getRadio, getRadio);
  const policy = useSyncExternalStore(subscribeRadioPolicy, getRadioPolicy, getRadioPolicy);
  const activeStation = radioStation(radio.stationId);

  useEffect(() => {
    stopDesk();
    if (!policy.live) stopRadio();
  }, [policy.live]);
  const [bluetoothConnected, setBluetoothConnected] = useState(false);
  const [btDeviceName, setBtDeviceName] = useState("");
  const [scanningBt, setScanningBt] = useState(false);
  const [btNote, setBtNote] = useState("");

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const animFrameRef = useRef<number | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let active = true;

    const render = () => {
      if (!active) return;
      animFrameRef.current = requestAnimationFrame(render);

      ctx.clearRect(0, 0, canvas.width, canvas.height);

      const analyser = radioAnalyser();
      const bufferLength = analyser ? analyser.frequencyBinCount : 32;
      const dataArray = new Uint8Array(bufferLength);
      if (analyser && radio.playing) {
        analyser.getByteFrequencyData(dataArray);
      } else {
        dataArray.fill(15);
      }

      const barWidth = (canvas.width / bufferLength) * 1.8;
      let x = 0;

      for (let i = 0; i < bufferLength; i++) {
        const barHeight = (dataArray[i] / 255) * canvas.height * 0.9 + 4;
        const grad = ctx.createLinearGradient(0, canvas.height, 0, 0);
        grad.addColorStop(0, "#146c36");
        grad.addColorStop(0.5, "#f0c014");
        grad.addColorStop(1, "#10233d");

        ctx.fillStyle = grad;
        ctx.fillRect(x, canvas.height - barHeight, barWidth - 2, barHeight);

        x += barWidth + 1;
      }
    };

    render();

    return () => {
      active = false;
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
    };
  }, [radio.playing]);

  function nudge(dir: number) {
    const index = RADIO_STATIONS.findIndex((item) => item.id === activeStation.id);
    const next = RADIO_STATIONS[index + dir];
    if (next) void selectRadio(next.id);
  }

  async function handleBluetoothPair() {
    if (bluetoothConnected) {
      setBluetoothConnected(false);
      setBtDeviceName("");
      setBtNote("");
      return;
    }
    setScanningBt(true);
    setBtNote("");
    try {
      const media = navigator.mediaDevices as MediaDevices & {
        selectAudioOutput?: () => Promise<MediaDeviceInfo>;
      };
      if (typeof media?.selectAudioOutput === "function") {
        const picked = await media.selectAudioOutput();
        const live = await setRadioOutput(picked.deviceId);
        setBtDeviceName(picked.label || "جهاز صوت");
        setBluetoothConnected(true);
        setBtNote(live
          ? "الصوت يخرج من هذا الجهاز: سيارة، سماعة، أو أي مخرج يختاره الهاتف."
          : "اختير الجهاز. اربطه من بلوتوث الهاتف إن لم ينتقل الصوت.");
        return;
      }
      const bluetooth = (navigator as Navigator & {
        bluetooth?: {
          requestDevice: (opts: { acceptAllDevices: boolean; optionalServices?: string[] }) => Promise<{
            name?: string;
            gatt?: { connect: () => Promise<{ connected: boolean }> };
            addEventListener: (type: "gattserverdisconnected", listener: () => void, opts?: { once?: boolean }) => void;
          }>;
        };
      }).bluetooth;
      if (!bluetooth?.requestDevice) {
        setBtNote("هذا المتصفح لا يفتح البلوتوث. اربط الجهاز من إعدادات الهاتف ثم أعد المحاولة من كروم.");
        return;
      }
      const device = await bluetooth.requestDevice({
        acceptAllDevices: true,
        optionalServices: ["battery_service", "device_information", "generic_access"],
      });
      if (!device.gatt) throw new Error("no-gatt");
      await device.gatt.connect();
      device.addEventListener("gattserverdisconnected", () => {
        setBluetoothConnected(false);
        setBtDeviceName("");
        setBtNote("انقطع الجهاز.");
      }, { once: true });
      setBtDeviceName(device.name || "جهاز بلوتوث");
      setBluetoothConnected(true);
      setBtNote("تم الربط بأي جهاز اخترته، وليس بالسيارة وحدها.");
    } catch (error) {
      const name = error instanceof DOMException ? error.name : "";
      if (name === "NotFoundError" || name === "AbortError") return;
      setBluetoothConnected(false);
      setBtNote("لم يتم الاتصال. اختر أي جهاز من القائمة، أو اربطه أولاً من بلوتوث الهاتف.");
    } finally {
      setScanningBt(false);
    }
  }

  const nowName = activeStation.name;
  const nowOn = radio.playing;

  return (
    <details className="group rounded-2xl bg-paper text-ink ring-1 ring-line" dir="rtl">
      <summary className="flex h-10 cursor-pointer list-none items-center gap-2 px-3 [&::-webkit-details-marker]:hidden">
        <Radio className="size-4 shrink-0" />
        <span className="min-w-0 flex-1 truncate text-sm font-bold">{nowName}</span>
        <span className="text-[11px] text-stone">{nowOn ? "يبث" : "راديو"}</span>
        <span className="text-xs text-stone transition group-open:rotate-180">▾</span>
      </summary>
      <div className="border-t border-line p-3">
    <div className="rounded-2xl bg-white" dir="rtl">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex size-11 items-center justify-center rounded-2xl bg-[#10233d] text-white shadow-sm">
            <Radio className="size-6 text-[#f0c014]" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-[#10233d]">الراديو</h2>
            <p className="text-xs text-stone">{policy.live ? "يبقى البث شغّالاً وأنت تتصفح حرفة أو الهاتف أو اللابتوب، ولا ينقطع إلا بالإطفاء." : "المالك أوقف الإذاعة من لوحة التحكم."}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void handleBluetoothPair()}
          className={cn(
            "flex h-11 items-center gap-2 rounded-2xl px-3.5 text-xs font-bold transition-all shadow-xs",
            bluetoothConnected ? "bg-[#146c36] text-white" : "bg-[#f3f6fa] text-[#10233d] ring-1 ring-line"
          )}
        >
          <Bluetooth className={cn("size-4", bluetoothConnected && "animate-pulse")} />
          <span>{scanningBt ? "جاري البحث..." : bluetoothConnected ? btDeviceName : "ربط أي جهاز"}</span>
        </button>
      </div>

      {bluetoothConnected && (
        <div className="mt-3 flex items-center gap-2 rounded-xl bg-[#e8f7ee] px-3.5 py-2.5 text-xs font-bold text-[#146c36] ring-1 ring-[#146c36]/30">
          <Bluetooth className="size-4 shrink-0" />
          <span>{btNote || `متصل بـ ${btDeviceName}`}</span>
        </div>
      )}
      {!bluetoothConnected && btNote ? <p className="mt-3 text-xs font-bold text-[#9f1d1d]">{btNote}</p> : null}

      <div className="mt-4 overflow-hidden rounded-2xl bg-gradient-to-br from-[#10233d] to-[#1a385c] p-4 text-white shadow-md">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#f0c014] px-3 py-1 text-[11px] font-extrabold text-[#1c1712]">
            <Disc className={cn("size-3.5", radio.playing && "animate-spin")} />
            {radio.playing ? "يبث حتى مع خروجك" : "متوقف"}
          </span>
          <span className="font-mono text-xs text-white/70">{activeStation.freq}</span>
        </div>

        <div className="mt-3 flex items-center justify-between gap-3">
          <div>
            <p className="text-lg font-black">{activeStation.name}</p>
            <p className="text-xs text-white/70">{activeStation.city}</p>
          </div>
          <button
            type="button"
            onClick={() => void toggleRadio(activeStation.id)}
            disabled={!policy.live}
            className="flex size-12 items-center justify-center rounded-2xl bg-[#f0c014] text-[#1c1712] shadow-md transition-transform active:scale-95 disabled:opacity-40"
            aria-label={radio.playing ? "إطفاء الراديو" : "تشغيل الراديو"}
          >
            {radio.playing ? <Square className="size-5 fill-current" /> : <Play className="size-5 fill-current ms-0.5" />}
          </button>
        </div>
        {radio.error ? <p className="mt-2 text-xs font-bold text-[#f0c014]">{radio.error}</p> : null}

        <div className="mt-3.5 rounded-xl bg-black/30 p-2 ring-1 ring-white/10">
          <div className="flex items-center justify-between mb-1 px-1">
            <span className="text-[10px] font-bold text-white/60">محلل طيف الترددات الصوتي</span>
            <span className="text-[10px] font-mono text-[#f0c014]">HD Stereo</span>
          </div>
          <canvas ref={canvasRef} width={320} height={48} className="w-full h-12 rounded-lg" />
        </div>
      </div>

      <div className="mt-4">
        <label className="block text-xs font-bold text-stone">
          اختر الإذاعة
          <select
            value={activeStation.id}
            onChange={(event) => void selectRadio(event.target.value)}
            className="mt-1 h-12 w-full rounded-2xl bg-white px-3 text-sm font-bold text-[#10233d] ring-1 ring-[#10233d]/10"
          >
            {RADIO_STATIONS.map((station) => (
              <option key={station.id} value={station.id}>
                {station.name} · {station.city}
              </option>
            ))}
          </select>
        </label>
        <div className="mt-2 grid grid-cols-3 gap-2">
          <button type="button" onClick={() => nudge(-1)} className="h-10 rounded-xl bg-[#f3f6fa] text-xs font-extrabold text-[#10233d] ring-1 ring-line">رجوع</button>
          <button type="button" onClick={() => stopRadio()} className="h-10 rounded-xl bg-[#10233d] text-xs font-extrabold text-white">إيقاف</button>
          <button type="button" onClick={() => nudge(1)} className="h-10 rounded-xl bg-[#f3f6fa] text-xs font-extrabold text-[#10233d] ring-1 ring-line">تقديم</button>
        </div>
        <p className="mt-2 text-[11px] leading-5 text-stone">يبقى البث شغّالاً حتى تطفئه من هنا.</p>
        {radio.playing ? (
          <button type="button" onClick={() => stopRadio()} className="mt-2 h-10 rounded-xl bg-[#10233d] px-4 text-xs font-bold text-white">
            إطفاء نهائي
          </button>
        ) : null}
      </div>

      <div className="mt-4 rounded-2xl bg-white p-4 ring-1 ring-line shadow-xs">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-2 text-xs font-extrabold text-[#10233d]">
            <Sliders className="size-4 text-[#146c36]" />
            <span>مضخم الصوت ومؤثرات الستريو الرقمية (DSP)</span>
          </span>
          <span className="font-mono text-xs font-bold text-[#146c36]">{radio.volume}%</span>
        </div>

        <div className="mt-3 flex items-center gap-3">
          <Volume2 className="size-4 text-stone shrink-0" />
          <input
            type="range"
            min="0"
            max="100"
            value={radio.volume}
            onChange={(e) => setRadioMix({ volume: Number(e.target.value) })}
            className="h-2 w-full cursor-pointer accent-[#146c36]"
          />
        </div>

        <div className="mt-3 flex items-center gap-3">
          <Zap className="size-4 text-[#f0c014] shrink-0" />
          <div className="flex-1">
            <div className="flex justify-between text-[11px] font-bold text-stone mb-1">
              <span>قوة مضخم الصوت (Gain Amplifier)</span>
              <span className="font-mono text-[#146c36]">{radio.amplifierGain.toFixed(1)}x</span>
            </div>
            <input
              type="range"
              min="1.0"
              max="3.0"
              step="0.1"
              value={radio.amplifierGain}
              onChange={(e) => setRadioMix({ amplifierGain: Number(e.target.value) })}
              className="h-2 w-full cursor-pointer accent-[#10233d]"
            />
          </div>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setRadioMix({ bassBoost: !radio.bassBoost })}
            className={cn("h-10 rounded-xl text-xs font-bold transition-all", radio.bassBoost ? "bg-[#10233d] text-white shadow-xs" : "bg-[#f3f6fa] text-stone ring-1 ring-line")}
          >
            {radio.bassBoost ? "مضخم البيس (Mega Bass) مفعل ✓" : "تفعيل مضخم البيس"}
          </button>
          <button
            type="button"
            onClick={() => setRadioMix({ stereoWide: !radio.stereoWide })}
            className={cn("h-10 rounded-xl text-xs font-bold transition-all", radio.stereoWide ? "bg-[#146c36] text-white shadow-xs" : "bg-[#f3f6fa] text-stone ring-1 ring-line")}
          >
            {radio.stereoWide ? "توزيع ستريو مفعل ✓" : "تفعيل توزيع ستريو"}
          </button>
        </div>
      </div>
    </div>
      </div>
    </details>
  );
}
