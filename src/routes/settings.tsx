import { Link, createFileRoute } from "@tanstack/react-router";
import { Bell, Languages, LogOut, Phone, Share2, ShieldCheck, SunMedium, Trash2, Type, Wallet, Wrench } from "lucide-react";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { VehiclePapers } from "@/components/vehicle-papers";
import { CaptainRegister } from "@/captain/register";
import { Shell } from "@/components/shell";
import { SafetyCard } from "@/components/safety";
import { isIraqiPhone, rememberedCaptainPhone, toIraqiPhone } from "@/lib/phone";
import { APP_RELEASES, APP_VERSION } from "@/lib/app-admin";
import { exitAppDirectly } from "@/lib/fresh-load";
import { waHref } from "@/lib/whatsapp";
import { shareFullApp } from "@/lib/share";
import { useT } from "@/lib/i18n";
import { useApp, type Lang, type ThemeMode } from "@/lib/store";
import { captainDeviceKey, deviceKey, forgetEdition } from "@/lib/device-key";
import { resumeAccess } from "@/lib/access";
import { askAccountRemoval } from "@/lib/account";
import { checkSessionStatus, signOutAccount } from "@/lib/access";
import { clearNotices, deleteNotice, listNotices } from "@/lib/notices";
import { classifyAdminNoticeTone, dailyGuideId, dismissLocalNotice, isLocalNoticeDismissed, type AdminNoticeTone } from "@/lib/admin-notice-tone";
import { markSrc, useBrand } from "@/lib/brand";
import { previewOrderRingtone, primeAudio, stopAlarm } from "@/lib/chime";
import { buildNewOrderFx, buildStatusUpdateFx, emitOrderFx, resetOrderFxDedupe } from "@/lib/order-fx";
import { dailyGuide } from "@/lib/guides";
import { HarfaaProfileIcon } from "@/components/artisan-icons";
import { RadarSwitches } from "@/components/match-desk";
import { ProfileFile } from "@/components/profile-file";
import { UserProfilePanel } from "@/components/user-profile-panel";
import { enableCaptainPush, enableLivePush } from "@/lib/wake-push";
import { cn } from "@/lib/cn";
import { readMyIdentity } from "@/lib/identity-desk";
const _readMyHarfaaCode = readMyIdentity;
import { HarfaaRadioStudio } from "@/components/harfaa-radio-studio";
import { GeneralSupportModal } from "@/components/general-support-modal";

export const Route = createFileRoute("/settings")({
  component: SettingsPage,
});

const FONTS = [
  { id: "md" as const, label: "عادي" },
  { id: "lg" as const, label: "كبير" },
  { id: "xl" as const, label: "أكبر" },
];

const THEMES: { id: ThemeMode; label: string }[] = [
  { id: "light", label: "فاتح" },
  { id: "dark", label: "داكن" },
  { id: "auto", label: "تلقائي" },
];

const RINGTONES = [
  { id: "warm-chime", label: "النغمة الدافئة الأساسية", desc: "هادئة ومريحة للأذن" },
  { id: "workshop-bells", label: "أجراس الورشة الراقية", desc: "راقية وغير مزعجة" },
  { id: "baghdad-breeze", label: "نسمات بغداد الهادئة", desc: "دافئة وذات طابع عريق" },
  { id: "craft-pulse", label: "نبض الحرفة الناعم", desc: "خفيفة ومميزة للطلبات" },
];

