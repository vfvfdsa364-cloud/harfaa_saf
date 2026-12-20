import { Link, createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { LegalPage } from "@/components/legal-page";
import { confirmDeleteCode, readDeleteTicket, submitDeleteForm } from "@/lib/account";
import { captainDeviceKey, deviceKey } from "@/lib/device-key";
import { readMyIdentity } from "@/lib/identity-desk";
import { useApp } from "@/lib/store";

export const Route = createFileRoute("/delete")({
  component: DeletePage,
  head: () => ({
    meta: [
      { title: "حذف الحساب · حرفة" },
      { name: "description", content: "طلب حذف حساب حرفة من داخل التطبيق أو من المتصفح، برمز تعريفي لحساب مسجّل وفعّال." },
      { name: "robots", content: "index, follow" },
    ],
  }),
});

const PUBLIC_CODE = /^(CAP|CUS)-[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/;

type Ticket = {
  status: string;
  userCode: string;
  role: string;
  expiresAt: number;
  attempts: number;
  finishedBy: string;
  finishedAt: number;
  createdAt: number;
};

function statusLabel(status: string) {
  if (status === "coded") return "تم إرسال الرمز";
  if (status === "user_deleted") return "محذوف من طرف المستخدم";
  if (status === "team_deleted") return "محذوف من طرف الفريق";
  if (status === "expired") return "منتهي الصلاحية";
  if (status === "held") return "بانتظار الرمز";
  if (status === "done") return "مكتمل";
  if (status === "rejected") return "مرفوض";
  return "بانتظار الرمز";
}

function keepClosed(current: Ticket | null, next: Ticket | null) {
  if (!next && current && (current.status === "user_deleted" || current.status === "team_deleted")) return current;
  return next;
}

function leftLabel(expiresAt: number, now: number) {
  const left = expiresAt - now;
  if (left <= 0) return "انتهى";
  const minutes = Math.floor(left / 60000);
  const seconds = Math.floor((left % 60000) / 1000);
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

function DeletePage() {
  const phone = useApp((s) => s.phone);
  const captain = useApp((s) => s.captain);
  const role = useApp((s) => s.role);
  const clearDevice = useApp((s) => s.clearDevice);
  const [inside, setInside] = useState(false);
  const [boundKey, setBoundKey] = useState("");
  const [shownCode, setShownCode] = useState("");
  const [typedCode, setTypedCode] = useState("");
  const [reason, setReason] = useState("");
  const [otp, setOtp] = useState("");
  const [ticket, setTicket] = useState<Ticket | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    let stop = false;
    void (async () => {
      const accountPhone = ((role === "captain" ? captain?.phone : phone) || phone || "").replace(/\s/g, "");
      if (!/^07\d{9}$/.test(accountPhone)) {
        if (!stop) {
          setInside(false);
          setBoundKey("");
        }
        return;
      }
      try {
        const key = role === "captain" ? await captainDeviceKey(accountPhone).catch(() => deviceKey("captain")) : await deviceKey("customer");
        const identity = await readMyIdentity({
          data: { phone: accountPhone, deviceKey: key, role: role === "captain" ? "captain" : "customer" },
        });
        if (stop) return;
        setInside(true);
        setBoundKey(key);
        setShownCode(identity.publicCode || "");
        const view = await readDeleteTicket({ data: { deviceKey: key, userCode: "" } });
        if (!stop) setTicket((current) => keepClosed(current, view.ticket));
      } catch {
        if (!stop) {
          setInside(false);
          setBoundKey("");
        }
      }
    })();
    return () => {
      stop = true;
    };
  }, [role, captain?.phone, phone]);

  useEffect(() => {
    if (!ticket || (ticket.status !== "asked" && ticket.status !== "coded" && ticket.status !== "held")) return;
    const timer = window.setInterval(() => {
      const code = typedCode.trim().toUpperCase();
      void readDeleteTicket({
        data: { deviceKey: inside ? boundKey : "", userCode: inside ? "" : code },
      })
        .then((view) => setTicket((current) => keepClosed(current, view.ticket)))
        .catch(() => undefined);
    }, 8000);
    return () => window.clearInterval(timer);
  }, [ticket, inside, boundKey, typedCode]);

  useEffect(() => {
    if (ticket?.status !== "coded") return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [ticket?.status]);

  const open = ticket && ["asked", "held", "coded", "expired"].includes(ticket.status);
  const closed = ticket && (ticket.status === "user_deleted" || ticket.status === "team_deleted");

  async function sendForm() {
    const why = reason.replace(/\s+/g, " ").trim();
    if (why.length < 3) {
      setNote("اكتب سبب الحذف.");
      return;
    }
    const code = typedCode.trim().toUpperCase();
    if (!inside && !PUBLIC_CODE.test(code)) {
      setNote("أدخل الرمز التعريفي لحساب مسجّل وفعّال، أو سجّل الدخول من التطبيق.");
      return;
    }
    if (inside && !boundKey) {
      setNote("تعذر تثبيت هذا الجهاز. افتح الصفحة من داخل التطبيق بعد تسجيل الدخول.");
      return;
    }
    setBusy(true);
    setNote("");
    try {
      const result = await submitDeleteForm({
        data: { deviceKey: inside ? boundKey : "", userCode: inside ? "" : code, reason: why },
      });
      setShownCode(result.userCode || shownCode);
      setReason("");
      const view = await readDeleteTicket({
        data: { deviceKey: inside ? boundKey : "", userCode: inside ? result.userCode : code },
      });
      setTicket((current) => keepClosed(current, view.ticket));
      setNote(result.pending ? "طلبك موجود عند فريق حرفة." : "وصل الطلب. ينتظر الفريق إصدار رمز التحقق داخل التطبيق.");
    } catch (error) {
      setNote(error instanceof Error ? error.message : "تعذر إرسال الطلب.");
    } finally {
      setBusy(false);
    }
  }

  async function confirmCode() {
    const digits = otp.replace(/\D/g, "");
    if (!/^\d{6}$/.test(digits)) {
      setNote("اكتب رمز التحقق المكوّن من 6 أرقام.");
      return;
    }
    const code = (ticket?.userCode || typedCode).trim().toUpperCase();
    setBusy(true);
    setNote("");
    try {
      const result = await confirmDeleteCode({
        data: { deviceKey: inside ? boundKey : "", userCode: inside ? "" : code, code: digits },
      });
      setOtp("");
      if (result.by === "user") clearDevice();
      setTicket((current) => ({
        status: result.by === "team" ? "team_deleted" : "user_deleted",
        userCode: current?.userCode || shownCode || code,
        role: current?.role || (shownCode.startsWith("CAP") ? "captain" : "customer"),
        expiresAt: 0,
        attempts: current?.attempts || 0,
        finishedBy: result.by,
        finishedAt: Date.now(),
        createdAt: current?.createdAt || Date.now(),
      }));
      setNote(result.by === "team" ? "سبقك الفريق وحذف الحساب. أُغلقت الاستمارة." : "حُذف الحساب من طرفك وأُغلقت الاستمارة.");
    } catch (error) {
      setNote(error instanceof Error ? error.message : "تعذر تأكيد الحذف.");
      const view = await readDeleteTicket({
        data: { deviceKey: inside ? boundKey : "", userCode: inside ? "" : code },
      }).catch(() => null);
      if (view) setTicket((current) => keepClosed(current, view.ticket));
    } finally {
      setBusy(false);
    }
  }

  return (
    <LegalPage title="حذف الحساب" english="Delete account" mark="حرفة" updated="آخر تحديث: 20 كانون الأول 2026">
      <p>
        هذه صفحة مستقلة لطلب حذف حساب الزبون أو الكابتن. من داخل التطبيق يُرفق رمزك التعريفي تلقائياً. من خارج التطبيق سجّل الدخول، أو أدخل رمزاً تعريفياً مطابقاً لحساب مسجّل وفعّال. لا يُقبل طلب بلا هوية حساب.
      </p>
      <p>
        بعد وصول الطلب يصدر الفريق رمز تحقق من 6 أرقام داخل التطبيق، صلاحيته 15 دقيقة ويُستخدم مرة واحدة. خمس محاولات خاطئة تُبطل الرمز. أيهما يسبق — أنت بالرمز أو الفريق من اللوحة — يُنفَّذ الحذف وتُغلق الاستمارة.
      </p>
      {inside ? (
        <p className="rounded-2xl bg-[#146c36]/10 px-3 py-2 font-bold text-[#146c36]">
          أنت داخل التطبيق. سيُرفق الرمز التعريفي {shownCode || "الخاص بحسابك"} تلقائياً مع الطلب.
        </p>
      ) : (
        <div className="grid gap-2 rounded-2xl bg-white/70 p-3 ring-1 ring-line">
          <p className="text-sm font-bold">من خارج التطبيق</p>
          <p className="text-sm">سجّل الدخول من التطبيق، أو اكتب الرمز التعريفي بصيغة CUS-XXXXXX أو CAP-XXXXXX.</p>
          <Link to="/" className="flex h-11 items-center justify-center rounded-xl bg-[#10233d] text-sm font-bold text-white">
            تسجيل الدخول من التطبيق
          </Link>
          <input
            value={typedCode}
            onChange={(event) => setTypedCode(event.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, "").slice(0, 10))}
            placeholder="CUS-XXXXXX"
            dir="ltr"
            autoCapitalize="characters"
            className="h-12 rounded-xl bg-white px-3 text-sm font-bold tracking-wider text-[#10233d] ring-1 ring-line"
          />
        </div>
      )}
      {ticket ? (
        <div className="rounded-2xl bg-white px-3 py-3 ring-1 ring-line">
          <p className="font-bold">الحالة: {statusLabel(ticket.status)}</p>
          {ticket.userCode ? <p className="mt-1 font-bold" dir="ltr">{ticket.userCode}</p> : null}
          <p className="mt-1 text-sm">{ticket.role === "captain" ? "كابتن" : "عميل"}</p>
          {ticket.status === "coded" && ticket.expiresAt ? (
            <p className="mt-1 text-sm font-bold text-[#9f1d1d]">الوقت المتبقي: {leftLabel(ticket.expiresAt, now)}</p>
          ) : null}
          {ticket.status === "expired" ? <p className="mt-1 text-sm">انتهت صلاحية الرمز. يستطيع الفريق إصدار رمز جديد أو حذف الحساب من اللوحة.</p> : null}
          {ticket.finishedAt ? <p className="mt-1 text-xs text-stone">{new Date(ticket.finishedAt).toLocaleString("ar-IQ")}</p> : null}
        </div>
      ) : null}
      {!open && !closed ? (
        <div className="grid gap-2">
          <textarea
            value={reason}
            onChange={(event) => setReason(event.target.value.slice(0, 180))}
            placeholder="سبب الحذف"
            className="min-h-20 rounded-xl bg-white px-3 py-2 text-sm text-[#10233d] ring-1 ring-line"
          />
          <button type="button" disabled={busy} onClick={() => void sendForm()} className="h-12 rounded-xl bg-[#9f1d1d] px-4 font-bold text-white disabled:opacity-50">
            {busy ? "جارٍ الإرسال…" : "إرسال طلب الحذف"}
          </button>
        </div>
      ) : null}
      {ticket?.status === "coded" ? (
        <div className="grid gap-2">
          <p className="text-sm font-bold">أدخل رمز التحقق الذي وصل داخل التطبيق خلال 15 دقيقة.</p>
          <input
            value={otp}
            onChange={(event) => setOtp(event.target.value.replace(/\D/g, "").slice(0, 6))}
            placeholder="000000"
            dir="ltr"
            inputMode="numeric"
            autoComplete="one-time-code"
            className="h-12 rounded-xl bg-white px-3 text-center text-lg font-bold tracking-[0.3em] text-[#10233d] ring-1 ring-line"
          />
          <button type="button" disabled={busy} onClick={() => void confirmCode()} className="h-12 rounded-xl bg-[#9f1d1d] font-bold text-white disabled:opacity-50">
            {busy ? "جارٍ التأكيد…" : "تأكيد الحذف"}
          </button>
        </div>
      ) : null}
      {note ? <p className="font-semibold">{note}</p> : null}
      <p className="text-sm">
        <Link to="/privacy" className="font-bold text-[#123a66]">سياسة الخصوصية</Link>
      </p>
    </LegalPage>
  );
}
