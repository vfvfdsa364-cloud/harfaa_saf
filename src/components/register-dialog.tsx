import * as Dialog from "@radix-ui/react-dialog";
import { Link, useNavigate } from "@tanstack/react-router";
import { Check, Copy } from "lucide-react";
import { GateExit } from "@/components/exit-mark";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { TRIAL_NOTICE, TRIAL_UNTIL_NOTE, noticeVisible } from "@/lib/app-admin";
import { confirmAccess, deskByDevice, deskStatus, requestAccessCode } from "@/lib/access";
import { deviceKey } from "@/lib/device-key";
import { readCustomerDraft, writeCustomerDraft } from "@/lib/form-keep";
import { isIraqiPhone, rememberedCaptainPhone, toIraqiPhone } from "@/lib/phone";
import { assertCustomerFullName } from "@/lib/real-name";
import { useApp } from "@/lib/store";
import { notice } from "@/lib/notice";
import { FormAlert } from "@/components/form-alert";
import {
  NationalityVerificationFields,
  createInitialResidentState,
  releaseResidentPreviews,
  uploadPendingResidentFiles,
  validateResidentFields,
  type ResidentFormState,
} from "@/components/nationality-verification-fields";

export function useRegistered() {
  const phone = useApp((s) => s.phone);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (useApp.persist.hasHydrated()) setReady(true);
    return useApp.persist.onFinishHydration(() => setReady(true));
  }, []);
  return ready && isIraqiPhone(phone);
}