function SettingsPage() {
  const theme = useApp((s) => s.theme);
  const lang = useApp((s) => s.lang);
  const setLang = useApp((s) => s.setLang);
  const sounds = useApp((s) => s.sounds);
  const vibrate = useApp((s) => s.vibrate);
  const ringtone = useApp((s) => s.ringtone);
  const setRingtone = useApp((s) => s.setRingtone);
  const setTheme = useApp((s) => s.setTheme);
  const setFont = useApp((s) => s.setFont);
  const font = useApp((s) => s.font);
  const setSounds = useApp((s) => s.setSounds);
  const setVibrate = useApp((s) => s.setVibrate);
  const name = useApp((s) => s.customerName);
  const phone = useApp((s) => s.phone);
  const openGate = useApp((s) => s.openGate);
  const register = useApp((s) => s.register);
  const payments = useApp((s) => s.payments);
  const clearDevice = useApp((s) => s.clearDevice);
  const setAway = useApp((s) => s.setAway);
  const registered = isIraqiPhone(phone);
  const captain = useApp((s) => s.captain);
  const setCaptain = useApp((s) => s.setCaptain);
  const setAvailable = useApp((s) => s.setAvailable);
  const role = useApp((s) => s.role);
  const [shareNote, setShareNote] = useState("");
  const [logoutBusy, setLogoutBusy] = useState(false);
  const [deleteAsk, setDeleteAsk] = useState(false);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteNote, setDeleteNote] = useState("");
  const [deleteReason, setDeleteReason] = useState("");
  const [deleteScope, setDeleteScope] = useState("account");
  const [captainForm, setCaptainForm] = useState(false);
  const [publicCode, setPublicCode] = useState("");
  const [supportOpen, setSupportOpen] = useState(false);
  const t = useT();
  const captainMode = role === "captain";
  const langs: { id: Lang; label: string }[] = [
    { id: "ar", label: "عربي" },
    { id: "en", label: "English" },
    { id: "ckb", label: "کوردی" },
  ];
  useEffect(() => {
    if (window.location.hash === "#captain") setCaptainForm(true);
  }, []);
  useEffect(() => {
    const accountPhone = ((captainMode ? captain?.phone : phone) || phone).replace(/\s/g, "");
    if (!isIraqiPhone(accountPhone)) return;
    let stop = false;
    void (async () => {
      try {
        const key = captainMode ? await captainDeviceKey(accountPhone).catch(() => deviceKey("captain")) : await deviceKey("customer");
        const data = await readMyIdentity({ data: { phone: accountPhone, deviceKey: key, role: captainMode ? "captain" : "customer" } });
        if (!stop) setPublicCode(data.publicCode);
      } catch {
        /* الرمز يظهر بعد اكتمال الجلسة */
      }
    })();
    return () => {
      stop = true;
    };
  }, [captainMode, captain?.phone, phone]);

  async function removeAccount() {
    const reason = deleteReason.replace(/\s+/g, " ").trim();
    if (reason.length < 3) {
      setDeleteNote("اكتب سبب الحذف.");
      return;
    }
    const customerPhone = toIraqiPhone(phone);
    const captainPhone = toIraqiPhone(captain?.phone || rememberedCaptainPhone());
    const tries: { phone: string; key: string }[] = [];
    if (customerPhone) tries.push({ phone: customerPhone, key: await deviceKey("customer") });
    if (captainPhone) tries.push({ phone: captainPhone, key: await captainDeviceKey(captainPhone).catch(() => deviceKey("captain")) });
    if (!tries.length) {
      tries.push({ phone: "", key: await deviceKey("customer") });
      tries.push({ phone: "", key: await deviceKey("captain") });
    }
    setDeleteBusy(true);
    setDeleteNote("");
    let last = "الحذف لمن سجّل رقماً عراقياً، زبون أو كابتن.";
    try {
      for (const attempt of tries) {
        try {
          if (attempt.phone) await resumeAccess({ data: { phone: attempt.phone, deviceKey: attempt.key } }).catch(() => undefined);
          const result = await askAccountRemoval({ data: { phone: attempt.phone, deviceKey: attempt.key, reason, scope: deleteScope } });
          setDeleteAsk(false);
          setDeleteReason("");
          setDeleteNote(result.pending ? "طلبك موجود عند فريق حرفة." : "وصل الطلب فوراً. المعالجة خلال 7 أيام بعد تدقيق الفريق، دون انتظار 90 يوماً.");
          return;
        } catch (error) {
          last = error instanceof Error ? error.message : last;
        }
      }
      setDeleteNote(last);
    } finally {
      setDeleteBusy(false);
    }
  }

  const look = (
    <Group title="المظهر" open={false}>
      <Block icon={<SunMedium className="size-4" />} label="الوضع" hint="فاتح، داكن، أو حسب الجوال">
        <Choice
          value={theme}
          options={THEMES}
          onPick={setTheme}
        />
      </Block>
      <Block icon={<Type className="size-4" />} label="تكبير الخط">
        <Choice value={font} options={FONTS} onPick={setFont} />
      </Block>
      <Block icon={<Languages className="size-4" />} label={t("settings.lang")} hint={t("settings.langHint")}>
        <Choice value={lang} options={langs} onPick={setLang} />
      </Block>
      <div className="px-4 py-3.5">
        <div className="flex items-center justify-between gap-3">
          <span className="flex items-center gap-3">
            <IconBubble>
              <Bell className="size-4" />
            </IconBubble>
            <span>
              <span className="block font-semibold">الأصوات والتأثيرات البصرية</span>
              <span className="block text-sm text-stone">رنة وتأثير بصري مميز عند استلام طلب جديد أو تحديث حالة الطلب الفرعي.</span>
            </span>
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={sounds}
            onClick={() => setSounds(!sounds)}
            className={cn("h-8 w-14 shrink-0 rounded-full p-1", sounds ? "bg-[#146c36]" : "bg-[#c62828]")}
          >
            <span className={cn("block size-6 rounded-full bg-paper shadow", sounds ? "ms-auto" : "me-auto")} />
          </button>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => {
              void primeAudio();
              resetOrderFxDedupe();
              emitOrderFx(
                buildNewOrderFx({
                  orderId: `demo-new-${Date.now()}`,
                  tradeName: "كهرباء منزلية",
                  customerName: "أحمد",
                  isSubOrder: false,
                  role: "captain",
                }),
              );
            }}
            className="harfaa-tap h-11 rounded-xl bg-[#e8f7ee] px-3 text-xs font-bold text-[#146c36] ring-1 ring-[#146c36]/30"
          >
            تجربة تنبيه طلب جديد
          </button>
          <button
            type="button"
            onClick={() => {
              void primeAudio();
              resetOrderFxDedupe();
              const fx = buildStatusUpdateFx({
                orderId: `demo-sub-${Date.now()}`,
                status: "accepted",
                stage: "go",
                tradeName: "سباكة",
                actorName: "الكابتن",
                isSubOrder: true,
                role: "customer",
              });
              if (fx) emitOrderFx(fx);
            }}
            className="harfaa-tap h-11 rounded-xl bg-[#e3f6f3] px-3 text-xs font-bold text-[#0a524c] ring-1 ring-[#0a524c]/30"
          >
            تجربة تحديث طلب فرعي
          </button>
        </div>
      </div>

      <div className="px-4 py-4 border-t border-line/60">
        <h3 className="text-sm font-extrabold text-[#10233d]">استوديو رنات حرفة</h3>
        <p className="mt-1 text-xs text-stone">الرنة أعلى، وتستمر ثلاثين ثانية هي عمر الطلب حتى ينتبه الكابتن إن كان غافلاً.</p>
        <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2">
          {RINGTONES.map((tone) => (
            <div
              key={tone.id}
              onClick={() => {
                setRingtone(tone.id);
                void primeAudio().then(() => {
                  if (!useApp.getState().sounds) previewOrderRingtone();
                });
                navigator.vibrate?.([300, 150, 300, 150, 500]);
                resetOrderFxDedupe();
                emitOrderFx(
                  buildNewOrderFx({
                    orderId: `tone-${Date.now()}`,
                    tradeName: tone.label,
                    customerName: "تجربة الرنة",
                    isSubOrder: false,
                    role: "captain",
                  }),
                );
              }}
              className={cn(
                "harfaa-tap flex cursor-pointer items-center justify-between rounded-2xl p-3.5 transition-all",
                ringtone === tone.id
                  ? "bg-[#146c36] text-white shadow-sm ring-2 ring-[#146c36]"
                  : "bg-white text-[#10233d] ring-1 ring-line hover:bg-sand/30"
              )}
            >
              <div>
                <p className="text-xs font-bold">{tone.label}</p>
                <p className={cn("mt-0.5 text-[11px]", ringtone === tone.id ? "text-white/80" : "text-stone")}>{tone.desc}</p>
              </div>
              <span className={cn("rounded-full px-2.5 py-1 text-[10px] font-extrabold", ringtone === tone.id ? "bg-white text-[#146c36]" : "bg-sand text-stone")}>
                {ringtone === tone.id ? "مفعلة ✓" : "اختيار"}
              </span>
            </div>
          ))}
        </div>
      </div>
      <div className="flex items-center justify-between gap-3 px-4 py-3.5">
        <span className="flex items-center gap-3">
          <IconBubble>
            <Bell className="size-4" />
          </IconBubble>
          <span>
            <span className="block font-semibold">الرجاج</span>
            <span className="block text-sm text-stone">يهتز الهاتف عند وصول طلب للكابتن.</span>
          </span>
        </span>
        <button
          type="button"
          role="switch"
          aria-checked={vibrate === true}
          onClick={() => setVibrate(vibrate !== true)}
          className={cn("h-8 w-14 rounded-full p-1", vibrate ? "bg-[#146c36]" : "bg-[#c62828]")}
        >
          <span className={cn("block size-6 rounded-full bg-paper shadow", vibrate ? "ms-auto" : "me-auto")} />
        </button>
      </div>
    </Group>
  );

  const account = (
    <Group title="حساب الزبون">
      <div className="px-4 py-3.5">
        <span className="flex items-center gap-3">
          <IconBubble>
            <Phone className="size-4" />
          </IconBubble>
          <span>
            <span className="block font-semibold">رقمك</span>
            {registered ? (
              <span className="block text-sm text-stone">
                {name} · <span dir="ltr">{phone}</span>
              </span>
            ) : (
              <span className="block text-sm text-stone">ما مسجّل. الأيقونات تبقى مقفلة.</span>
            )}
          </span>
        </span>
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" onClick={() => openGate()} className="h-11 rounded-xl bg-[#1a4f86] px-4 text-sm font-semibold text-white">
            {registered ? "تبديل الرقم" : "سجّل رقمك"}
          </button>
          {registered && (
            <button
              type="button"
              disabled={logoutBusy}
              onClick={() => {
                const clean = phone.replace(/\s/g, "");
                setLogoutBusy(true);
                void signOutAccount({ data: { phone: clean, deviceKey: deviceKey("customer"), release: true } })
                  .catch(() => undefined)
                  .finally(() => {
                    forgetEdition("customer");
                    register("", "");
                    setLogoutBusy(false);
                  });
              }}
              className="h-11 rounded-xl px-4 text-sm font-semibold text-[#c62828] ring-1 ring-[#c62828] disabled:opacity-60"
            >
              {logoutBusy ? "جارٍ الخروج..." : "إلغاء التسجيل"}
            </button>
          )}
        </div>
        <ProfileFile role="customer" />
      </div>
      <div className="border-t border-line/50 px-4 py-3.5">
        <span className="flex items-center gap-3">
          <IconBubble>
            <Share2 className="size-4" />
          </IconBubble>
          <span>
            <span className="block font-semibold">شارك النسخة الكاملة</span>
            <span className="block text-sm text-stone">المستلم يختار: زبون أو كابتن.</span>
          </span>
        </span>
        <button
          type="button"
          onClick={() =>
            void shareFullApp()
              .then((result) => setShareNote(result === "copied" ? "اننسخ الرابط." : ""))
              .catch(() => setShareNote(""))
          }
          className="mt-3 h-11 w-full rounded-xl bg-[#1a4f86] text-sm font-semibold text-white"
        >
          مشاركة الرابط
        </button>
        {shareNote && <p className="mt-2 text-sm text-stone">{shareNote}</p>}
      </div>
    </Group>
  );

  const captainBlock = (
    <Group title="حساب الكابتن">
      {captain && (
        <div className="px-4 pt-3">
          <ProfileFile role="captain" />
        </div>
      )}
      {captain && (
        <Link to="/captain/earn" className="mx-4 mt-3 flex h-12 items-center justify-between rounded-2xl bg-[#123a66] px-3 text-sm font-bold text-white">
          <span>المستحقات والأرباح</span>
          <Wallet className="size-5 text-[#f0c014]" />
        </Link>
      )}
      {captain && (
        <div className="grid min-w-0 gap-3 border-t border-line/50 px-4 py-3.5">
          <details className="rounded-2xl bg-white ring-1 ring-line">
            <summary className="cursor-pointer list-none px-3 py-3 text-sm font-bold [&::-webkit-details-marker]:hidden">المستمسكات والصورة الرسمية</summary>
            <div className="px-2 pb-2"><VehiclePapers captain={captain} /></div>
          </details>
          <RadarSwitches />
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setAvailable(true)}
              className={cn("h-12 rounded-xl text-sm font-bold", captain.available ? "bg-[#146c36] text-white" : "text-ink ring-1 ring-line")}
            >
              {t("settings.on")}
            </button>
            <button
              type="button"
              onClick={() => setAvailable(false)}
              className={cn("h-12 rounded-xl text-sm font-bold", captain.available ? "text-ink ring-1 ring-line" : "bg-[#c62828] text-white")}
            >
              {t("settings.off")}
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link to="/captain" className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#1a4f86] px-4 text-sm font-semibold text-white">
              <Wrench className="size-4" />
              لوحة الكابتن
            </Link>
          </div>
        </div>
      )}
      <div className="border-t border-line/50 px-4 py-3.5">
        {!captain && (captainForm ? <CaptainRegister /> : (
          <button type="button" onClick={() => setCaptainForm(true)} className="h-12 w-full rounded-xl bg-[#146c36] font-semibold text-white">
            تسجيل الكابتن
          </button>
        ))}
        {captain && (
          <button
            type="button"
            disabled={logoutBusy}
            onClick={() => {
              const clean = captain.phone.replace(/\s/g, "");
              setLogoutBusy(true);
              void (async () => {
                const key = /^07\d{9}$/.test(clean)
                  ? await captainDeviceKey(clean).catch(() => deviceKey("captain"))
                  : deviceKey("captain");
                await signOutAccount({ data: { phone: clean, deviceKey: key, release: true } }).catch(() => undefined);
              })().finally(() => {
                forgetEdition("captain");
                setCaptain(null);
                setCaptainForm(false);
                setLogoutBusy(false);
              });
            }}
            className="mt-2 h-11 w-full rounded-xl text-sm font-bold text-[#c62828] ring-1 ring-[#c62828] disabled:opacity-60"
          >
            {logoutBusy ? "جارٍ تسجيل الخروج..." : "تسجيل خروج الكابتن"}
          </button>
        )}
      </div>
    </Group>
  );

  const pay = captainMode ? null : (
    <Group title="الدفع والوصولات">
      <div className="px-4 py-3.5">
        <h3 className="font-semibold">الوصولات</h3>
        {payments.length === 0 ? (
          <p className="mt-1 text-sm text-stone">لا يوجد إيصال بعد. الدفع من صفحة الحرفي.</p>
        ) : (
          <ul className="mt-2 grid gap-2">
            {payments.map((payItem) => (
              <li key={payItem.id}>
                <Link to="/receipt/$id" params={{ id: payItem.id }} className="flex items-center justify-between gap-3 rounded-xl bg-[#e7f1fa] px-3 py-2 text-sm font-semibold">
                  <span>{payItem.makerName}</span>
                  <span dir="ltr">{payItem.id}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Group>
  );

  const about = (
    <Group title="حرفة">
      <details className="group">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-sm font-semibold [&::-webkit-details-marker]:hidden">
          <span>من نحن · الإصدارات · الشروط</span>
          <span className="text-stone transition group-open:rotate-180">▾</span>
        </summary>
        <div className="space-y-3 border-t border-line/50 px-4 py-3 text-xs leading-5 text-stone">
          <p>
            <span className="font-semibold text-ink">{t("about.who")}. </span>
            {t("about.whoBody")}
          </p>
          <a
            href={waHref(null, `مرحباً فريق حرفة. أستخدم ${captainMode ? "نسخة الكابتن" : "نسخة الزبون"} إصدار ${APP_VERSION}`)}
            target="_blank"
            rel="noreferrer"
            className="inline-flex h-9 items-center rounded-lg bg-[#1a4f86] px-3 text-xs font-semibold text-white"
          >
            {t("about.contact")}
          </a>
          <ul className="grid gap-1">
            {APP_RELEASES.map((item) => (
              <li key={item.version}>
                <span className="font-bold text-ink">{item.version}</span> — {item.note}
              </li>
            ))}
          </ul>
          <p>
            <Link to="/privacy" className="font-bold text-[#123a66]">سياسة الخصوصية</Link>
            {" · "}
            <Link to="/terms" className="font-bold text-[#123a66]">شروط الاستخدام</Link>
            {" · "}
            <Link to="/refund" className="font-bold text-[#123a66]">رد الأموال</Link>
          </p>
          <p>
            <span className="font-semibold text-ink">{t("about.terms")}. </span>
            {t("about.termsBody")}
          </p>
          <p>{t("settings.rights")}</p>
        </div>
      </details>
    </Group>
  );

  return (
    <Shell>
      <header className="rounded-2xl bg-paper px-4 py-3 text-ink ring-1 ring-line">
        <p className="text-xs text-stone">
          {t("about.version")} {APP_VERSION}
        </p>
        <h1 className="text-base font-bold">{captainMode ? t("edition.captain") : "الإعدادات"}</h1>
        <p className="truncate text-xs text-stone">{captainMode && captain?.phone ? `${captain.name} · ${captain.phone}` : registered ? `${name} · ${phone}` : "سجّل رقمك حتى يكتمل الحساب"}</p>
        {publicCode ? <p dir="ltr" className="truncate text-xs text-stone">الرمز التعريفي: {publicCode}</p> : null}
      </header>
      {!captainMode && (
        <nav className="mt-3 overflow-hidden rounded-2xl bg-paper ring-1 ring-line">
          <Link to="/wallet" className="flex h-11 items-center px-4 text-sm font-bold text-ink">محفظتي</Link>
          <Link to="/saved" className="flex h-11 items-center border-t border-line px-4 text-sm font-bold text-ink">المحفوظ</Link>
        </nav>
      )}

      <details
        id="profile"
        className="group mt-3 overflow-hidden rounded-2xl bg-paper text-ink ring-1 ring-line"
      >
        <summary className="harfaa-tap flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3.5 [&::-webkit-details-marker]:hidden">
          <span className="flex min-w-0 items-center gap-3">
            <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-[#123a66] text-white">
              <HarfaaProfileIcon className="size-5" />
            </span>
            <span className="min-w-0">
              <span className="block truncate text-sm font-bold">الملف الشخصي ومراسلة فريق حرفة</span>
              <span className="block truncate text-xs text-stone">
                {captainMode
                  ? "معلوماتك الكاملة، استمارة الهوية، ومراسلة الإدارة مباشرة داخل الإعدادات"
                  : "معلوماتك الشخصية، التعديل السريع، ومراسلة فريق حرفة مباشرة داخل الإعدادات"}
              </span>
            </span>
          </span>
          <span className="shrink-0 text-sm text-stone transition group-open:rotate-180">▾</span>
        </summary>
        <div className="border-t border-line/50 p-3.5">
          <UserProfilePanel embedded />
        </div>
      </details>

      <AdminMail />
      {!captainMode && (
        <>
          <Fold title="ملاحظات">
            <p className="text-sm leading-6 text-stone">يُحدَّد السعر بينك وبين الحرفي قبل أن يبدأ العمل.</p>
            <p className="mt-2 text-sm leading-6 text-stone">من البصرة إلى الموصل وأربيل، نفس الحِرف. التجربة مجانية، والأجرة اتفاق بين الطرفين.</p>
            <Link to="/refund" className="mt-2 inline-block text-sm font-bold text-[#1a4f86]">رد الأموال</Link>
          </Fold>
          <Fold title="إذا عندك حرفة">
            <p className="text-sm leading-6 text-stone">إذا سجلت خروجاً أو مسحت التطبيق تُمسح بقايا الرقم من هذا الجهاز وتقدر تسجّل من جديد، حتى من جهاز آخر. للكابتن حدّد الحرفة. الاسم الكامل والعمر والعنوان يراها فريق حرفة، والزبون يكفيه اسم أو كنية.</p>
            <Link to="/captain" className="mt-3 inline-flex h-11 items-center rounded-xl bg-[#10233d] px-4 text-sm font-bold text-white">تطبيق كابتن حرفة</Link>
          </Fold>
        </>
      )}
      {!captainMode && (
      <>
      <Fold title="الأمان">
        <p className="text-sm leading-6 text-stone">الرقم السري يُفحص على الخادم فقط، ويُقفل مؤقتاً بعد المحاولات الخاطئة ويزيد القفل كلما تكررت. الرسائل تُنظَّف من الرموز الضارة. لا يُحفظ رقم البطاقة داخل التطبيق. استخدم التطبيق من الرابط الرسمي فقط.</p>
      </Fold>
      <Fold title="تثبيت على آيفون">
        <p className="text-sm leading-6 text-stone">من سفاري افتح الرابط ثم المشاركة ثم «إضافة إلى الشاشة الرئيسية». www.harfaa.com تثبت نسخة الزبون. www.harfaa.com/captain تثبت نسخة الكابتن. كل أيقونة تبقى على نسختها.</p>
      </Fold>
      </>
      )}

      {!captainMode && (
      <Group title="تنبيهات FCM">
        <FcmSwitch phone={phone} captain={captainMode && captain ? captain : null} />
      </Group>
      )}
      <AccountSecurityCard
        phone={((captainMode ? captain?.phone : phone) || phone).replace(/\s/g, "")}
        kind={captainMode ? "captain" : "customer"}
        onClearDevice={clearDevice}
      />
      {captainMode ? (
        <>
          {captainBlock}
          {look}
        </>
      ) : (
        <>
          {account}
          {look}
        </>
      )}
      {!captainMode && (
      <Fold title="الأمان والمساعدة">
        <SafetyCard role="customer" />
      </Fold>
      )}
      {pay}
      <div className="mt-4">
        <HarfaaRadioStudio />
      </div>
      {about}
      <div className="mt-6 grid gap-2 pb-4">
        {deleteAsk ? (
          <div className="grid gap-2">
            <textarea
              value={deleteReason}
              onChange={(event) => setDeleteReason(event.target.value.slice(0, 180))}
              placeholder="سبب الحذف"
              className="min-h-20 rounded-2xl bg-white px-3 py-2 text-sm text-ink ring-1 ring-line"
            />
            <select value={deleteScope} onChange={(event) => setDeleteScope(event.target.value)} className="h-11 rounded-2xl bg-white px-3 text-sm font-bold text-ink ring-1 ring-line">
              <option value="account">حذف الحساب نهائياً</option>
              <option value="messages">حذف المحادثات فقط</option>
              <option value="location">حذف الموقع فقط</option>
              <option value="files">حذف الصور والملفات فقط</option>
              <option value="profile">حذف بيانات الملف دون إغلاق الحساب</option>
            </select>
            <button
              type="button"
              disabled={deleteBusy}
              onClick={() => void removeAccount()}
              className="flex h-12 items-center justify-center gap-2 rounded-2xl bg-[#9f1d1d] text-sm font-bold text-white disabled:opacity-50"
            >
              <Trash2 className="size-4" />
              {deleteBusy ? "جارٍ الإرسال…" : "إرسال طلب الحذف"}
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => { setDeleteAsk(true); setDeleteNote(""); }}
            className="flex h-12 items-center justify-center gap-2 rounded-2xl bg-white text-sm font-bold text-[#9f1d1d] ring-1 ring-[#9f1d1d]/40"
          >
            <Trash2 className="size-4" />
            طلب حذف الحساب
          </button>
        )}
        {deleteAsk && !deleteBusy ? (
          <button type="button" onClick={() => setDeleteAsk(false)} className="h-11 text-sm font-bold text-stone">تراجع</button>
        ) : null}
        {deleteNote ? <p className="text-center text-sm font-bold text-[#9f1d1d]">{deleteNote}</p> : null}
        <button
          type="button"
          onClick={() => {
            stopAlarm();
            if (exitAppDirectly()) return;
            setAway(true);
            window.setTimeout(() => window.close(), 240);
          }}
          className="flex h-12 items-center justify-center gap-2 rounded-2xl bg-[#1c1712] text-sm font-bold text-white"
        >
          <LogOut className="size-4" />
          خروج
        </button>
        <div className="flex items-center justify-center gap-4 rounded-2xl bg-paper px-3 py-3 text-sm">
          <Link to="/terms" className="font-bold text-copper underline">حدود المسؤولية</Link>
          <Link to="/refund" className="font-bold text-copper underline">رد الأموال</Link>
          <button
            type="button"
            onClick={() => setSupportOpen(true)}
            className="flex items-center gap-1.5 font-bold text-ink hover:text-[#123a66]"
          >
            <span className="grid size-6 place-items-center rounded-full bg-[#f0c014] text-[#123a66] font-extrabold text-xs shadow-xs ring-1 ring-[#123a66]/20">؟</span>
            <span className="text-xs">الدعم العام</span>
          </button>
        </div>
        <GeneralSupportModal open={supportOpen} onOpenChange={setSupportOpen} />
      </div>
    </Shell>
  );
}

function AccountSecurityCard({
  phone,
  kind,
  onClearDevice,
}: {
  phone: string;
  kind: "customer" | "captain";
  onClearDevice: () => void;
}) {
  const registered = isIraqiPhone(phone);
  const [status, setStatus] = useState<{
    verified: boolean;
    sessionActive: boolean;
    boundDevices: number;
    activeSessions: number;
    exclusive: boolean;
    deviceLockEnabled?: boolean;
  } | null>(null);
  const [checking, setChecking] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [deviceNote, setDeviceNote] = useState("");

  const resolveKey = useCallback(async () => {
    if (kind === "captain" && registered) {
      return captainDeviceKey(phone).catch(() => deviceKey("captain"));
    }
    return deviceKey(kind);
  }, [kind, phone, registered]);

  const verifySession = useCallback(async () => {
    if (!registered) {
      setStatus(null);
      return;
    }
    setChecking(true);
    try {
      const key = await resolveKey();
      const row = await checkSessionStatus({ data: { phone, deviceKey: key } });
      setStatus(row);
    } catch {
      setStatus(null);
    } finally {
      setChecking(false);
    }
  }, [phone, registered, resolveKey]);

  useEffect(() => {
    void verifySession();
  }, [verifySession]);

  return (
    <Group title="أمان الحساب والجلسة" open={registered}>
      <div className="space-y-3 px-4 py-3.5">
        <div className="flex items-start gap-3">
          <IconBubble>
            <ShieldCheck className="size-4" />
          </IconBubble>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold">
              {kind === "captain" ? "حماية حساب الكابتن" : "حماية حساب الزبون"}
            </p>
            <p className="mt-1 text-xs leading-5 text-stone">
              المصادقة تعتمد على عاملين: رقم الهاتف العراقي ومفتاح جهاز مشفّر مع جلسة خادم موقّعة لا يقرؤها المتصفح.
            </p>
          </div>
        </div>

        {registered ? (
          <div className="grid gap-2 rounded-2xl bg-sand/60 p-3 text-xs ring-1 ring-line/60">
            <div className="flex items-center justify-between gap-2">
              <span className="text-stone">ربط هذا الجهاز</span>
              <span className={cn("font-bold", status?.verified ? "text-[#146c36]" : "text-[#9f1d1d]")}>
                {checking ? "جارٍ التحقق..." : status?.verified ? "جهاز موثّق ومرتبط" : "يحتاج تأكيد الجهاز"}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-stone">جلسة الخادم</span>
              <span className={cn("font-bold", status?.sessionActive ? "text-[#146c36]" : "text-stone")}>
                {checking ? "..." : status?.sessionActive ? "نشطة وموقّعة (HttpOnly)" : "غير مفعّلة"}
              </span>
            </div>
            {status?.verified && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-stone">الأجهزة المرتبطة</span>
                <span className="font-bold text-ink">
                  {status.deviceLockEnabled === true && status.exclusive ? "هذا الجهاز فقط (مؤمَّن)" : `${status.boundDevices} أجهزة`}
                </span>
              </div>
            )}
          </div>
        ) : (
          <p className="rounded-xl bg-sand/50 px-3 py-2 text-xs text-stone">
            سجّل رقمك أولاً لتفعيل ربط الجهاز وحماية الجلسة.
          </p>
        )}

        {registered && (
          <div className="grid gap-2">
            <button
              type="button"
              disabled={checking}
              onClick={() => void verifySession()}
              className="h-10 w-full rounded-xl bg-[#e7f1fa] text-xs font-bold text-[#123a66] disabled:opacity-60"
            >
              {checking ? "جارٍ الفحص..." : "إعادة التحقق من صحة الجلسة"}
            </button>
          </div>
        )}

        <div className="border-t border-line/50 pt-3">
          {!confirmClear ? (
            <button
              type="button"
              onClick={() => {
                setDeviceNote("");
                setConfirmClear(true);
              }}
              className="flex h-11 w-full items-center justify-center gap-2 rounded-xl text-sm font-bold text-[#c62828] ring-1 ring-[#c62828]"
            >
              <Trash2 className="size-4" />
              مسح بيانات هذا الجهاز وإنهاء الجلسة
            </button>
          ) : (
            <div className="grid gap-2 rounded-2xl bg-[#fdeeee] p-3 ring-1 ring-[#c62828]/30">
              <p className="text-xs font-bold text-[#9f1d1d]">
                تأكيد مسح الرقم وإلغاء جلسة هذا الجهاز من الخادم؟ يمكنك التسجيل من جديد لاحقاً.
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={clearing}
                  onClick={() => {
                    setClearing(true);
                    void (async () => {
                      if (registered) {
                        const key = await resolveKey();
                        await signOutAccount({ data: { phone, deviceKey: key, release: true } }).catch(() => undefined);
                      } else {
                        await signOutAccount({ data: {} }).catch(() => undefined);
                      }
                    })().finally(() => {
                      onClearDevice();
                      setStatus(null);
                      setConfirmClear(false);
                      setClearing(false);
                      setDeviceNote("تم إنهاء الجلسة ومسح بيانات هذا الجهاز.");
                    });
                  }}
                  className="h-10 rounded-xl bg-[#c62828] text-xs font-bold text-white disabled:opacity-60"
                >
                  {clearing ? "جارٍ المسح..." : "نعم، امسح الآن"}
                </button>
                <button
                  type="button"
                  disabled={clearing}
                  onClick={() => setConfirmClear(false)}
                  className="h-10 rounded-xl bg-white text-xs font-bold text-ink ring-1 ring-line"
                >
                  إلغاء
                </button>
              </div>
            </div>
          )}
          <p className="mt-2 text-center text-xs text-stone">يُلغي الجلسة على الخادم ويمسح بيانات هذا الجهاز.</p>
          {deviceNote && <p className="mt-2 text-center text-xs font-bold text-[#146c36]">{deviceNote}</p>}
        </div>
      </div>
    </Group>
  );
}

function AdminMail() {
  const role = useApp((s) => s.role);
  const trialOpen = useApp((s) => s.trialOpen);
  const phone = useApp((s) => (s.role === "captain" ? s.captain?.phone : s.phone) ?? "");
  const captainMode = role === "captain";
  const brand = useBrand();
  const guideRole = captainMode ? "captain" : "customer";
  const guide = trialOpen === false ? null : dailyGuide(guideRole);
  const guideId = dailyGuideId(guideRole);
  const [guideHidden, setGuideHidden] = useState(() => isLocalNoticeDismissed(guideId));
  const [rows, setRows] = useState<{ id: string; title: string; body: string; at: number; tone?: AdminNoticeTone }[]>([]);
  const [busyId, setBusyId] = useState("");
  const [clearingAll, setClearingAll] = useState(false);
  const [openMail, setOpenMail] = useState(() => typeof window !== "undefined" && window.location.hash === "#admin-mail");

  const resolveKey = useCallback(
    (clean: string) =>
      captainMode ? captainDeviceKey(clean).catch(() => deviceKey("captain")) : Promise.resolve(deviceKey("customer")),
    [captainMode],
  );

  useEffect(() => {
    setGuideHidden(isLocalNoticeDismissed(guideId));
  }, [guideId]);

  useEffect(() => {
    if (typeof window !== "undefined" && window.location.hash === "#admin-mail") {
      setOpenMail(true);
    }
  }, []);

  useEffect(() => {
    const clean = phone.replace(/\s/g, "");
    if (!/^07\d{9}$/.test(clean)) {
      setRows([]);
      return;
    }
    let alive = true;
    const load = () => {
      void resolveKey(clean)
        .then((key) => listNotices({ data: { phone: clean, deviceKey: key } }))
        .then((next) => {
          if (alive) setRows(next);
        })
        .catch(() => {
          if (alive) setRows([]);
        });
    };
    load();
    window.addEventListener("harfaa-push", load);
    return () => {
      alive = false;
      window.removeEventListener("harfaa-push", load);
    };
  }, [phone, resolveKey]);

  const showGuide = Boolean(guide && !guideHidden);
  const count = rows.length + (showGuide ? 1 : 0);
  const hasDeficiency = rows.some((row) => classifyAdminNoticeTone(row) === "deficiency");
  const cleanPhone = phone.replace(/\s/g, "");

  async function removeServerNotice(id: string) {
    if (!/^07\d{9}$/.test(cleanPhone) || busyId) return;
    setBusyId(id);
    try {
      const key = await resolveKey(cleanPhone);
      await deleteNotice({ data: { phone: cleanPhone, deviceKey: key, id } });
      setRows((prev) => prev.filter((item) => item.id !== id));
    } catch {
      /* تعذر مسح الرسالة الآن، تبقى محفوظة */
    } finally {
      setBusyId("");
    }
  }

  async function clearAllNotices() {
    if (clearingAll) return;
    setClearingAll(true);
    try {
      if (showGuide) {
        dismissLocalNotice(guideId);
        setGuideHidden(true);
      }
      if (/^07\d{9}$/.test(cleanPhone) && rows.length > 0) {
        const key = await resolveKey(cleanPhone);
        await clearNotices({ data: { phone: cleanPhone, deviceKey: key } });
        setRows([]);
      }
    } catch {
      /* تعذر مسح الكل الآن */
    } finally {
      setClearingAll(false);
    }
  }

  const emblemSrc = markSrc(captainMode, brand);

  return (
    <details
      id="admin-mail"
      open={openMail}
      onToggle={(event) => setOpenMail(event.currentTarget.open)}
      className="group mt-3 overflow-hidden rounded-2xl bg-paper text-ink ring-1 ring-line"
    >
      <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-4 py-3 font-bold [&::-webkit-details-marker]:hidden">
        <span className="flex min-w-0 items-center gap-2.5">
          <img
            src={emblemSrc}
            alt="شعار حرفة"
            width={28}
            height={28}
            className="size-7 shrink-0 rounded-lg object-cover ring-1 ring-[#f0c014]/80"
          />
          <span className="truncate">رسائل الإدارة</span>
          {hasDeficiency && (
            <span className="rounded-md bg-[#d01212] px-2 py-0.5 text-[11px] font-bold text-white">
              نقص في الحساب
            </span>
          )}
        </span>
        <span className="flex shrink-0 items-center gap-2 text-sm text-stone">
          {count > 0 ? (
            <span
              className={cn(
                "inline-flex min-w-6 items-center justify-center rounded-full px-2 py-0.5 text-xs font-bold text-white",
                hasDeficiency ? "bg-[#9f1d1d]" : "bg-[#123a66]",
              )}
            >
              {count}
            </span>
          ) : null}
          <span className="transition group-open:rotate-180">▾</span>
        </span>
      </summary>
      <div className="border-t border-line/50 px-4 py-3 text-sm leading-6">
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-stone">رسائل بشعار إدارة حرفة — يمكنك مسحها أو تركها.</p>
          {count > 1 && (
            <button
              type="button"
              disabled={clearingAll}
              onClick={() => void clearAllNotices()}
              className="inline-flex h-8 items-center gap-1 rounded-lg bg-[#fdeeee] px-2.5 text-xs font-bold text-[#9f1d1d] ring-1 ring-[#c62828]/30 disabled:opacity-60"
            >
              <Trash2 className="size-3.5" />
              {clearingAll ? "جارٍ المسح..." : "مسح الكل"}
            </button>
          )}
        </div>

        {showGuide && guide && (
          <article className="rounded-xl bg-[#123a66] px-3 py-2.5 text-white ring-1 ring-white/15">
            <div className="flex items-start justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <img
                  src={emblemSrc}
                  alt="شعار حرفة"
                  width={32}
                  height={32}
                  className="size-8 shrink-0 rounded-lg bg-white/15 object-cover ring-1 ring-[#f0c014]/75"
                />
                <div className="min-w-0">
                  <p className="text-[11px] font-bold text-white/80">إدارة فريق حرفة · تتجدد كل ٢٤ ساعة</p>
                  <p className="text-sm font-bold">{guide.title}</p>
                </div>
              </div>
              <button
                type="button"
                aria-label="مسح الرسالة"
                onClick={() => {
                  dismissLocalNotice(guideId);
                  setGuideHidden(true);
                }}
                className="inline-flex h-7 shrink-0 items-center gap-1 rounded-lg bg-black/20 px-2 text-[11px] font-bold text-white hover:bg-black/30"
              >
                <Trash2 className="size-3" />
                مسح
              </button>
            </div>
            <p className="mt-1.5 text-xs leading-5 text-white/95">{guide.body}</p>
          </article>
        )}

        {rows.map((row) => {
          const isRed = classifyAdminNoticeTone(row) === "deficiency";
          const deletingThis = busyId === row.id;
          return (
            <article
              key={row.id}
              className={cn(
                "mt-2 rounded-xl px-3 py-2.5 text-white ring-1",
                isRed ? "bg-[#9f1d1d] ring-white/25" : "bg-[#123a66] ring-white/15",
              )}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <img
                    src={emblemSrc}
                    alt="شعار حرفة"
                    width={32}
                    height={32}
                    className="size-8 shrink-0 rounded-lg bg-white/15 object-cover ring-1 ring-[#f0c014]/75"
                  />
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold text-white/80">
                      إدارة حرفة{isRed ? " · نقص في الحساب" : " · رسالة إدارية"}
                    </p>
                    <p className="text-sm font-bold">{row.title}</p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={deletingThis}
                  aria-label={`مسح رسالة ${row.title}`}
                  onClick={() => void removeServerNotice(row.id)}
                  className="inline-flex h-7 shrink-0 items-center gap-1 rounded-lg bg-black/25 px-2 text-[11px] font-bold text-white hover:bg-black/35 disabled:opacity-60"
                >
                  <Trash2 className="size-3" />
                  {deletingThis ? "…" : "مسح"}
                </button>
              </div>
              <p className="mt-1.5 text-xs leading-5 text-white/95">{row.body}</p>
            </article>
          );
        })}

        {count === 0 && <p className="text-stone">لا توجد رسالة من إدارة فريق حرفة.</p>}
      </div>
    </details>
  );
}

function FcmSwitch({ phone, captain }: { phone: string; captain: { phone: string; tradeId: string; cityId: string } | null }) {
  const [on, setOn] = useState(false);
  const [note, setNote] = useState("");
  useEffect(() => {
    setOn(typeof Notification !== "undefined" && Notification.permission === "granted");
  }, []);
  async function enable() {
    const who = captain ?? { phone, cityId: useApp.getState().cityId };
    if (!/^07\d{9}$/.test(who.phone)) {
      setNote("سجّل رقمك أولاً حتى يصل تنبيه FCM لهذا الحساب.");
      return;
    }
    const result = captain ? await enableCaptainPush(captain, false) : await enableLivePush(who, false);
    const ok = result === "on";
    setOn(ok || (typeof Notification !== "undefined" && Notification.permission === "granted"));
    setNote(ok ? "التنبيه مربوط بهذا الحساب." : "تعذر تحديث الربط. أعد المحاولة.");
  }
  return (
    <div className="px-4 py-3.5">
      <div className="flex items-center justify-between gap-3">
        <span>
          <span className="block font-semibold">تنبيهات FCM</span>
          <span className="block text-sm text-stone">إشعار على شاشة القفل عند طلب جديد أو تحديث الرحلة</span>
        </span>
        <button type="button" role="switch" aria-checked={on} onClick={() => void enable()} className={cn("h-8 w-14 rounded-full p-1", on ? "bg-[#146c36]" : "bg-[#c62828]")}>
          <span className={cn("block size-6 rounded-full bg-paper shadow", on ? "ms-auto" : "me-auto")} />
        </button>
      </div>
      {note ? <p className="mt-2 text-xs font-bold text-stone">{note}</p> : null}
    </div>
  );
}

function Group({ title, children, open = false }: { title: string; children: ReactNode; open?: boolean }) {
  return (
    <details open={open} className="group mt-2 overflow-hidden rounded-2xl bg-paper text-ink ring-1 ring-line">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-3 py-2.5 text-sm font-bold [&::-webkit-details-marker]:hidden">
        <span>{title}</span>
        <span className="text-stone transition group-open:rotate-180">▾</span>
      </summary>
      <div className="border-t border-line/50">{children}</div>
    </details>
  );
}

function Fold({ title, children }: { title: string; children: ReactNode }) {
  return (
    <details className="group mt-3 overflow-hidden rounded-2xl bg-paper text-ink ring-1 ring-line">
      <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 font-bold [&::-webkit-details-marker]:hidden">
        <span>{title}</span>
        <span className="text-stone transition group-open:rotate-180">▾</span>
      </summary>
      <div className="border-t border-line/50 px-4 py-3">{children}</div>
    </details>
  );
}

function IconBubble({ children }: { children: ReactNode }) {
  return <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-[#e7f1fa] text-[#1a4f86]">{children}</span>;
}

function Block({ icon, label, hint, children }: { icon: ReactNode; label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="border-b border-line/50 px-4 py-3.5">
      <span className="flex items-center gap-3">
        <IconBubble>{icon}</IconBubble>
        <span>
          <span className="block font-semibold">{label}</span>
          {hint && <span className="block text-sm text-stone">{hint}</span>}
        </span>
      </span>
      <div className="mt-3">{children}</div>
    </div>
  );
}

function Choice<T extends string>({
  value,
  options,
  onPick,
}: {
  value: T;
  options: { id: T; label: string }[];
  onPick: (id: T) => void;
}) {
  return (
    <div className="grid grid-cols-3 gap-2">
      {options.map((item) => (
        <button
          key={item.id}
          type="button"
          onClick={() => onPick(item.id)}
          className={cn("h-11 rounded-xl text-sm font-semibold", value === item.id ? "bg-[#1a4f86] text-white" : "bg-[#e7f1fa] text-[#1a4f86]")}
        >
          {item.label}
        </button>
      ))}
    </div>
  );
}
