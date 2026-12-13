import { Link } from "@tanstack/react-router";
import { Bluetooth, Pause, Play, Radio, Square, Volume2 } from "lucide-react";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Shell } from "@/components/shell";
import { cn } from "@/lib/cn";
import { HARFAA_CHANNELS, isPlayableChannel, parseFavoriteIds } from "@/lib/harfaa-radio/channels";
import { HARFAA_RADIO_ENABLED, HARFAA_RADIO_SLOGAN } from "@/lib/harfaa-radio/flag";
import { deskChannel, getDesk, hydrateDeskVolume, pauseDesk, resumeDesk, selectDesk, setDeskVolume, startDesk, stopDesk, subscribeDesk } from "@/lib/harfaa-radio/player";

const FAV_KEY = "harfaa-desk-favs";

function readFavs() {
  try {
    return parseFavoriteIds(localStorage.getItem(FAV_KEY));
  } catch {
    return [];
  }
}

export function HarfaaRadioDesk({ embedded = false }: { embedded?: boolean }) {
  const desk = useSyncExternalStore(subscribeDesk, getDesk, getDesk);
  const channel = deskChannel();
  const [favs, setFavs] = useState<string[]>(() => (typeof localStorage === "undefined" ? [] : readFavs()));
  const [btNote, setBtNote] = useState("");
  useEffect(() => {
    hydrateDeskVolume();
  }, []);
  const favorite = favs.includes(channel.id);
  const playable = isPlayableChannel(channel);

  function toggleFav() {
    const next = favorite ? favs.filter((id) => id !== channel.id) : [...favs, channel.id];
    setFavs(next);
    try {
      localStorage.setItem(FAV_KEY, JSON.stringify(next));
    } catch {
      /* المفضلة تبقى في الجلسة */
    }
  }

  async function pairOutput() {
    const bluetooth = (navigator as Navigator & {
      bluetooth?: { requestDevice?: (opts: { acceptAllDevices: boolean; optionalServices: string[] }) => Promise<{ name?: string }> };
    }).bluetooth;
    if (!bluetooth?.requestDevice) {
      setBtNote("الصوت يخرج إلى سماعة الهاتف أو البلوتوث أو مسجل السيارة الذي وصله الجهاز بنفسه.");
      return;
    }
    try {
      const device = await bluetooth.requestDevice({ acceptAllDevices: true, optionalServices: ["battery_service"] });
      setBtNote(device?.name ? `طُلب الاقتران مع ${device.name}. مسار الصوت يبقى من نظام الهاتف.` : "طُلب الاقتران. مسار الصوت يبقى من نظام الهاتف.");
    } catch {
      setBtNote("لم يكتمل الاقتران. إن كانت السماعة أو السيارة متصلة من إعدادات الهاتف فالصوت يصلها.");
    }
  }

  if (!HARFAA_RADIO_ENABLED) {
    const closed = (
      <div>
        <h1 className="text-2xl font-bold text-[#10233d]">مكتبة حرفة الصوتية متوقفة</h1>
        <p className="mt-2 text-sm leading-7 text-stone">أُوقف مفتاح الإذاعة. الطلبات والدفع والحساب لا تتأثر.</p>
      </div>
    );
    return embedded ? closed : <Shell>{closed}</Shell>;
  }

  const body = (
      <div dir="rtl" className="grid gap-4">
        {!embedded ? (
        <div>
          <p className="text-xs font-bold text-[#146c36]">HARFAA RADIO · اختبار داخلي</p>
          <h1 className="mt-1 text-2xl font-bold text-[#10233d]">مكتبة حرفة الصوتية</h1>
          <p className="mt-1 text-sm leading-7 text-stone">{HARFAA_RADIO_SLOGAN}</p>
        </div>
        ) : (
          <div className="flex items-center gap-2.5">
            <div className="flex size-11 items-center justify-center rounded-2xl bg-[#10233d] text-white">
              <Radio className="size-6 text-[#f0c014]" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-[#10233d]">مكتبة حرفة الصوتية</h2>
              <p className="text-xs leading-5 text-stone">{HARFAA_RADIO_SLOGAN}</p>
            </div>
          </div>
        )}

        <section className="overflow-hidden rounded-[1.6rem] bg-[#10233d] p-4 text-white">
          <div className="flex items-start gap-3">
            <div className="flex size-16 shrink-0 items-center justify-center rounded-2xl bg-[#f4efe4] text-lg font-black text-[#10233d]" aria-hidden="true">
              {channel.name.slice(0, 1)}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-bold text-[#f0c014]">{desk.playing ? "يبث الآن" : desk.reconnecting ? "استعادة الاتصال" : "متوقف"}</p>
              <h2 className="truncate text-lg font-black">{channel.name}</h2>
              <p className="truncate text-sm">{channel.program}</p>
              <p className="truncate text-xs text-white/70">{channel.host}{channel.sourceName ? ` · المصدر: ${channel.sourceName}` : ""}</p>
            </div>
          </div>

          <div className="mt-4 flex items-center gap-2">
            {desk.playing ? (
              <button type="button" onClick={() => pauseDesk()} className="flex size-12 items-center justify-center rounded-2xl bg-[#f0c014] text-[#1c1712]" aria-label="إيقاف مؤقت">
                <Pause className="size-5 fill-current" />
              </button>
            ) : (
              <button
                type="button"
                disabled={!playable}
                onClick={() => void (desk.paused ? resumeDesk() : startDesk(channel.id))}
                className="flex size-12 items-center justify-center rounded-2xl bg-[#f0c014] text-[#1c1712] disabled:opacity-40"
                aria-label={desk.paused ? "استئناف" : "تشغيل"}
              >
                <Play className="size-5 fill-current ms-0.5" />
              </button>
            )}
            <button type="button" onClick={() => stopDesk()} className="flex size-12 items-center justify-center rounded-2xl bg-white/10" aria-label="إيقاف">
              <Square className="size-4 fill-current" />
            </button>
            <button type="button" onClick={toggleFav} className={cn("h-12 rounded-2xl px-3 text-xs font-bold", favorite ? "bg-[#146c36]" : "bg-white/10")}>
              {favorite ? "في المفضلة" : "أضف للمفضلة"}
            </button>
          </div>

          <label className="mt-4 flex items-center gap-3 text-xs">
            <Volume2 className="size-4 shrink-0" />
            <input
              type="range"
              min={0}
              max={100}
              value={desk.volume}
              onChange={(event) => setDeskVolume(Number(event.target.value))}
              className="h-2 w-full cursor-pointer accent-[#f0c014]"
              aria-label="مستوى الصوت"
            />
            <span className="w-8 font-mono">{desk.volume}</span>
          </label>
          {desk.error ? <p className="mt-3 text-xs font-bold text-[#f0c014]">{desk.error}</p> : null}
        </section>

        <p className="text-xs leading-6 text-stone">{channel.sourceNote}</p>

        <label className="block text-xs font-bold text-stone">
          القناة
          <select
            value={channel.id}
            onChange={(event) => void selectDesk(event.target.value)}
            className="mt-1 h-12 w-full rounded-2xl bg-white px-3 text-sm font-bold text-[#10233d] ring-1 ring-[#10233d]/10"
          >
            {HARFAA_CHANNELS.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}{isPlayableChannel(item) ? "" : " · بانتظار الاعتماد"}
              </option>
            ))}
          </select>
        </label>

        {favs.length > 0 ? (
          <div className="flex flex-wrap gap-2">
            {favs.map((id) => {
              const item = HARFAA_CHANNELS.find((channel) => channel.id === id);
              if (!item) return null;
              return (
                <button key={id} type="button" onClick={() => void selectDesk(id)} className="h-9 rounded-full bg-white px-3 text-xs font-bold text-[#10233d] ring-1 ring-[#10233d]/10">
                  {item.name}
                </button>
              );
            })}
          </div>
        ) : null}

        <section className="rounded-2xl bg-white p-4 ring-1 ring-[#10233d]/10">
          <h3 className="text-sm font-extrabold text-[#10233d]">البرامج القادمة</h3>
          <ul className="mt-2 grid gap-2">
            {channel.upcoming.map((slot) => (
              <li key={`${slot.at}-${slot.title}`} className="flex items-center justify-between gap-3 text-sm">
                <span className="font-bold">{slot.title}</span>
                <span className="text-xs text-stone">{slot.at}</span>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-[11px] leading-5 text-stone">الجدول للعرض الداخلي. لا ينتقل البث وحده، ولا يبدأ الصوت إلا بضغطك.</p>
        </section>

        <button type="button" onClick={() => void pairOutput()} className="flex h-12 items-center justify-center gap-2 rounded-2xl bg-white text-sm font-bold text-[#10233d] ring-1 ring-[#10233d]/10">
          <Bluetooth className="size-4" />
          سماعة بلوتوث أو السيارة
        </button>
        {btNote ? <p className="text-xs leading-6 text-stone">{btNote}</p> : (
          <p className="text-xs leading-6 text-stone">إن بقي التطبيق مفتوحاً في الخلفية يستمر البث على الأجهزة التي تسمح بذلك، ويخرج إلى السماعة المتصلة.</p>
        )}

        {!embedded ? (
        <Link to="/settings" className="inline-flex items-center gap-2 text-sm font-bold text-[#146c36]">
          <Radio className="size-4" />
          الرجوع إلى الإعدادات
        </Link>
        ) : null}
      </div>
  );

  return embedded ? body : <Shell>{body}</Shell>;
}
