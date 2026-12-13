import { useEffect, useRef, useState } from "react";
import { HARFAA_CHANNELS } from "@/lib/harfaa-radio/channels";
import { applyRadioPolicy, getRadioPolicy, refreshRadioPolicy } from "@/lib/harfaa-radio/policy";
import { readRadioClip, saveRadioClip, saveRadioDesk, type RadioDeskPolicy } from "@/lib/radio-desk";

export function OwnerRadioDesk() {
  const [desk, setDesk] = useState<RadioDeskPolicy>(getRadioPolicy);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [pick, setPick] = useState(HARFAA_CHANNELS[0].id);
  const sound = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    void refreshRadioPolicy().then((next) => {
      setDesk(next);
    }).catch(() => setNote("تعذر قراءة الإذاعة."));
  }, []);

  function toggleChannel(id: string) {
    setDesk((current) => {
      const has = current.approved.includes(id);
      return {
        ...current,
        approved: has ? current.approved.filter((item) => item !== id) : [...current.approved, id],
      };
    });
  }

  async function save() {
    setBusy(true);
    setNote("");
    try {
      const saved = await saveRadioDesk({ data: desk });
      const next = { live: saved.live, harfaa: saved.harfaa, approved: saved.approved, clips: saved.clips };
      applyRadioPolicy(next);
      setDesk(next);
      setNote("حُفظ التحكم. المستمعون يتبعون هذا الوضع.");
    } catch {
      setNote("تعذر الحفظ. ادخل لوحة المالك من جديد ثم أعد المحاولة.");
    } finally {
      setBusy(false);
    }
  }

  function move(seconds: number) {
    const el = sound.current;
    if (!el || !Number.isFinite(el.duration)) return;
    el.currentTime = Math.max(0, Math.min(el.duration, el.currentTime + seconds));
  }

  async function preview() {
    const el = sound.current;
    if (!el) return;
    const row = await readRadioClip({ data: { channelId: pick } });
    if (!row.audio) {
      setNote("لا يوجد تسجيل مرفوع لهذه القناة بعد.");
      return;
    }
    const raw = atob(row.audio);
    const bytes = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i += 1) bytes[i] = raw.charCodeAt(i);
    el.src = URL.createObjectURL(new Blob([bytes], { type: row.mime || "audio/mpeg" }));
    await el.play();
  }

  async function upload(file: File) {
    if (file.size > 3_200_000) {
      setNote("التسجيل أكبر من ٣ ميغا.");
      return;
    }
    setBusy(true);
    setNote("");
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      let binary = "";
      for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i]);
      const saved = await saveRadioClip({
        data: { channelId: pick, name: file.name, mime: file.type || "audio/mpeg", audio: btoa(binary) },
      });
      const next = { ...getRadioPolicy(), clips: saved.clips };
      applyRadioPolicy(next);
      setDesk(next);
      setNote("رُفع تسجيل جديد لهذه القناة.");
    } catch {
      setNote("تعذر رفع التسجيل. ادخل اللوحة من جديد أو اختر ملفاً أصغر.");
    } finally {
      setBusy(false);
    }
  }

  async function download() {
    const row = await readRadioClip({ data: { channelId: pick } });
    if (!row.audio) {
      setNote("لا يوجد تسجيل لتنزيله.");
      return;
    }
    const raw = atob(row.audio);
    const bytes = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i += 1) bytes[i] = raw.charCodeAt(i);
    const url = URL.createObjectURL(new Blob([bytes], { type: row.mime || "audio/mpeg" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = row.name || "harfaa-radio";
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <section className="rounded-3xl bg-paper p-4 text-ink ring-1 ring-line">
      <h2 className="text-base font-extrabold">التحكم بالإذاعة</h2>
      <p className="mt-1 text-xs leading-6 text-stone">تشغيل وإيقاف وتقديم ورجوع، ورفع تسجيل جديد يخص مكتبة حرفة الصوتية.</p>
      <audio ref={sound} preload="auto" className="hidden" />
      <div className="mt-3 grid gap-2">
        <DeskSwitch label="الإذاعة الحية" on={desk.live} onClick={() => setDesk({ ...desk, live: !desk.live })} />
        <DeskSwitch label="مكتبة حرفة الصوتية" on={desk.harfaa} onClick={() => setDesk({ ...desk, harfaa: !desk.harfaa })} />
      </div>
      <label className="mt-4 block text-xs font-bold text-stone">
        القناة التي تتحكم بها
        <select value={pick} onChange={(event) => setPick(event.target.value)} className="mt-1 h-12 w-full rounded-2xl bg-white px-3 text-sm font-bold text-ink ring-1 ring-line">
          {HARFAA_CHANNELS.map((channel) => (
            <option key={channel.id} value={channel.id}>{channel.name}</option>
          ))}
        </select>
      </label>
      <div className="mt-3 grid grid-cols-3 gap-2">
        <button type="button" onClick={() => move(-10)} className="h-11 rounded-xl bg-white text-xs font-extrabold ring-1 ring-line">رجوع</button>
        <button type="button" onClick={() => sound.current?.pause()} className="h-11 rounded-xl bg-[#10233d] text-xs font-extrabold text-white">إيقاف</button>
        <button type="button" onClick={() => move(10)} className="h-11 rounded-xl bg-white text-xs font-extrabold ring-1 ring-line">تقديم</button>
      </div>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <button type="button" onClick={() => void preview()} className="h-11 rounded-xl bg-[#146c36] text-xs font-extrabold text-white">تشغيل</button>
        <button type="button" onClick={() => { const el = sound.current; if (!el) return; el.pause(); el.currentTime = 0; }} className="h-11 rounded-xl bg-white text-xs font-extrabold ring-1 ring-line">إيقاف تام</button>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <label className="flex h-11 cursor-pointer items-center justify-center rounded-xl bg-[#f0c014] text-xs font-extrabold text-[#10233d]">
          رفع تسجيل جديد
          <input type="file" accept="audio/*" className="hidden" onChange={(event) => { const file = event.target.files?.[0]; if (file) void upload(file); event.target.value = ""; }} />
        </label>
        <button type="button" onClick={() => void download()} className="h-11 rounded-xl bg-white text-xs font-extrabold ring-1 ring-line">تنزيل التسجيل</button>
      </div>
      <div className="mt-4 grid gap-2">
        {HARFAA_CHANNELS.map((channel) => {
          const on = desk.approved.includes(channel.id);
          const has = desk.clips.includes(channel.id);
          return (
            <button key={channel.id} type="button" onClick={() => toggleChannel(channel.id)} className="flex h-11 items-center justify-between rounded-2xl bg-white px-3 text-sm font-bold ring-1 ring-line">
              <span>{channel.name}{has ? " · فيها تسجيل" : ""}</span>
              <span className={on ? "text-[#146c36]" : "text-stone"}>{on ? "معتمدة" : "موقوفة"}</span>
            </button>
          );
        })}
      </div>
      <button type="button" disabled={busy} onClick={() => void save()} className="mt-4 h-12 w-full rounded-2xl bg-[#10233d] text-sm font-extrabold text-white disabled:opacity-50">
        {busy ? "جارٍ الحفظ" : "حفظ التحكم"}
      </button>
      {note ? <p className="mt-2 text-xs font-bold text-[#146c36]">{note}</p> : null}
    </section>
  );
}

function DeskSwitch({ label, on, onClick }: { label: string; on: boolean; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="flex h-12 items-center justify-between rounded-2xl bg-[#10233d] px-3 text-sm font-extrabold text-white">
      <span>{label}</span>
      <span className={on ? "text-[#f0c014]" : "text-white/50"}>{on ? "تعمل" : "متوقفة"}</span>
    </button>
  );
}
