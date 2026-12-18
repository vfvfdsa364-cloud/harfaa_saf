import { useEffect, useRef, useState } from "react";
import {
  ownerApproveDesk,
  ownerAskDeskFix,
  ownerDeskCodes,
  ownerDeskDecisions,
  ownerDropDesk,
  ownerMarkDesk,
  ownerRejectDesk,
} from "@/lib/access";
import { playSuccess } from "@/lib/chime";

type Row = {
  phone: string;
  purpose: "customer" | "captain";
  name: string;
  code: string;
  harfaaCode?: string;
  email?: string;
  address?: string;
  createdAt: number;
  review?: "pending" | "auto";
  fixAsked?: boolean;
};

type DecisionRow = {
  id: number;
  phone: string;
  purpose: "customer" | "captain";
  name: string;
  harfaaCode: string;
  decision: "approved" | "rejected";
  note: string;
  decidedAt: number;
  decidedBy: string;
};

export function DeskCodes() {
  const [rows, setRows] = useState<Row[]>([]);
  const [decisions, setDecisions] = useState<DecisionRow[]>([]);
  const [note, setNote] = useState("");
  const [confirmDropKey, setConfirmDropKey] = useState("");
  const seen = useRef<Set<string> | null>(null);

  function load() {
    void ownerDeskCodes({ data: {} })
      .then((list) => {
        const keyOf = (row: Row) => `${row.purpose}:${row.phone}`;
        if (seen.current) {
          const fresh = list.filter((row) => !seen.current?.has(keyOf(row)));
          if (fresh.length) {
            playSuccess();
            for (const row of fresh.slice(0, 3)) {
              const captain = row.purpose === "captain";
              const who = row.name || (captain ? "كابتن جديد" : "زبون جديد");
              if (typeof Notification !== "undefined" && Notification.permission === "granted") {
                new Notification(captain ? "طلب تسجيل كابتن" : "طلب تسجيل زبون", {
                  body: `${who} بانتظار الموافقة أو الرفض.`,
                  tag: captain ? "harfaa-desk-captain" : `harfaa-desk-customer-${row.phone}`,
                });
              }
            }
          }
        }
        seen.current = new Set(list.map(keyOf));
        setRows(list);
      })
      .catch(() => setNote("تعذر قراءة طلبات التسجيل"));

    void ownerDeskDecisions({ data: { limit: 30 } })
      .then((list) => setDecisions(list))
      .catch(() => undefined);
  }

  useEffect(() => {
    load();
    const timer = window.setInterval(load, 4000);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <section className="rounded-[1.75rem] bg-paper p-4 text-ink ring-1 ring-line">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold text-[#7a5c0a]">بوابة الاعتماد الإلزامي</p>
          <h2 className="text-base font-bold">طلبات التسجيل وسجل القرارات</h2>
        </div>
        <span className="rounded-full bg-[#10233d] px-2.5 py-1 text-xs font-bold text-white">{rows.length}</span>
      </div>
      <p className="mt-1 text-xs leading-5 text-stone">
        تصل استمارات الزبائن والكباتن هنا بحالة «قيد المراجعة». لا يُفعّل أي حساب ولا تُمنح صلاحياته إلا بعد الاعتماد الرسمي وتسجيل القرار وتوقيته.
      </p>

      <ul className="mt-3 grid gap-2">
        {rows.length === 0 && <li className="rounded-2xl bg-sand/30 px-3 py-3 text-xs text-stone">لا توجد طلبات تسجيل قيد المراجعة حالياً.</li>}
        {rows.map((row) => {
          const isCaptain = row.purpose === "captain";
          const who = isCaptain ? "كابتن" : "زبون";
          const title = row.name || who;
          const rowKey = `${row.purpose}:${row.phone}`;
          return (
            <li key={rowKey} className="grid gap-2 rounded-2xl bg-sand/40 px-3 py-3 ring-1 ring-line/60">
              <span>
                <span className="flex flex-wrap items-center justify-between gap-2">
                  <span className="flex flex-wrap items-center gap-2">
                    <span
                      className={
                        isCaptain
                          ? "rounded-full bg-[#10233d] px-2.5 py-0.5 text-xs font-bold text-[#f0c014]"
                          : "rounded-full bg-[#146c36] px-2.5 py-0.5 text-xs font-bold text-white"
                      }
                    >
                      حساب {who}
                    </span>
                    <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-900">
                      قيد المراجعة
                    </span>
                  </span>
                  {row.harfaaCode ? (
                    <span dir="ltr" className="rounded-full bg-[#10233d] px-2.5 py-0.5 font-mono text-xs font-bold tracking-wider text-[#f0c014]">
                      {row.harfaaCode}
                    </span>
                  ) : null}
                </span>
                <span className="mt-2 block text-base font-bold">{title}</span>
                <span className="mt-0.5 block text-lg font-bold" dir="ltr">{row.phone}</span>
                {row.email ? <span className="block text-sm font-bold" dir="ltr">{row.email}</span> : null}
                {row.address ? <span className="block text-xs text-stone">{row.address}</span> : null}
                <span className="mt-1 block text-xs text-stone">
                  وقت تقديم الطلب: {new Date(row.createdAt).toLocaleString("ar-IQ")}
                </span>
              </span>

              {row.review === "auto" ? (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      void ownerMarkDesk({ data: { phone: row.phone, purpose: row.purpose } })
                        .then(() => {
                          setNote(`تمت مراجعة ${title}`);
                          load();
                        })
                        .catch(() => setNote("تعذرت المراجعة"));
                    }}
                    className="h-12 w-full rounded-xl bg-[#146c36] text-sm font-bold text-white"
                  >
                    تم الفحص
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      void ownerAskDeskFix({ data: { phone: row.phone, purpose: row.purpose } })
                        .then(() => {
                          setNote(`طُلب من ${title} تعديل الملف`);
                          load();
                        })
                        .catch(() => setNote("تعذر طلب التعديل"));
                    }}
                    className="h-12 w-full rounded-xl bg-white text-sm font-bold text-[#123a66] ring-1 ring-[#123a66]"
                  >
                    اطلب تعديل الملف
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      void ownerApproveDesk({ data: { phone: row.phone, purpose: row.purpose } })
                        .then((res) => {
                          const at = "approvedAt" in res && res.approvedAt ? ` (${new Date(res.approvedAt).toLocaleString("ar-IQ")})` : "";
                          setNote(`تم اعتماد حساب ${who}: ${title}${at}`);
                          load();
                        })
                        .catch((err) => setNote(err instanceof Error ? err.message : "تعذرت الموافقة"));
                    }}
                    className="h-12 w-full rounded-xl bg-[#146c36] text-sm font-bold text-white"
                  >
                    موافقة وتفعيل
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      void ownerRejectDesk({ data: { phone: row.phone, purpose: row.purpose } })
                        .then(() => {
                          setNote(`رُفض طلب ${who}: ${title}`);
                          load();
                        })
                        .catch((err) => setNote(err instanceof Error ? err.message : "تعذر الرفض"));
                    }}
                    className="h-12 w-full rounded-xl bg-[#9f1d1d] text-sm font-bold text-white"
                  >
                    رفض
                  </button>
                </div>
              )}

              {confirmDropKey === rowKey ? (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmDropKey("");
                      void ownerDropDesk({ data: { phone: row.phone, purpose: row.purpose } })
                        .then(() => {
                          setNote(`حُذفت استمارة ${title} نهائياً`);
                          load();
                        })
                        .catch(() => setNote("تعذر الحذف"));
                    }}
                    className="h-11 rounded-xl bg-[#9f1d1d] text-xs font-bold text-white"
                  >
                    تأكيد الحذف النهائي
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDropKey("")}
                    className="h-11 rounded-xl bg-white text-xs font-bold text-ink ring-1 ring-line"
                  >
                    إلغاء
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDropKey(rowKey)}
                  className="h-11 w-full rounded-xl bg-[#1c1712] text-sm font-bold text-white"
                >
                  حذف نهائي
                </button>
              )}
            </li>
          );
        })}
      </ul>

      {note && <p className="mt-2 text-xs font-bold text-[#123a66]">{note}</p>}

      {decisions.length > 0 && (
        <details className="mt-4 rounded-2xl bg-sand/30 p-3 ring-1 ring-line/60">
          <summary className="cursor-pointer list-none text-xs font-bold text-[#10233d] [&::-webkit-details-marker]:hidden">
            سجل قرارات الاعتماد والرفض ({decisions.length})
          </summary>
          <ul className="mt-2.5 grid gap-2 border-t border-line/60 pt-2.5">
            {decisions.map((item) => {
              const approved = item.decision === "approved";
              const roleLabel = item.purpose === "captain" ? "كابتن" : "زبون";
              return (
                <li key={item.id} className="rounded-xl bg-white p-2.5 text-xs ring-1 ring-line/50">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold">
                      {item.name || roleLabel} · {roleLabel}
                    </span>
                    <span
                      className={
                        approved
                          ? "rounded-full bg-[#e8f7ee] px-2 py-0.5 font-bold text-[#146c36]"
                          : "rounded-full bg-[#fdeceb] px-2 py-0.5 font-bold text-[#9f1d1d]"
                      }
                    >
                      {approved ? "معتمد" : "مرفوض"}
                    </span>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-[11px] text-stone">
                    <span dir="ltr">{item.phone}{item.harfaaCode ? ` · ${item.harfaaCode}` : ""}</span>
                    <span>{new Date(item.decidedAt).toLocaleString("ar-IQ")}</span>
                  </div>
                  {item.note ? <p className="mt-1 text-[11px] text-stone">{item.note}</p> : null}
                </li>
              );
            })}
          </ul>
        </details>
      )}
    </section>
  );
}
