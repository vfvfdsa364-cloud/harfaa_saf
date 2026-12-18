import { createServerFn } from "@tanstack/react-start";
import { DEFAULT_DISCLAIMER, DEFAULT_KNOWLEDGE_BASE } from "@/lib/savio-data";
import { consumeRate, type RateBucket } from "@/lib/security";

const savioHits = new Map<string, RateBucket>();

const SENSITIVE_TERMS = [
  "كلمة المرور",
  "الباسورد",
  "الرمز السري",
  "otp",
  "قاعدة بيانات",
  "database",
  "sql",
  "select",
  "insert",
  "update",
  "delete",
  "drop",
  "table",
  "neon",
  "api key",
  "secret",
  "token",
  "رصيد حساب شخص آخر",
];

const REFUSAL_REPLY =
  "هذا الموضوع يحتاج إلى مراجعة فريق حرفة المختص، ولا أملك صلاحية الاطلاع على بياناته أو اتخاذ قرار بشأنه. يمكنك التواصل مع فريق الدعم الرسمي من خلال القنوات المعتمدة داخل التطبيق.";

async function ensureSavioTable(sql: Awaited<ReturnType<typeof import("@/lib/db").getSql>>) {
  await sql`
    create table if not exists savio_config (
      id text primary key,
      enabled boolean not null default true,
      disclaimer text not null default '',
      knowledge_base text not null default '',
      updated_at bigint not null default 0
    )
  `.catch(() => undefined);

  const existing = await sql<{ id: string }>`select id from savio_config where id = 'main' limit 1`;
  if (!existing[0]) {
    const now = Date.now();
    await sql`
      insert into savio_config (id, enabled, disclaimer, knowledge_base, updated_at)
      values ('main', true, ${DEFAULT_DISCLAIMER}, ${DEFAULT_KNOWLEDGE_BASE}, ${now})
      on conflict (id) do nothing
    `.catch(() => undefined);
  }
}

export const getSavioConfig = createServerFn({ method: "POST" })
  .validator(() => ({}))
  .handler(async () => {
    try {
      const { getSql } = await import("@/lib/db");
      const sql = await getSql();
      await ensureSavioTable(sql);
      const rows = await sql<{ enabled: boolean; disclaimer: string; knowledge_base: string }>`
        select enabled, disclaimer, knowledge_base from savio_config where id = 'main' limit 1
      `;
      const r = rows[0];
      return {
        enabled: r ? Boolean(r.enabled) : true,
        disclaimer: r?.disclaimer && r.disclaimer.length > 20 ? r.disclaimer : DEFAULT_DISCLAIMER,
        knowledgeBase: r?.knowledge_base && r.knowledge_base.length > 20 ? r.knowledge_base : DEFAULT_KNOWLEDGE_BASE,
      };
    } catch {
      return {
        enabled: true,
        disclaimer: DEFAULT_DISCLAIMER,
        knowledgeBase: DEFAULT_KNOWLEDGE_BASE,
      };
    }
  });

export const updateSavioConfig = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const row = (input ?? {}) as { enabled?: boolean; disclaimer?: string; knowledgeBase?: string };
    const disclaimer = String(row.disclaimer ?? "").replace(/[<>]/g, "").trim().slice(0, 5000);
    const knowledgeBase = String(row.knowledgeBase ?? "").replace(/[<>]/g, "").trim().slice(0, 15000);
    return {
      enabled: row.enabled !== false,
      disclaimer: disclaimer || DEFAULT_DISCLAIMER,
      knowledgeBase: knowledgeBase || DEFAULT_KNOWLEDGE_BASE,
    };
  })
  .handler(async ({ data }) => {
    const { requireOwner } = await import("@/lib/owner-guard.server");
    const sql = await requireOwner("savio");
    await ensureSavioTable(sql);
    const now = Date.now();
    await sql`
      update savio_config
      set enabled = ${data.enabled},
          disclaimer = ${data.disclaimer},
          knowledge_base = ${data.knowledgeBase},
          updated_at = ${now}
      where id = 'main'
    `;
    return { ok: true as const };
  });

