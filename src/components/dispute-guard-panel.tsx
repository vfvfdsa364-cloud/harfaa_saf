import { ShieldAlert, CheckCircle2 } from "lucide-react";
import { useState } from "react";
import { useApp } from "@/lib/store";

export function DisputeGuardPanel({
  orderId,
  role = "customer",
  dark = false,
}: {
  orderId: string;
  role?: "customer" | "captain";
  phone?: string;
  quotedAmount?: number;
  dark?: boolean;
}) {
  const [reason, setReason] = useState("");
  const [submitted, setSubmitted] = useState(false);

  return (
    <div
      className={
        dark
          ? "mt-3 rounded-2xl bg-[#10233d] p-4 text-white ring-1 ring-white/15 shadow-xs"
          : "mt-3 rounded-2xl bg-white p-4 ring-1 ring-line shadow-xs"
      }
    >
      <div className="flex items-center gap-2.5">
        <div className="flex size-9 items-center justify-center rounded-xl bg-[#9f1d1d]/10 text-[#9f1d1d]">
          <ShieldAlert className="size-5" />
        </div>
        <div>
          <h3 className={`text-sm font-extrabold ${dark ? "text-white" : "text-[#10233d]"}`}>
            حماية النزاعات والضمان الثنائي (Harfaa Dispute Guard)
          </h3>
          <p className={`text-xs ${dark ? "text-white/75" : "text-stone"}`}>
            حل نزاهة فوري وآمن برعاية فريق حماية حقوق الحرفيين والزبائن.
          </p>
        </div>
      </div>

      {!submitted ? (
        <div className="mt-3 grid gap-2.5">
          <p className={`text-xs font-bold ${dark ? "text-white" : "text-ink"}`}>
            اختر سبب النزاع لتفعيل التدخل السريع:
          </p>
          <div className="grid grid-cols-2 gap-2">
            {["عدم اكتمال العمل", "السعر غير المتفق عليه", "تأخر الحرفي / الزبون", "خدمة غير مرضية"].map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => setReason(item)}
                className={`h-10 rounded-xl text-xs font-bold px-3 transition-all ${
                  reason === item
                    ? "bg-[#9f1d1d] text-white shadow-xs"
                    : dark
                      ? "bg-white/10 text-white ring-1 ring-white/20 hover:bg-white/15"
                      : "bg-sand/60 text-ink ring-1 ring-line/60 hover:bg-sand"
                }`}
              >
                {item}
              </button>
            ))}
          </div>
          <button
            type="button"
            disabled={!reason}
            onClick={() => {
              setSubmitted(true);
              try {
                useApp.getState().openDispute(orderId, reason, role);
              } catch {
                /* fallback */
              }
            }}
            className="mt-1 h-11 w-full rounded-xl bg-[#9f1d1d] text-sm font-bold text-white disabled:opacity-40"
          >
            تفعيل حماية النزاع وإشعار فريق سافو (SAFU)
          </button>
        </div>
      ) : (
        <div className="mt-3 flex items-center gap-3 rounded-xl bg-[#e8f7ee] p-3 text-xs font-bold text-[#146c36] ring-1 ring-[#146c36]/30">
          <CheckCircle2 className="size-5 shrink-0" />
          <span>تم تسجيل بلاغ النزاع بنجاح. فريق الحماية يتابع الحالة للوصول إلى تسوية عادلة.</span>
        </div>
      )}
    </div>
  );
}