export function RegisterDialog() {
  const open = useApp((s) => s.gateOpen);
  const pendingTrade = useApp((s) => s.pendingTrade);
  const closeGate = useApp((s) => s.closeGate);
  const register = useApp((s) => s.register);
  const savedName = useApp((s) => s.customerName);
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [accepted, setAccepted] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [sending, setSending] = useState(false);
  const [customerHarfaaCode, setCustomerHarfaaCode] = useState("");
  const [copiedCode, setCopiedCode] = useState(false);
  const [residentState, setResidentState] = useState<ResidentFormState>(createInitialResidentState);
  const draftArmed = useRef(false);
  const customerFields = useRef({ name, phone, email, accepted });
  const residentRef = useRef(residentState);
  customerFields.current = { name, phone, email, accepted };
  residentRef.current = residentState;

  useEffect(() => {
    if (!open) {
      draftArmed.current = false;
      releaseResidentPreviews(residentRef.current);
      setResidentState(createInitialResidentState());
      return;
    }
    const draft = readCustomerDraft();
    setName(savedName || draft?.name || "");
    setPhone(draft?.phone ?? "");
    setEmail("");
    setAccepted(Boolean(draft?.accepted));
    setError("");
    setWaiting(false);
    setCustomerHarfaaCode("");
    let stop = false;
    void deskByDevice({ data: { deviceKey: deviceKey("customer"), purpose: "customer" } })
      .then((row) => {
        if (stop || row.state === "none") return;
        if (row.name) setName(row.name);
        if (row.phone) setPhone(row.phone);
        if ("harfaaCode" in row && typeof row.harfaaCode === "string" && row.harfaaCode) {
          setCustomerHarfaaCode(row.harfaaCode);
        }
        if ("nationalityType" in row && row.nationalityType === "foreign") {
          setResidentState((prev) => ({ ...prev, nationalityType: "foreign" }));
        }
        if (row.state === "rejected") {
          setWaiting(false);
          const reason = "rejectionReason" in row && typeof row.rejectionReason === "string" ? row.rejectionReason : "";
          setError(
            reason
              ? `رفضت الإدارة طلب توثيق الإقامة: ${reason}. صحّح البيانات وأعد الإرسال.`
              : "رفض فريق حرفة الاستمارة. صحّح البيانات وأعد الإرسال.",
          );
          return;
        }
        if (row.state === "pending") {
          setWaiting(true);
          return;
        }
        if (row.state === "approved" && "code" in row && row.code && row.phone) {
          void finish(row.code, row.name || savedName || draft?.name || "زبون", row.phone);
        }
      })
      .catch(() => undefined);
    return () => {
      stop = true;
    };
  }, [open, savedName]);

  useEffect(() => {
    if (!open) return;
    const flush = () => writeCustomerDraft(customerFields.current);
    if (!draftArmed.current) {
      draftArmed.current = true;
      window.addEventListener("pagehide", flush);
      return () => window.removeEventListener("pagehide", flush);
    }
    writeCustomerDraft({ name, phone, email: "", accepted });
    window.addEventListener("pagehide", flush);
    return () => window.removeEventListener("pagehide", flush);
  }, [open, name, phone, accepted]);

  async function finish(token: string, nameOverride?: string, phoneOverride?: string) {
    const customerName = (nameOverride ?? name).trim();
    const clean = toIraqiPhone(phoneOverride ?? phone);
    try {
      assertCustomerFullName(customerName);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "اكتب الاسم الصريح والكامل.");
      return;
    }
    if (!clean) {
      setError("رقم الهاتف عراقي من 11 خانة ويبدأ بـ 07.");
      return;
    }
    if (clean === toIraqiPhone(rememberedCaptainPhone()) || clean === toIraqiPhone(useApp.getState().captain?.phone || "")) {
      setError("هذا رقم الكابتن. أدخل رقماً آخر لنسخة الزبون.");
      return;
    }
    if (!accepted && !nameOverride) {
      setError("وافق على شروط الاستخدام وسياسة الخصوصية أولاً.");
      return;
    }
    if (!/^\d{6}$/.test(token)) {
      setError("تعذر إتمام التفعيل. انتظر اعتماد فريق حرفة.");
      return;
    }
    try {
      const confirmed = await confirmAccess({ data: { phone: clean, code: token, deviceKey: deviceKey("customer"), purpose: "customer" } });
      if ("harfaaCode" in confirmed && typeof confirmed.harfaaCode === "string" && confirmed.harfaaCode) {
        setCustomerHarfaaCode(confirmed.harfaaCode);
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "تعذر إتمام التفعيل.");
      return;
    }
    useApp.getState().setRole("customer");
    register(customerName, clean, "العراق · بغداد");
    useApp.getState().setCity("baghdad");
    notice("تمت الموافقة على انضمامك لعائلة حرفة بنجاح", "ok");
    if (pendingTrade) {
      void navigate({ to: "/c/$id", params: { id: pendingTrade } });
    }
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    const clean = toIraqiPhone(phone);
    try {
      assertCustomerFullName(name);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "اكتب الاسم الصريح والكامل.");
      return;
    }
    if (!clean) {
      setError("رقم الهاتف عراقي من 11 خانة ويبدأ بـ 07.");
      return;
    }
    if (clean === toIraqiPhone(rememberedCaptainPhone()) || clean === toIraqiPhone(useApp.getState().captain?.phone || "")) {
      setError("هذا رقم الكابتن. أدخل رقماً آخر لنسخة الزبون.");
      return;
    }
    const residentError = validateResidentFields(residentState);
    if (residentError) {
      setError(residentError);
      return;
    }
    if (!accepted) {
      setError("وافق على شروط الاستخدام وسياسة الخصوصية أولاً.");
      return;
    }
    const place = "العراق · بغداد";
    const key = deviceKey("customer");
    setError("");
    setSending(true);
    try {
      let residentPayload:
        | {
            passportNumber: string;
            residencyExpiryDate: string;
            passportImagePath: string;
            residencyImagePath: string;
            selfieWithPassportPath: string;
          }
        | undefined;
      if (residentState.nationalityType === "foreign") {
        residentPayload = await uploadPendingResidentFiles({
          phone: clean,
          deviceKey: key,
          state: residentState,
          setState: setResidentState,
        });
      }

      const row = await requestAccessCode({
        data: {
          phone: clean,
          purpose: "customer",
          name: name.trim(),
          email: "",
          address: place,
          deviceKey: key,
          nationalityType: residentState.nationalityType,
          resident: residentPayload,
        },
      });
      if ("harfaaCode" in row && typeof row.harfaaCode === "string" && row.harfaaCode) {
        setCustomerHarfaaCode(row.harfaaCode);
      }
      setWaiting(true);
    } catch (reason) {
      setWaiting(false);
      setError(reason instanceof Error ? reason.message : "تعذر إرسال الطلب.");
    } finally {
      setSending(false);
    }
  }

  useEffect(() => {
    if (!open || !waiting) return;
    let stop = false;
    let done = false;
    const tick = () => {
      const clean = toIraqiPhone(phone);
      if (!clean) return;
      void deskStatus({ data: { phone: clean, purpose: "customer", deviceKey: deviceKey("customer") } })
        .then((row) => {
          if (stop || done) return;
          if ("harfaaCode" in row && typeof row.harfaaCode === "string" && row.harfaaCode) {
            setCustomerHarfaaCode(row.harfaaCode);
          }
          if (row.state === "rejected") {
            done = true;
            setWaiting(false);
            const reason = "rejectionReason" in row && typeof row.rejectionReason === "string" ? row.rejectionReason : "";
            setError(
              reason
                ? `رفضت الإدارة طلب توثيق الإقامة: ${reason}. صحّح البيانات وأعد الإرسال.`
                : "رفض فريق حرفة الاستمارة. صحّح البيانات وأعد الإرسال.",
            );
            return;
          }
          if (row.state !== "approved" || !("code" in row) || !row.code) return;
          done = true;
          setWaiting(false);
          void finish(row.code);
        })
        .catch(() => undefined);
    };
    tick();
    const timer = window.setInterval(tick, 3000);
    return () => {
      stop = true;
      window.clearInterval(timer);
    };
  }, [open, waiting, phone, name, email, accepted]);

  const isForeign = residentState.nationalityType === "foreign";

  return (
    <Dialog.Root open={open} onOpenChange={(next) => !next && closeGate()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/40" />
        <Dialog.Content className="sheet-max fixed inset-x-0 bottom-0 z-50 overflow-y-auto rounded-t-3xl bg-paper p-5 text-ink shadow-xl sm:inset-x-auto sm:top-1/2 sm:bottom-auto sm:left-1/2 sm:w-full sm:max-w-md sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-3xl">
          <div className="mx-auto mb-4 h-1.5 w-12 rounded-full bg-line sm:hidden" />
          <div className="mb-4 flex items-start justify-between gap-3">
            <div>
              <Dialog.Title className="text-lg font-bold">تسجيل الزبون</Dialog.Title>
              <Dialog.Description className="mt-1 text-sm text-stone">
                {isForeign
                  ? "للمقيم والأجنبي: أرفق الجواز والإقامة. يبقى الحساب قيد المراجعة حتى موافقة فريق حرفة."
                  : "أدخل اسمك الصريح والكامل ورقم هاتفك ووافق على الشروط. يبقى الطلب قيد المراجعة حتى اعتماده من فريق حرفة."}
              </Dialog.Description>
            </div>
            <GateExit />
          </div>
          <form onSubmit={submit} className="grid gap-3">
            <label className="grid gap-1.5 text-sm font-medium">
              الاسم الصريح والكامل
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="الاسم الثلاثي أو الكامل"
                className="h-12 rounded-xl bg-sand px-3 font-normal outline-none ring-1 ring-line"
              />
            </label>
            <label className="grid gap-1.5 text-sm font-medium">
              رقم الهاتف المحمول
              <input
                value={phone}
                inputMode="tel"
                onChange={(e) => setPhone(e.target.value)}
                placeholder="07xxxxxxxxx"
                className="h-12 rounded-xl bg-sand px-3 font-normal outline-none ring-1 ring-line"
              />
            </label>
            <NationalityVerificationFields
              state={residentState}
              setState={setResidentState}
              phone={phone}
              deviceKey={deviceKey("customer")}
              disabled={sending}
            />
            <p className="text-xs leading-5 text-[#3d6b52]">النطاق العراق. لا يتم استخدام رمز OTP أو رسائل SMS؛ الاعتماد يتم مباشرة من فريق حرفة.</p>
            <TermsNote />
            <label className="flex items-center gap-2 text-sm font-bold leading-6">
              <input type="checkbox" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} className="size-5 shrink-0" />
              <span>
                أوافق على <Link to="/terms" className="text-[#123a66] underline">شروط الاستخدام</Link> و<Link to="/privacy" className="text-[#123a66] underline">سياسة الخصوصية</Link>
              </span>
            </label>
            <FormAlert text={error} />
            <button
              type="submit"
              className="h-12 rounded-xl bg-[#123a66] font-semibold text-white disabled:opacity-70"
              disabled={sending || waiting}
            >
              {sending ? "جارٍ إرسال الطلب…" : waiting ? "قيد المراجعة" : "تسجيل"}
            </button>
            {customerHarfaaCode && (
              <div className="flex items-center justify-between gap-2 rounded-xl bg-[#10233d] px-3 py-2 text-white">
                <div className="min-w-0">
                  <p className="text-[11px] font-bold text-[#f0c014]">الرمز التعريفي الخاص بك</p>
                  <p dir="ltr" className="mt-0.5 font-mono text-sm font-extrabold tracking-wider">
                    {customerHarfaaCode}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard?.writeText(customerHarfaaCode);
                    setCopiedCode(true);
                    window.setTimeout(() => setCopiedCode(false), 1800);
                  }}
                  className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg bg-white/15 px-2.5 text-xs font-bold text-white"
                >
                  {copiedCode ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
                  <span>{copiedCode ? "نُسخ" : "نسخ"}</span>
                </button>
              </div>
            )}
            {waiting && (
              <p className="rounded-xl bg-[#123a66]/10 px-3 py-2 text-sm font-semibold leading-6 text-[#123a66]">
                تم استلام طلب التسجيل، وحسابك قيد المراجعة بانتظار اعتماد فريق حرفة. ستُفتح واجهة الزبون تلقائياً فور الموافقة.
              </p>
            )}
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export function TermsNote() {
  const registeredAt = useApp((s) => s.registeredAt);
  if (!noticeVisible(registeredAt)) return null;
  return (
    <p className="rounded-xl bg-[#123a66] px-3 py-2 text-xs font-bold leading-6 text-white">
      {TRIAL_NOTICE}
      <span className="mt-1 block font-semibold text-white/80">{TRIAL_UNTIL_NOTE}</span>
    </p>
  );
}

export function RegisterCard() {
  const openGate = useApp((s) => s.openGate);
  return (
    <div className="mx-auto max-w-md rounded-3xl bg-paper p-5 ring-1 ring-line">
      <h1 className="text-xl font-bold">الأيقونات مقفلة</h1>
      <p className="mt-2 text-sm text-stone">سجّل رقم هاتفك وبريدك حتى يصلك الحرفيون وتُفتح المهن.</p>
      <button type="button" onClick={() => openGate()} className="mt-4 h-12 w-full rounded-xl bg-copper font-semibold text-on-copper">
        سجّل كزبون
      </button>
    </div>
  );
}
