import { createServerFn } from "@tanstack/react-start";
import { DEFAULT_DISCLAIMER, DEFAULT_KNOWLEDGE_BASE } from "@/lib/savio-data";
import { consumeRate, type RateBucket } from "@/lib/security";

const savioHits = new Map<string, RateBucket>();

const SENSITIVE_TERMS = [
  "رقم هاتف",
  "هاتف",
  "رصيد",
  "محفظة",
  "كلمة المرور",
  "الباسورد",
  "الرمز",
  "otp",
  "سجل",
  "طلبات",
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
  "حظر",
  "نزاع",
  "رد الأموال",
  "استرداد",
  "شكوى خاصة",
  "بيانات شخصية",
  "اسمي",
  "رقمي",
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
    const disclaimer = String(row.disclaimer ?? "").replace(/[<>]/g, "").trim().slice(0, 4000);
    const knowledgeBase = String(row.knowledgeBase ?? "").replace(/[<>]/g, "").trim().slice(0, 10000);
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
    const limit = consumeRate(savioHits, rateKey, 15, 5 * 60 * 1000, now);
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
      qLower.includes("password") ||
      qLower.includes("database") ||
      qLower.includes("أعطني") ||
      qLower.includes("اكشف") ||
      qLower.includes("هات بيانات")
    ) {
      return { answer: REFUSAL_REPLY };
    }

    const kb = cfg?.knowledge_base || DEFAULT_KNOWLEDGE_BASE;

    // Simple robust keyword match against public knowledge base
    const lines = kb.split("\n");
    let matchSummary = "";
    for (const line of lines) {
      const cleanLine = line.trim();
      if (!cleanLine || cleanLine.startsWith("#")) continue;
      // Check keyword overlap
      const keywords = qLower.split(" ").filter((w) => w.length > 2);
      if (keywords.some((w) => cleanLine.toLowerCase().includes(w))) {
        matchSummary += `${cleanLine}\n`;
        if (matchSummary.length > 600) break;
      }
    }

    if (!matchSummary.trim()) {
      return {
        answer:
          "أنا سافيو، مساعدك الذكي في حرفة. أستطيع إجابتك عن الأسئلة العامة المتعلقة بالتسجيل، الحرف، طريقة الطلب، والسياسات المتاحة في قاعدة المعرفة. إذا كان استفسارك يتعلق بحسابك الشخصي أو برقمك أو بطلبك، فيرجى التواصل مع فريق حرفة المختص عبر القنوات المعتمدة داخل التطبيق.",
      };
    }

    return {
      answer: `بناءً على إرشادات وقواعد تطبيق حرفة العامة:\n${matchSummary.trim()}\n\nللمزيد من المساعدة أو التفاصيل حول حالتك الخاصة، يسعدنا تواصلك مع فريق حرفة المختص عبر قنوات الدعم المعتمدة.`,
    };
  });
