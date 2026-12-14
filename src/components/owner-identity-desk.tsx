import { useCallback, useEffect, useState } from "react";
import { when } from "@/components/owner-desk";
import {
  downloadDossier,
  exportJudicialFile,
  listIdentityDesk,
} from "@/lib/identity-desk";

type DeskFilter = "all" | "active" | "soon" | "expired";

const FILTERS: Array<{ id: DeskFilter; label: string }> = [
  { id: "all", label: "الكل" },
  { id: "active", label: "سارية" },
  { id: "soon", label: "تنتهي قريباً" },
  { id: "expired", label: "منتهية" },
];

function savePdf(filename: string, pdf: string) {
  const bytes = Uint8Array.from(atob(pdf), (char) => char.charCodeAt(0));
  const url = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export function OwnerIdentityDesk() {
  const [filter, setFilter] = useState<DeskFilter>("all");
  const [rows, setRows] = useState<Array<{ phone: string; role: string; name: string; userCode: string; fileState: string; expiresAt: number }>>([]);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState("");
  const [courtPhone, setCourtPhone] = useState("");
  const [orderNo, setOrderNo] = useState("");
  const [orderDate, setOrderDate] = useState("");
  const [court, setCourt] = useState("");
  const [requester, setRequester] = useState("");
  const [officer, setOfficer] = useState("");

  const load = useCallback(async () => {
    try {
      const data = await listIdentityDesk({ data: { filter } });
      setRows((data.rows ?? []).map((r: any) => ({ ...r, userCode: r.publicCode || r.userCode })));
    } catch {
      /* جلسة المالك لم تُفتح بعد */
    }
  }, [filter]);

  useEffect(() => {
    void load();
  }, [load]);

  async function pdf(phone: string) {
    setBusy(phone);
    setNote("");
    try {
      const data = await downloadDossier({ data: { phone } });
      savePdf(data.filename, data.pdf);
      setNote("نُزّل الملف بنجاح.");
    } catch (reason) {
      setNote(reason instanceof Error ? reason.message : "تعذر تنزيل الملف.");
    } finally {
      setBusy("");
    }
  }

  async function judicial() {
    setBusy("court");
    setNote("");
    try {
      const data = await exportJudicialFile({
        data: { phone: courtPhone, orderNo, orderDate, court, requester, officer },
      });
      savePdf(data.filename, data.pdf);
      setNote(`حُفظ التصدير ${data.id} في سجل فريق حرفة.`);
    } catch (reason) {
      setNote(reason instanceof Error ? reason.message : "تعذر التصدير.");
    } finally {
      setBusy("");
    }
  }

  return (
    <section className="rounded-3xl bg-paper p-4 text-ink ring-1 ring-line">
      <h2 className="text-sm font-bold">ملفات الهوية والرموز التعريفية</h2>
      <p className="mt-1 text-xs leading-5 text-stone">الرمز التعريفي الفريد لكل مستخدم يضمن السرية والتوثيق المعتمد.</p>
      <label className="mt-3 block text-xs font-bold text-stone">
        حالة الملفات
        <select
          value={filter}
          onChange={(event) => setFilter(event.target.value as DeskFilter)}
          className="mt-1 h-12 w-full rounded-2xl bg-[#f7f5f0] px-3 text-sm font-bold text-[#10233d] outline-none ring-1 ring-[#10233d]/10"
        >
          {FILTERS.map((item) => (
            <option key={item.id} value={item.id}>{item.label}</option>
          ))}
        </select>
      </label>
      <div className="mt-3 grid gap-2">
        {rows.length === 0 && <p className="text-xs text-stone">لا توجد ملفات في هذه التصفية.</p>}
        {rows.map((row) => (
          <article key={row.phone} className="rounded-2xl bg-sand/40 p-3 text-xs ring-1 ring-line">
            <p className="font-bold">{row.name || "بدون اسم"} · {row.role === "captain" ? "كابتن" : "زبون"}</p>
            <p dir="ltr" className="mt-1 font-bold">{row.userCode} · {row.phone}</p>
            <p className="mt-1 text-stone">{row.fileState === "active" ? "سارية" : row.fileState === "soon" ? "تنتهي قريباً" : row.fileState === "expired" ? "منتهية" : "بلا تاريخ"}{row.expiresAt ? ` · ${when(row.expiresAt)}` : ""}</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <button type="button" disabled={busy === row.phone} onClick={() => void pdf(row.phone)} className="h-8 rounded-lg bg-white px-2 font-bold ring-1 ring-line">تحميل ملف PDF</button>
            </div>
          </article>
        ))}
      </div>
      <div className="mt-3 grid gap-2 rounded-2xl bg-sand/30 p-3 text-xs">
        <p className="font-bold">تصدير ملف رسمي بطلب قضائي</p>
        <input value={courtPhone} onChange={(e) => setCourtPhone(e.target.value)} placeholder="هاتف صاحب الملف" className="h-10 rounded-xl bg-white px-3 ring-1 ring-line" dir="ltr" />
        <input value={orderNo} onChange={(e) => setOrderNo(e.target.value)} placeholder="رقم أمر القاضي" className="h-10 rounded-xl bg-white px-3 ring-1 ring-line" />
        <input value={orderDate} onChange={(e) => setOrderDate(e.target.value)} placeholder="تاريخ الأمر" className="h-10 rounded-xl bg-white px-3 ring-1 ring-line" />
        <input value={court} onChange={(e) => setCourt(e.target.value)} placeholder="اسم المحكمة" className="h-10 rounded-xl bg-white px-3 ring-1 ring-line" />
        <input value={requester} onChange={(e) => setRequester(e.target.value)} placeholder="الجهة الطالبة" className="h-10 rounded-xl bg-white px-3 ring-1 ring-line" />
        <input value={officer} onChange={(e) => setOfficer(e.target.value)} placeholder="اسم موظف حرفة المسؤول" className="h-10 rounded-xl bg-white px-3 ring-1 ring-line" />
        <button type="button" disabled={busy === "court"} onClick={() => void judicial()} className="h-10 rounded-xl bg-ink font-bold text-paper">تصدير الملف القضائي</button>
      </div>
      {note && <p className="mt-2 text-xs font-bold">{note}</p>}
    </section>
  );
}
