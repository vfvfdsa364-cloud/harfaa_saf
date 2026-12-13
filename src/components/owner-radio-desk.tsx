import { useEffect, useState } from "react";
import { HARFAA_CHANNELS } from "@/lib/harfaa-radio/channels";
import { applyRadioPolicy, getRadioPolicy, refreshRadioPolicy } from "@/lib/harfaa-radio/policy";
import { saveRadioDesk, type RadioDeskPolicy } from "@/lib/radio-desk";

export function OwnerRadioDesk() {
  const [desk, setDesk] = useState<RadioDeskPolicy>(getRadioPolicy);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void refreshRadioPolicy().then(setDesk).catch(() => setNote("تعذر قراءة الإذاعة."));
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
      applyRadioPolicy({ live: saved.live, harfaa: saved.harfaa, approved: saved.approved });
      setDesk({ live: saved.live, harfaa: saved.harfaa, approved: saved.approved });
      setNote("حُفظ التحكم. المستمعون يتبعون هذا الوضع.");
    } catch {
      setNote("تعذر الحفظ. ادخل لوحة المالك من جديد ثم أعد المحاولة.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="rounded-3xl bg-paper p-4 text-ink ring-1 ring-line">
      <h2 className="text-base font-extrabold">التحكم بالإذاعة</h2>
      <p className="mt-1 text-xs leading-6 text-stone">الإذاعة الحية وإذاعة حرفة. الاعتماد من هنا فقط، ولا يُبث تسجيل غير موجود.</p>
      <div className="mt-3 grid gap-2">
        <DeskSwitch label="الإذاعة الحية" on={desk.live} onClick={() => setDesk({ ...desk, live: !desk.live })} />
        <DeskSwitch label="إذاعة حرفة" on={desk.harfaa} onClick={() => setDesk({ ...desk, harfaa: !desk.harfaa })} />
      </div>
      <div className="mt-4 grid gap-2">
        {HARFAA_CHANNELS.map((channel) => {
          const on = desk.approved.includes(channel.id);
          return (
            <button key={channel.id} type="button" onClick={() => toggleChannel(channel.id)} className="flex h-11 items-center justify-between rounded-2xl bg-white px-3 text-sm font-bold ring-1 ring-line">
              <span>{channel.name}</span>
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
