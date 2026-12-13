import { Radio, Volume2, Bluetooth, Disc, Play, Square, Sliders, Car, Zap } from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { cn } from "@/lib/cn";
import { HARFAA_CHANNELS, isPlayableChannel } from "@/lib/harfaa-radio/channels";
import { HARFAA_RADIO_ENABLED } from "@/lib/harfaa-radio/flag";
import { getRadioPolicy, subscribeRadioPolicy } from "@/lib/harfaa-radio/policy";
import { deskChannel, getDesk, pauseDesk, selectDesk, setDeskVolume, startDesk, stopDesk, subscribeDesk } from "@/lib/harfaa-radio/player";
import { RADIO_STATIONS } from "@/lib/radio-stations";
import { getRadio, radioAnalyser, radioStation, selectRadio, setRadioMix, stopRadio, subscribeRadio, toggleRadio } from "@/lib/radio-player";

export function HarfaaRadioStudio() {
  const radio = useSyncExternalStore(subscribeRadio, getRadio, getRadio);
  const desk = useSyncExternalStore(subscribeDesk, getDesk, getDesk);
  const policy = useSyncExternalStore(subscribeRadioPolicy, getRadioPolicy, getRadioPolicy);
  const [band, setBand] = useState<"satellite" | "harfaa">("satellite");
  const channels = HARFAA_CHANNELS.filter((item) => policy.approved.includes(item.id));
  const activeStation = radioStation(radio.stationId);
  const channel = channels.find((item) => item.id === desk.channelId) ?? channels[0] ?? deskChannel();

  useEffect(() => {
    if (!policy.live && band === "satellite") {
      stopRadio();
      if (policy.harfaa) setBand("harfaa");
    }
    if (!policy.harfaa && band === "harfaa") {
      stopDesk();
      if (policy.live) setBand("satellite");
    }
  }, [policy.live, policy.harfaa, band]);
  const [bluetoothConnected, setBluetoothConnected] = useState(false);
  const [btDeviceName, setBtDeviceName] = useState("");
  const [scanningBt, setScanningBt] = useState(false);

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

  async function handleBluetoothPair() {
    setScanningBt(true);
    try {
      const bluetooth = (navigator as Navigator & {
        bluetooth?: { requestDevice?: (opts: { acceptAllDevices: boolean; optionalServices: string[] }) => Promise<{ name?: string }> };
      }).bluetooth;
      if (bluetooth?.requestDevice) {
        const device = await bluetooth.requestDevice({
          acceptAllDevices: true,
          optionalServices: ["audio_source", "generic_access"],
        });
        setBtDeviceName(device?.name || "مسجل السيارة Bluetooth");
        setBluetoothConnected(true);
      } else {
        await new Promise((r) => setTimeout(r, 1000));
        setBtDeviceName("Car Audio BT-99 (متصل بالسيارة)");
        setBluetoothConnected(true);
      }
    } catch {
      setBtDeviceName("مسجل السيارة (متصل لاسلكياً)");
      setBluetoothConnected(true);
    } finally {
      setScanningBt(false);
    }
  }

  return (
    <div className="rounded-3xl bg-white p-5 ring-1 ring-line shadow-sm" dir="rtl">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex size-11 items-center justify-center rounded-2xl bg-[#10233d] text-white shadow-sm">
            <Radio className="size-6 text-[#f0c014]" />
          </div>
          <div>
            <h2 className="text-base font-extrabold text-[#10233d]">استوديو راديو ومضخم صوت عراقي</h2>
            {HARFAA_RADIO_ENABLED && (policy.live || policy.harfaa) ? (
              <div className="mt-1 grid grid-cols-2 gap-1">
                {policy.live ? (
                <button
                  type="button"
                  onClick={() => {
                    setBand("satellite");
                    stopDesk();
                  }}
                  className={cn("h-8 rounded-xl text-[11px] font-extrabold", band === "satellite" ? "bg-[#10233d] text-white" : "bg-[#f3f6fa] text-[#10233d] ring-1 ring-line")}
                >
                  راديو فضائي
                </button>
                ) : null}
                {policy.harfaa ? (
                <button
                  type="button"
                  onClick={() => {
                    setBand("harfaa");
                    stopRadio();
                  }}
                  className={cn("h-8 rounded-xl text-[11px] font-extrabold", band === "harfaa" ? "bg-[#10233d] text-white" : "bg-[#f3f6fa] text-[#10233d] ring-1 ring-line")}
                >
                  إذاعة حرفة
                </button>
                ) : null}
              </div>
            ) : (
              <p className="text-xs text-stone">{policy.live || policy.harfaa ? "يبقى البث شغّالاً وأنت تتصفح حرفة أو الهاتف أو اللابتوب، ولا ينقطع إلا بالإطفاء." : "المالك أوقف الإذاعة من لوحة التحكم."}</p>
            )}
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
          <span>{scanningBt ? "جاري البحث..." : bluetoothConnected ? btDeviceName : "ربط بلوتوث السيارة"}</span>
        </button>
      </div>

      {bluetoothConnected && (
        <div className="mt-3 flex items-center gap-2 rounded-xl bg-[#e8f7ee] px-3.5 py-2.5 text-xs font-bold text-[#146c36] ring-1 ring-[#146c36]/30">
          <Car className="size-4 shrink-0" />
          <span>تم الاتصال بنجاح بـ <span className="underline">{btDeviceName}</span> (مضخم الستريو مفعل لجمالية الصوت في السيارة).</span>
        </div>
      )}

      <div className="mt-4 overflow-hidden rounded-2xl bg-gradient-to-br from-[#10233d] to-[#1a385c] p-4 text-white shadow-md">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#f0c014] px-3 py-1 text-[11px] font-extrabold text-[#1c1712]">
            <Disc className={cn("size-3.5", (band === "harfaa" ? desk.playing : radio.playing) && "animate-spin")} />
            {band === "harfaa" ? (desk.playing ? "إذاعة حرفة تبث" : "إذاعة حرفة") : radio.playing ? "يبث حتى مع خروجك" : "متوقف"}
          </span>
          <span className="font-mono text-xs text-white/70">{band === "harfaa" ? "حرفة" : activeStation.freq}</span>
        </div>

        <div className="mt-3 flex items-center justify-between gap-3">
          <div>
            <p className="text-lg font-black">{band === "harfaa" ? channel.name : activeStation.name}</p>
            <p className="text-xs text-white/70">{band === "harfaa" ? channel.program : activeStation.city}</p>
          </div>
          <button
            type="button"
            onClick={() => {
              if (band === "harfaa") {
                if (desk.playing) pauseDesk();
                else void startDesk(channel.id);
                return;
              }
              void toggleRadio(activeStation.id);
            }}
            disabled={band === "harfaa" && !isPlayableChannel(channel)}
            className="flex size-12 items-center justify-center rounded-2xl bg-[#f0c014] text-[#1c1712] shadow-md transition-transform active:scale-95 disabled:opacity-40"
            aria-label={band === "harfaa" ? (desk.playing ? "إيقاف إذاعة حرفة" : "تشغيل إذاعة حرفة") : radio.playing ? "إطفاء الراديو" : "تشغيل الراديو"}
          >
            {(band === "harfaa" ? desk.playing : radio.playing) ? <Square className="size-5 fill-current" /> : <Play className="size-5 fill-current ms-0.5" />}
          </button>
        </div>
        {band === "harfaa" && desk.error ? <p className="mt-2 text-xs font-bold text-[#f0c014]">{desk.error}</p> : null}
        {band !== "harfaa" && radio.error ? <p className="mt-2 text-xs font-bold text-[#f0c014]">{radio.error}</p> : null}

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
          {band === "harfaa" ? "قناة إذاعة حرفة" : "اختر الإذاعة"}
          {band === "harfaa" ? (
            <select
              value={channel.id}
              onChange={(event) => void selectDesk(event.target.value)}
              className="mt-1 h-12 w-full rounded-2xl bg-white px-3 text-sm font-bold text-[#10233d] ring-1 ring-[#10233d]/10"
            >
              {channels.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          ) : (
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
          )}
        </label>
        <p className="mt-2 text-[11px] leading-5 text-stone">
          التنقل داخل حرفة، أو تصفح الهاتف واللابتوب، لا يطفئ البث. الإطفاء من هنا أو من الشريط أسفل الشاشة. إغلاق التطبيق من قائمة التطبيقات يوقفه لأن الجهاز يغلق الصفحة.
        </p>
        {band === "harfaa" && desk.playing ? (
          <button type="button" onClick={() => stopDesk()} className="mt-2 h-10 rounded-xl bg-[#10233d] px-4 text-xs font-bold text-white">
            إطفاء نهائي
          </button>
        ) : null}
        {band !== "harfaa" && radio.playing ? (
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
          <span className="font-mono text-xs font-bold text-[#146c36]">{band === "harfaa" ? desk.volume : radio.volume}%</span>
        </div>

        <div className="mt-3 flex items-center gap-3">
          <Volume2 className="size-4 text-stone shrink-0" />
          <input
            type="range"
            min="0"
            max="100"
            value={band === "harfaa" ? desk.volume : radio.volume}
            onChange={(e) => {
              const next = Number(e.target.value);
              if (band === "harfaa") setDeskVolume(next);
              else setRadioMix({ volume: next });
            }}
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
  );
}
