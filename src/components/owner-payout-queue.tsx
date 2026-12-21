import { useEffect, useState } from "react";
import { iqd } from "@/lib/format";
import { USER_PAYOUT_LABEL, isUserPayoutMethod } from "@/lib/user-payout";
import { decideOwnerPayout, listOwnerPayouts } from "@/lib/user-withdraw";

type Row = Awaited<ReturnType<typeof listOwnerPayouts>>[number];

const STATUS_LABEL: Record<string, string> = {
  PENDING: "بانتظار موافقتك",
  APPROVED: "تم الخصم بعد الموافقة",
  REJECTED: "مرفوض وأُعيد الحجز",
};

export function OwnerPayoutQueue() {
  const [rows, setRows] = useState<Row[]>([]);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState("");

  async function load() {
    const list = await listOwnerPayouts({ data: {} });
    setRows(list);
  }

  useEffect(() => {
    void load().catch((error) => {
      setNote(error instanceof Error ? error.message : "تعذر قراءة طلبات السحب.");
    });
  }, []);

  async function decide(id: string, approve: boolean) {
    if (busy) return;
    setBusy(id);
    setNote("");
    try {
      const result = await decideOwnerPayout({ data: { id, approve } });
      setNote(result.status === "APPROVED" ? "خُصم المبلغ بعد موافقتك. حوّله الآن إلى رقم المحفظة." : "رُفض الطلب. المبلغ المحجوز عاد للرصيد.");
      await load();
    } catch (error) {
      setNote(error instanceof Error ? error.message : "تعذر تنفيذ القرار.");
    } finally {
      setBusy("");
    }
  }

  return (
    <section className="rounded-3xl bg-paper p-4 text-ink ring-1 ring-line">
      <h2 className="text-sm font-bold">طلبات سحب المستخدمين</h2>
      <p className="mt-1 text-xs leading-5 text-stone">الطلب يحجز المبلغ ولا يخصمه. الخصم يتم هنا فقط عند الموافقة، والرفض يحرر الحجز.</p>
      {note && <p className="mt-2 rounded-xl bg-sand/15 px-3 py-2 text-xs font-bold">{note}</p>}
      {rows.length === 0 ? (
        <p className="mt-3 text-xs text-stone">لا توجد طلبات سحب.</p>
      ) : (
        <div className="mt-3 grid gap-2">
          {rows.map((row) => (
            <article key={row.id} className="rounded-2xl bg-white p-3 ring-1 ring-line">
              <p className="text-sm font-bold">{row.role === "customer" ? "زبون" : "كابتن"} · يُحجز {iqd(row.amount)}</p>
              <p className="text-xs font-bold text-[#146c36]">حوّل له {iqd(row.payout)}{row.fee > 0 ? ` · الخصم ${iqd(row.fee)} يبقى لك` : " · بلا خصم"}</p>
              <p dir="ltr" className="text-xs font-bold">{row.phone} → {row.wallet}</p>
              <p className="text-[11px] text-stone">
                {isUserPayoutMethod(row.method) ? USER_PAYOUT_LABEL[row.method] : row.method} · {STATUS_LABEL[row.status] ?? row.status}
              </p>
              {row.status === "PENDING" && (
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <button type="button" disabled={busy === row.id} onClick={() => void decide(row.id, true)} className="h-10 rounded-xl bg-palm text-xs font-bold text-white disabled:opacity-60">موافقة</button>
                  <button type="button" disabled={busy === row.id} onClick={() => void decide(row.id, false)} className="h-10 rounded-xl bg-copper text-xs font-bold text-on-copper disabled:opacity-60">رفض</button>
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
