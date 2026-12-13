import { useEffect, useState } from "react";
import { applyRadioPolicy, getRadioPolicy, refreshRadioPolicy } from "@/lib/harfaa-radio/policy";
import { saveRadioDesk, type RadioDeskPolicy } from "@/lib/radio-desk";

export function OwnerRadioDesk() {
  const [desk, setDesk] = useState<RadioDeskPolicy>(getRadioPolicy);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void refreshRadioPolicy().then((next) => {
      setDesk(next);
    }).catch(() => setNote("تعذر قراءة الإذاعة."));
  }, []);

  async function save(live: boolean) {
    const nextDesk = { ...desk, live, harfaa: false };
    setDesk(nextDesk);
    setBusy(true);
    setNote("");
    try {
      const saved = await saveRadioDesk({ data: nextDesk });
      const next = { live: saved.live, harfaa: false, approved: saved.approved, clips: saved.clips };
      applyRadioPolicy(next);
      setDesk(next);
      setNote(live ? "الراديو الحي يعمل. المكتبة الصوتية متوقفة." : "الراديو متوقف.");
    } catch {
      setNote("تعذر الحفظ. ادخل لوحة المالك من جديد ثم أعد المحاولة.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="rounded-3xl bg-paper p-4 text-ink ring-1 ring-line">
      <h2 className="text-base font-extrabold">التحكم بالراديو</h2>
      <p className="mt-1 text-xs leading-6 text-stone">الراديو الحي فقط. المكتبة الصوتية أُزيلت.</p>
      <button
        type="button"
        disabled={busy}
        onClick={() => void save(!desk.live)}
        className="mt-3 flex h-12 w-full items-center justify-between rounded-2xl bg-[#10233d] px-3 text-sm font-extrabold text-white disabled:opacity-50"
      >
        <span>الإذاعة الحية</span>
        <span className={desk.live ? "text-[#f0c014]" : "text-white/50"}>{desk.live ? "تعمل" : "متوقفة"}</span>
      </button>
      {note ? <p className="mt-2 text-xs font-bold text-[#146c36]">{note}</p> : null}
    </section>
  );
}
