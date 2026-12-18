export type AdminNoticeTone = "deficiency" | "ok";

export type NoticeInput = {
  id?: string | null;
  title?: string | null;
  body?: string | null;
  tone?: string | null;
};

const POSITIVE_ONLY_RE =
  /(تمت الموافقة|وافق فريق حرفة|تم تأكيد شحن|تم شحن محفظتك|تم استلام دفع|تم الدفع|تفعيل حسابك في حرفة بنجاح|أهلاً بك بيننا)/;

const DEFICIENCY_ID_PREFIXES = [
  "renew-",
  "join-gap-",
  "join-fix-",
  "join-no-",
  "papers-no-",
  "resident-no-",
  "lock-",
  "idexp-",
  "n-",
  "wallet-closed",
];

const DEFICIENCY_KEYWORDS_RE =
  /(ناقص|نقص|تعديل الحساب|حدّث معلوماتك|حدث معلوماتك|حُذفت معلوماتك|حذفت معلوماتك|الوثائق الرسمية|وثائق رسمية|تزويدنا|أكملها|غير مكتمل|المستمسكات|منتهٍ|يقترب من الانتهاء|جدّد ملفك|صحّح|تصحيح|أعد إرسال|أعد الرفع|أعد التوثيق|أعد التسجيل|مخالف|رفض فريق حرفة|تم رفض|رُفضت|مقفل|مغلق|أُمّن حسابك|تحتاج استمارة|ملاحظة حول استمارة|غير معتمد|خلل|إيقاف الحساب|تعليق الحساب|محظور|بانتظار الوثائق|ارفق الوثائق|أرفق الوثائق)/;

const STRONG_OVERRIDE_DEFICIENCY_RE =
  /(ناقص|نقص|رُفضت|رفض فريق حرفة|تم رفض|مخالف|حُذفت معلوماتك|تزويدنا|صحّح|تصحيح|تحتاج استمارة|مقفل|مغلق|محظور|أعد إرسال|أعد الرفع)/;

export function classifyAdminNoticeTone(input: NoticeInput): AdminNoticeTone {
  if (input.tone === "deficiency" || input.tone === "red") return "deficiency";
  if (input.tone === "ok" || input.tone === "green") return "ok";

  const id = String(input.id ?? "").trim().toLowerCase();
  const title = String(input.title ?? "").replace(/\s+/g, " ").trim();
  const body = String(input.body ?? "").replace(/\s+/g, " ").trim();
  const text = `${title} ${body}`.trim();

  if (id && DEFICIENCY_ID_PREFIXES.some((prefix) => id.startsWith(prefix))) {
    return "deficiency";
  }

  if (id.startsWith("why-")) {
    return STRONG_OVERRIDE_DEFICIENCY_RE.test(text) ? "deficiency" : "ok";
  }

  if (POSITIVE_ONLY_RE.test(text) && !STRONG_OVERRIDE_DEFICIENCY_RE.test(text)) {
    return "ok";
  }

  if (DEFICIENCY_KEYWORDS_RE.test(text)) {
    return "deficiency";
  }

  return "ok";
}

const DISMISSED_GUIDES_KEY = "harfaa-dismissed-guides-v1";
const HIDDEN_PING_KEY = "harfaa-hidden-pings-v1";

export function dailyGuideId(role: "captain" | "customer", now = Date.now()) {
  const day = Math.floor(now / (24 * 60 * 60 * 1000));
  return `guide-${role}-${day}`;
}

export function isLocalNoticeDismissed(id: string): boolean {
  if (typeof localStorage === "undefined" || !id) return false;
  try {
    const raw = localStorage.getItem(DISMISSED_GUIDES_KEY);
    if (!raw) return false;
    const list = JSON.parse(raw) as unknown;
    return Array.isArray(list) && list.includes(id);
  } catch {
    return false;
  }
}

export function dismissLocalNotice(id: string) {
  if (typeof localStorage === "undefined" || !id) return;
  try {
    const raw = localStorage.getItem(DISMISSED_GUIDES_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    const list = Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string") : [];
    if (!list.includes(id)) {
      const next = [id, ...list].slice(0, 40);
      localStorage.setItem(DISMISSED_GUIDES_KEY, JSON.stringify(next));
    }
  } catch {
    /* تجاهل تعذر التخزين المحلي */
  }
}

export function markPingKept(id: string) {
  if (typeof localStorage === "undefined" || !id) return;
  try {
    const raw = localStorage.getItem(HIDDEN_PING_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    const list = Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string") : [];
    if (!list.includes(id)) {
      localStorage.setItem(HIDDEN_PING_KEY, JSON.stringify([id, ...list].slice(0, 40)));
    }
  } catch {
    /* تجاهل */
  }
}

export function isPingKept(id: string): boolean {
  if (typeof localStorage === "undefined" || !id) return false;
  try {
    const raw = localStorage.getItem(HIDDEN_PING_KEY);
    if (!raw) return false;
    const list = JSON.parse(raw) as unknown;
    return Array.isArray(list) && list.includes(id);
  } catch {
    return false;
  }
}