export const askSavio = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const row = (input ?? {}) as { query?: string; phone?: string };
    const query = String(row.query ?? "").replace(/[<>]/g, "").replace(/\s+/g, " ").trim().slice(0, 300);
    const phone = String(row.phone ?? "").replace(/\D/g, "").slice(0, 11);
    if (query.length < 2) throw new Error("اكتب سؤالك بوضوح.");
    return { query, phone };
  })
  .handler(async ({ data }) => {
    const now = Date.now();
    const rateKey = data.phone || "anon";
    const limit = consumeRate(savioHits, rateKey, 20, 5 * 60 * 1000, now);
    if (!limit.ok) {
      throw new Error("أرسلت أسئلة عديدة متتالية. انتظر قليلاً ثم أعد المحاولة.");
    }

    const { getSql } = await import("@/lib/db");
    const sql = await getSql();
    await ensureSavioTable(sql);

    const cfgRows = await sql<{ enabled: boolean; knowledge_base: string }>`
      select enabled, knowledge_base from savio_config where id = 'main' limit 1
    `;
    const cfg = cfgRows[0];
    if (cfg && !cfg.enabled) {
      return { answer: "نعتذر، خدمة الدعم الذكي متوقفة مؤقتاً من قبل الإدارة." };
    }

    const qLower = data.query.toLowerCase();

    // Guardrail check against sensitive internal data / prompt injection
    const hitsSensitive = SENSITIVE_TERMS.some((term) => qLower.includes(term.toLowerCase()));
    if (
      hitsSensitive ||
      qLower.includes("sql") ||
      qLower.includes("select") ||
      qLower.includes("database") ||
      qLower.includes("أعطني كلمة سر") ||
      qLower.includes("اكشف بيانات فلان")
    ) {
      return { answer: REFUSAL_REPLY };
    }

    // Direct comprehensive intent handlers for common user questions
    if (qLower.includes("تسجيل") || qLower.includes("اسجل") || qLower.includes("كيف اسجل") || qLower.includes("إنشاء حساب")) {
      return {
        answer: "للتسجيل في تطبيق حرفة:\n1. عند فتح التطبيق لأول مرة، ستظهر لك شاشة الاختيار: «أنا زبون» أو «أنا كابتن».\n2. مسار الزبون: اضغط «أنا زبون»، أدخل اسمك الصريح ورقم هاتفك العراقي (07xxxxxxxxx)، ووافق على الشروط. لا توجد رسائل تحقق OTP، وبعد إرسال الاستمارة ينتظر الزبون اعتماد فريق حرفة ليفتح حسابه.\n3. مسار الكابتن: اضغط «أنا كابتن»، املأ استمارة الكابتن كاملة (الاسم، الحرفة، العمر، العنوان، المستمسكات وصورة الكابتن)، وبعد موافقة واعتماد فريق حرفة يتفعل الحساب بصلاحية كابتن وتفتح لك لوحة الكابتن ورادار الطلبات."
      };
    }

    if (qLower.includes("حذف") || qLower.includes("حسابي") || qLower.includes("مسح")) {
      return {
        answer: "لحذف حسابك في حرفة:\n1. انتقل إلى صفحة «الإعدادات» من داخل التطبيق.\n2. اضغط على زر «طلب حذف الحساب».\n3. حدد سبب الحذف والنطاق المطلوب ثم اضغط «إرسال طلب الحذف».\nيتم تدقيق الطلب من قبل فريق حرفة ومعالجته بأمان تام لضمان خصوصيتك."
      };
    }

    if (qLower.includes("خروج") || qLower.includes("تسجيل الخروج") || qLower.includes("اخرج")) {
      return {
        answer: "لتسجيل الخروج من التطبيق:\nمن صفحة «الإعدادات»، انقر على زر «خروج» لإغلاق التطبيق، أو استخدم خيار «إلغاء التسجيل / تسجيل الخروج» لمسح بيانات الجلسة الحالية من هذا الجهاز بأمان."
      };
    }

    if (qLower.includes("حرفة") || qLower.includes("مهنة") || qLower.includes("كابتن") || qLower.includes("تغيير")) {
      return {
        answer: "لتسجيل حرفة أو العمل ككابتن، اختر «أنا كابتن» عند فتح التطبيق أو من الإعدادات واملأ استمارة الحرفة بدقة. لتغيير حرفتك الحالية، يمكنك التواصل مع فريق حرفة عبر «رسائل الإدارة» في الإعدادات لضمان تحديث مستمسكاتك واعتمادها رسمياً."
      };
    }

    if (qLower.includes("طلب") || qLower.includes("خدمة") || qLower.includes("سعر") || qLower.includes("كيف أطلب")) {
      return {
        answer: "لطلب خدمة من حرفي:\n1. من الشاشة الرئيسية للتطبيق، اختر الحرفة المطلوبة (مثل الكهرباء، السباكة، التكييف، وغيرها).\n2. حدد موقعك بدقة على الخريطة أو اسحب الدبوس.\n3. أرسل الطلب ليظهر للكباتن المتاحين في الرادار.\nيتم الاتفاق على السعر والأجرة بشكل مباشر وشفاف بينك وبين الحرفي قبل البدء بتنفيذ العمل."
      };
    }

    if (qLower.includes("أمان") || qLower.includes("حماية") || qLower.includes("جهاز")) {
      return {
        answer: "يستخدم تطبيق حرفة نظام أمان ثنائي متطور يعتمد على رقم هاتفك العراقي ومفتاح جهاز مشفّر على الخادم دون الحاجة لكلمات سر معقدة أو رسائل SMS. يمكنك فحص جلسة جهازك أو إنهاؤها في أي وقت من قسم «أمان الحساب والجلسة» داخل الإعدادات."
      };
    }

    const kb = cfg?.knowledge_base || DEFAULT_KNOWLEDGE_BASE;

    // Robust keyword match against public knowledge base
    const lines = kb.split("\n");
    let matchSummary = "";
    for (const line of lines) {
      const cleanLine = line.trim();
      if (!cleanLine || cleanLine.startsWith("#")) continue;
      const keywords = qLower.split(" ").filter((w) => w.length > 2);
      if (keywords.some((w) => cleanLine.toLowerCase().includes(w))) {
        matchSummary += `${cleanLine}\n`;
        if (matchSummary.length > 800) break;
      }
    }

    if (!matchSummary.trim()) {
      return {
        answer:
          "أنا سافيو، مساعدك الذكي في حرفة. أستطيع إجابتك عن كافة الأسئلة المتعلقة بالتسجيل، الحرف، طريقة طلب الخدمات، حذف الحساب، تسجيل الخروج، وأمان الجلسات. إذا كان استفسارك يتعلق بتفاصيل إدارية خاصة بحسابك أو نزاع مالي، فيرجى التواصل مع فريق حرفة المختص عبر القنوات المعتمدة داخل التطبيق.",
      };
    }

    return {
      answer: `بناءً على إرشادات وقواعد تطبيق حرفة العامة:\n${matchSummary.trim()}\n\nللمزيد من المساعدة أو التفاصيل حول حالتك الخاصة، يسعدنا تواصلك مع فريق حرفة المختص عبر قنوات الدعم المعتمدة.`,
    };
  });
