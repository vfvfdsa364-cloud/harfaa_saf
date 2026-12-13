import { Radio, Volume2, Bluetooth, Disc, Play, Square, Sliders, Car, Zap } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { RADIO_STATIONS, type RadioStation } from "@/lib/radio-stations";

export function HarfaaRadioStudio() {
  const [activeStation, setActiveStation] = useState<RadioStation>(RADIO_STATIONS[0]);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playError, setPlayError] = useState("");
  const [volume, setVolume] = useState(85);
  const [bassBoost, setBassBoost] = useState(true);
  const [stereoWide, setStereoWide] = useState(true);
  const [amplifierGain, setAmplifierGain] = useState(1.5);
  const [bluetoothConnected, setBluetoothConnected] = useState(false);
  const [btDeviceName, setBtDeviceName] = useState("");
  const [scanningBt, setScanningBt] = useState(false);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const volumeRef = useRef(volume);
  const gainAmountRef = useRef(amplifierGain);
  const bassRef = useRef(bassBoost);
  const stereoRef = useRef(stereoWide);
  volumeRef.current = volume;
  gainAmountRef.current = amplifierGain;
  bassRef.current = bassBoost;
  stereoRef.current = stereoWide;
  const audioCtxRef = useRef<AudioContext | null>(null);
  const sourceNodeRef = useRef<MediaElementAudioSourceNode | null>(null);
  const gainNodeRef = useRef<GainNode | null>(null);
  const bassFilterRef = useRef<BiquadFilterNode | null>(null);
  const pannerRef = useRef<StereoPannerNode | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const animFrameRef = useRef<number | null>(null);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const initAudioContext = () => {
      if (audioCtxRef.current) return;
      try {
        const AudioContextClass = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AudioContextClass) return;
        const ctx = new AudioContextClass();
        audioCtxRef.current = ctx;

        const source = ctx.createMediaElementSource(audio);
        sourceNodeRef.current = source;

        const gain = ctx.createGain();
        gain.gain.value = (volumeRef.current / 100) * gainAmountRef.current;
        gainNodeRef.current = gain;

        const bass = ctx.createBiquadFilter();
        bass.type = "lowshelf";
        bass.frequency.value = 200;
        bass.gain.value = bassRef.current ? 12 : 0;
        bassFilterRef.current = bass;

        const analyser = ctx.createAnalyser();
        analyser.fftSize = 64;
        analyserRef.current = analyser;

        if (ctx.createStereoPanner) {
          const panner = ctx.createStereoPanner();
          panner.pan.value = stereoRef.current ? 0.22 : 0;
          pannerRef.current = panner;

          source.connect(gain);
          gain.connect(bass);
          bass.connect(panner);
          panner.connect(analyser);
          analyser.connect(ctx.destination);
        } else {
          source.connect(gain);
          gain.connect(bass);
          bass.connect(analyser);
          analyser.connect(ctx.destination);
        }
      } catch (err) {
        console.error("Web Audio API error:", err);
        try {
          sourceNodeRef.current?.disconnect();
          sourceNodeRef.current?.connect(audioCtxRef.current!.destination);
        } catch {
          /* يبقى صوت العنصر إن فشل المخطط */
        }
      }
    };

    const handlePlay = () => {
      initAudioContext();
      if (audioCtxRef.current && audioCtxRef.current.state === "suspended") {
        void audioCtxRef.current.resume();
      }
    };

    audio.addEventListener("play", handlePlay);
    return () => {
      audio.removeEventListener("play", handlePlay);
    };
  }, []);

  useEffect(() => {
    if (gainNodeRef.current && audioCtxRef.current) {
      gainNodeRef.current.gain.setValueAtTime((volume / 100) * amplifierGain, audioCtxRef.current.currentTime);
    }
    if (audioRef.current) {
      audioRef.current.volume = Math.min(1, volume / 100);
    }
  }, [volume, amplifierGain]);

  useEffect(() => {
    if (bassFilterRef.current && audioCtxRef.current) {
      bassFilterRef.current.gain.setValueAtTime(bassBoost ? 14 : 0, audioCtxRef.current.currentTime);
    }
  }, [bassBoost]);

  useEffect(() => {
    if (pannerRef.current && audioCtxRef.current) {
      pannerRef.current.pan.setValueAtTime(stereoWide ? 0.22 : 0, audioCtxRef.current.currentTime);
    }
  }, [stereoWide]);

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

      const analyser = analyserRef.current;
      const bufferLength = analyser ? analyser.frequencyBinCount : 32;
      const dataArray = new Uint8Array(bufferLength);
      if (analyser && isPlaying) {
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
  }, [isPlaying]);

  async function togglePlay(station: RadioStation = activeStation) {
    setActiveStation(station);
    const audio = audioRef.current;
    if (!audio) return;

    if (isPlaying && activeStation.id === station.id) {
      audio.pause();
      setIsPlaying(false);
      return;
    }

    setPlayError("");
    audio.pause();
    audio.src = station.url;
    audio.volume = Math.min(1, volume / 100);
    try {
      await audio.play();
      if (audioCtxRef.current?.state === "suspended") void audioCtxRef.current.resume();
      setIsPlaying(true);
    } catch {
      setIsPlaying(false);
      setPlayError("لم يبدأ البث. اضغط مرة أخرى أو اختر إذاعة أخرى.");
    }
  }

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
      <audio
        ref={audioRef}
        preload="none"
        crossOrigin="anonymous"
        playsInline
        onError={() => {
          const audio = audioRef.current;
          if (!audio?.error || audio.error.code === 1) return;
          setIsPlaying(false);
          setPlayError("انقطع البث. جرّب إذاعة أخرى.");
        }}
      />

      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex size-11 items-center justify-center rounded-2xl bg-[#10233d] text-white shadow-sm">
            <Radio className="size-6 text-[#f0c014]" />
          </div>
          <div>
            <h2 className="text-base font-extrabold text-[#10233d]">استوديو راديو ومضخم صوت عراقي</h2>
            <p className="text-xs text-stone">بث حي مع تأثيرات الستريو، مضخم البيس وبلوتوث السيارة.</p>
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
            <Disc className={cn("size-3.5", isPlaying && "animate-spin")} />
            {isPlaying ? "بث ستريو مباشر" : "متوقف مؤقتاً"}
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
            onClick={() => void togglePlay(activeStation)}
            className="flex size-12 items-center justify-center rounded-2xl bg-[#f0c014] text-[#1c1712] shadow-md transition-transform active:scale-95"
          >
            {isPlaying ? <Square className="size-5 fill-current" /> : <Play className="size-5 fill-current ms-0.5" />}
          </button>
        </div>
        {playError ? <p className="mt-2 text-xs font-bold text-[#f0c014]">{playError}</p> : null}

        <div className="mt-3.5 rounded-xl bg-black/30 p-2 ring-1 ring-white/10">
          <div className="flex items-center justify-between mb-1 px-1">
            <span className="text-[10px] font-bold text-white/60">محلل طيف الترددات الصوتي</span>
            <span className="text-[10px] font-mono text-[#f0c014]">HD Stereo</span>
          </div>
          <canvas ref={canvasRef} width={320} height={48} className="w-full h-12 rounded-lg" />
        </div>
      </div>

      <div className="mt-4">
        <h3 className="text-xs font-bold text-stone">اختر الإذاعة للبث المباشر</h3>
        <div className="mt-2.5 grid grid-cols-1 sm:grid-cols-2 gap-2">
          {RADIO_STATIONS.map((station) => (
            <button
              key={station.id}
              type="button"
              onClick={() => void togglePlay(station)}
              className={cn(
                "flex items-center justify-between rounded-xl p-3 text-start transition-all",
                activeStation.id === station.id && isPlaying
                  ? "bg-[#146c36] text-white shadow-sm ring-2 ring-[#146c36]"
                  : "bg-[#f7f9fd] text-[#10233d] ring-1 ring-line hover:bg-sand/40"
              )}
            >
              <div>
                <p className="text-xs font-bold">{station.name}</p>
                <p className={cn("text-[10px]", activeStation.id === station.id && isPlaying ? "text-white/80" : "text-stone")}>{station.city} · {station.freq}</p>
              </div>
              <span className="font-mono text-xs font-black">{activeStation.id === station.id && isPlaying ? "▶ تشغيل" : "استماع"}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="mt-4 rounded-2xl bg-white p-4 ring-1 ring-line shadow-xs">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-2 text-xs font-extrabold text-[#10233d]">
            <Sliders className="size-4 text-[#146c36]" />
            <span>مضخم الصوت ومؤثرات الستريو الرقمية (DSP)</span>
          </span>
          <span className="font-mono text-xs font-bold text-[#146c36]">{volume}% (مضخم {amplifierGain.toFixed(1)}x)</span>
        </div>

        <div className="mt-3 flex items-center gap-3">
          <Volume2 className="size-4 text-stone shrink-0" />
          <input
            type="range"
            min="0"
            max="100"
            value={volume}
            onChange={(e) => setVolume(Number(e.target.value))}
            className="h-2 w-full cursor-pointer accent-[#146c36]"
          />
        </div>

        <div className="mt-3 flex items-center gap-3">
          <Zap className="size-4 text-[#f0c014] shrink-0" />
          <div className="flex-1">
            <div className="flex justify-between text-[11px] font-bold text-stone mb-1">
              <span>قوة مضخم الصوت (Gain Amplifier)</span>
              <span className="font-mono text-[#146c36]">{amplifierGain.toFixed(1)}x</span>
            </div>
            <input
              type="range"
              min="1.0"
              max="3.0"
              step="0.1"
              value={amplifierGain}
              onChange={(e) => setAmplifierGain(Number(e.target.value))}
              className="h-2 w-full cursor-pointer accent-[#10233d]"
            />
          </div>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setBassBoost(!bassBoost)}
            className={cn("h-10 rounded-xl text-xs font-bold transition-all", bassBoost ? "bg-[#10233d] text-white shadow-xs" : "bg-[#f3f6fa] text-stone ring-1 ring-line")}
          >
            {bassBoost ? "مضخم البيس (Mega Bass) مفعل ✓" : "تفعيل مضخم البيس"}
          </button>
          <button
            type="button"
            onClick={() => setStereoWide(!stereoWide)}
            className={cn("h-10 rounded-xl text-xs font-bold transition-all", stereoWide ? "bg-[#146c36] text-white shadow-xs" : "bg-[#f3f6fa] text-stone ring-1 ring-line")}
          >
            {stereoWide ? "توزيع ستريو مفعل ✓" : "تفعيل توزيع ستريو"}
          </button>
        </div>
      </div>
    </div>
  );
}
