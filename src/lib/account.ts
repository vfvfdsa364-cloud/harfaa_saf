import { createHash, randomInt, timingSafeEqual } from "node:crypto";
import { createServerFn } from "@tanstack/react-start";
import { deleteCookie, getRequest } from "@tanstack/react-start/server";
import { consumeRate, type RateBucket } from "@/lib/security";

const SESSION_COOKIE = "harfaa-account";
const CODE_MS = 5 * 60 * 1000;
const SEND_WINDOW_MS = 10 * 60 * 1000;
const MAX_SENDS = 3;
const MAX_TRIES = 5;
const claimHits = new Map<string, RateBucket>();

function cleanPhone(value: unknown) {
  const phone = String(value ?? "").replace(/\s/g, "");
  if (!/^07\d{9}$/.test(phone)) throw new Error("رقم الهاتف غير صالح.");
  return phone;
}

function hashValue(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

async function ownerHandset() {
  const { ZAIN_CASH_NUMBER } = await import("@/lib/owner-phone.server");
  return ZAIN_CASH_NUMBER;
}

function sameHash(left: string, right: string) {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && timingSafeEqual(a, b);
}

async function db() {
  const { getSql } = await import("@/lib/db");
  const sql = await getSql();
  await sql`
    create table if not exists account_sessions (
      token_hash text primary key,
      phone text not null,
      expires_at bigint not null
    )
  `;
  await sql`alter table account_sessions add column if not exists device_hash text`;
  await sql`
    create table if not exists account_devices (
      phone text primary key,
      key_hash text not null,
      bound_at bigint not null
    )
  `;
  await sql`
    create table if not exists delete_codes (
      phone text primary key,
      code_hash text not null,
      code_plain text not null,
      expires_at bigint not null,
      used_at bigint,
      attempts int not null default 0,
      sent_at bigint not null,
      sends int not null default 1
    )
  `;
  return sql;
}

export const claimAccountSession = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const row = (input ?? {}) as { phone?: string; deviceKey?: string };
    const deviceKey = String(row.deviceKey ?? "");
    if (!/^[A-Za-z0-9_-]{43,128}$/.test(deviceKey)) throw new Error("تعذر تثبيت هذا الجهاز.");
    return { phone: cleanPhone(row.phone), deviceKey };
  })
  .handler(async ({ data }) => {
    const now = Date.now();
    const request = getRequest();
    const ip = request?.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "0";
    const sql = await db();
    const members = await sql<{ phone: string }>`select phone from members where phone = ${data.phone} limit 1`;
    if (!members[0]) return { ok: false as const, reason: "account" as const };
    if (!consumeRate(claimHits, `phone:${data.phone}`, 8, 10 * 60 * 1000, now).ok) return { ok: false as const, reason: "rate" as const };
    if (!consumeRate(claimHits, `ip:${ip}`, 8, 10 * 60 * 1000, now).ok) return { ok: false as const, reason: "rate" as const };
    const keyHash = hashValue(data.deviceKey);
    await sql`
      create table if not exists signed_devices (
        phone text not null,
        key_hash text not null,
        bound_at bigint not null,
        revoked_at bigint,
        primary key (phone, key_hash)
      )
    `;
    const bound = await sql<{ phone: string }>`
      select phone from signed_devices
      where phone = ${data.phone} and key_hash = ${keyHash} and revoked_at is null
      limit 1
    `;
    if (!bound[0]) return { ok: false as const, reason: "account" as const };
    await sql`
      insert into account_devices (phone, key_hash, bound_at)
      values (${data.phone}, ${keyHash}, ${now})
      on conflict (phone) do update set key_hash = ${keyHash}, bound_at = ${now}
    `;
    const { resumeDeviceSession } = await import("@/lib/access.server");
    await resumeDeviceSession({ phone: data.phone, deviceKey: data.deviceKey });
    return { ok: true as const };
  });

export const readDeleteCode = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const phone = String((input as { phone?: string } | null)?.phone ?? "").replace(/\s/g, "");
    if (!/^07\d{9}$/.test(phone)) return { phone: "" };
    return { phone };
  })
  .handler(async () => {
    return { code: "" };
  });

export const requestDeleteCode = createServerFn({ method: "POST" })
  .validator((input: unknown) => ({ phone: cleanPhone((input as { phone?: string } | null)?.phone) }))
  .handler(async ({ data }) => {
    const { accountPhone } = await import("@/lib/account-session.server");
    const current = await accountPhone();
    if (!current) throw new Error("سجل الدخول أولاً.");
    if (current !== data.phone) throw new Error("الرقم لا يطابق الحساب المسجل.");
    const sql = await db();
    const members = await sql<{ phone: string }>`select phone from members where phone = ${data.phone} limit 1`;
    if (!members[0]) throw new Error("سجل الدخول أولاً.");
    throw new Error("افتح صفحة حذف الحساب داخل التطبيق.");
  });

export const askAccountRemoval = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const row = (input ?? {}) as { phone?: string; deviceKey?: string; reason?: string; scope?: string };
    const deviceKey = String(row.deviceKey ?? "");
    const reason = String(row.reason ?? "").replace(/\s+/g, " ").trim();
    const phone = String(row.phone ?? "").replace(/\s/g, "");
    const scope = String(row.scope ?? "account");
    if (!/^[A-Za-z0-9_-]{43,128}$/.test(deviceKey)) throw new Error("تعذر تثبيت هذا الجهاز.");
    if (reason.length < 3 || reason.length > 180) throw new Error("اكتب سبب الحذف.");
    if (phone && !/^07\d{9}$/.test(phone)) throw new Error("رقم الهاتف غير صالح.");
    if (!["account", "messages", "location", "files", "profile"].includes(scope)) throw new Error("نوع الحذف غير صالح.");
    return { phone, deviceKey, reason, scope };
  })
  .handler(async ({ data }) => {
    const { requireActor } = await import("@/lib/access.server");
    let actor: { phone: string; role: string };
    try {
      actor = await requireActor(data.deviceKey, data.phone || undefined);
    } catch (error) {
      const message = error instanceof Error ? error.message : "";
      if (message === "سجل الدخول أولاً." || message === "هذه العملية لصاحب الحساب فقط.") {
        throw new Error("الحذف لمن سجّل رقماً عراقياً، زبون أو كابتن.");
      }
      throw error;
    }
    if (!/^07\d{9}$/.test(actor.phone)) throw new Error("الحذف لمن سجّل رقماً عراقياً، زبون أو كابتن.");
    if (actor.role !== "customer" && actor.role !== "captain") throw new Error("رقم حرفة لا يُطلب حذفه من التطبيق.");
    if (actor.phone === (await ownerHandset())) throw new Error("رقم حرفة لا يُطلب حذفه من التطبيق.");
    const sql = await db();
    await ensurePrivacyColumns(sql);
    const open = await sql<{ id: number }>`
      select id from privacy_requests
      where phone = ${actor.phone} and kind = 'delete' and status in ('asked', 'held')
      limit 1
    `;
    if (open[0]) return { ok: true as const, pending: true as const };
    const codeRows = await sql<{ user_code: string | null }>`
      select user_code from members where phone = ${actor.phone} limit 1
    `.catch(() => [] as { user_code: string | null }[]);
    const userCode = String(codeRows[0]?.user_code ?? "");
    await sql`
      insert into privacy_requests (phone, kind, note, created_at, status, who, scope, user_code, retained)
      values (${actor.phone}, ${"delete"}, ${data.reason}, ${Date.now()}, ${"asked"}, ${actor.role}, ${data.scope}, ${userCode}, ${""})
    `;
    await writePrivacyAudit(sql, 0, userCode, "requested", actor.role);
    return { ok: true as const, pending: false as const };
  });

async function ensurePrivacyColumns(sql: Awaited<ReturnType<typeof db>>) {
  await sql`alter table privacy_requests add column if not exists status text not null default ''`;
  await sql`alter table privacy_requests add column if not exists who text not null default ''`;
  await sql`alter table privacy_requests add column if not exists scope text not null default 'account'`;
  await sql`alter table privacy_requests add column if not exists user_code text not null default ''`;
  await sql`alter table privacy_requests add column if not exists held_reason text not null default ''`;
  await sql`alter table privacy_requests add column if not exists finished_at bigint not null default 0`;
  await sql`alter table privacy_requests add column if not exists retained text not null default ''`;
  await sql`
    create table if not exists privacy_audit (
      id bigserial primary key,
      request_id bigint not null default 0,
      user_code text not null default '',
      action text not null,
      actor text not null,
      created_at bigint not null
    )
  `;
}

async function writePrivacyAudit(sql: Awaited<ReturnType<typeof db>>, requestId: number, userCode: string, action: string, actor: string) {
  await sql`
    insert into privacy_audit (request_id, user_code, action, actor, created_at)
    values (${requestId}, ${userCode}, ${action}, ${actor}, ${Date.now()})
  `.catch(() => undefined);
}

export const requestWebDeleteCode = createServerFn({ method: "POST" })
  .validator((input: unknown) => ({ phone: cleanPhone((input as { phone?: string } | null)?.phone) }))
  .handler(async ({ data }) => {
    const now = Date.now();
    const request = getRequest();
    const ip = request?.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "0";
    if (!consumeRate(claimHits, `web-delete:${data.phone}`, 3, SEND_WINDOW_MS, now).ok) throw new Error("طلبات الرمز كثيرة. انتظر عشر دقائق.");
    if (!consumeRate(claimHits, `web-delete-ip:${ip}`, 8, SEND_WINDOW_MS, now).ok) throw new Error("طلبات الرمز كثيرة. انتظر عشر دقائق.");
    const sql = await db();
    const members = await sql<{ phone: string }>`select phone from members where phone = ${data.phone} limit 1`;
    if (!members[0]) throw new Error("لا يوجد حساب مسجّل بهذا الرقم.");
    if (data.phone === (await ownerHandset())) throw new Error("رقم حرفة لا يُطلب حذفه من التطبيق.");
    throw new Error("أدخل الرمز التعريفي في صفحة حذف الحساب.");
  });

export const submitWebDelete = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const row = (input ?? {}) as { phone?: string; code?: string; reason?: string; scope?: string };
    const code = String(row.code ?? "").replace(/\s/g, "");
    const reason = String(row.reason ?? "").replace(/\s+/g, " ").trim();
    const scope = String(row.scope ?? "account");
    if (!/^\d{6}$/.test(code)) throw new Error("اكتب رمز التحقق.");
    if (reason.length < 3 || reason.length > 180) throw new Error("اكتب سبب الحذف.");
    if (!["account", "messages", "location", "files", "profile"].includes(scope)) throw new Error("نوع الحذف غير صالح.");
    return { phone: cleanPhone(row.phone), code, reason, scope };
  })
  .handler(async ({ data }) => {
    if (data.phone === (await ownerHandset())) throw new Error("رقم حرفة لا يُطلب حذفه من التطبيق.");
    const sql = await db();
    const rows = await sql<{ code_hash: string; expires_at: number; used_at: number | null; attempts: number }>`
      select code_hash, expires_at, used_at, attempts from delete_codes where phone = ${data.phone} limit 1
    `;
    const row = rows[0];
    if (!row || row.used_at || Number(row.expires_at) < Date.now()) throw new Error("الرمز غير صالح أو انتهت مدته.");
    if (Number(row.attempts) >= MAX_TRIES) throw new Error("محاولات كثيرة. حاول لاحقاً.");
    if (!sameHash(row.code_hash, hashValue(data.code))) {
      await sql`update delete_codes set attempts = attempts + 1 where phone = ${data.phone}`;
      throw new Error("الرمز غير صحيح.");
    }
    await sql`update delete_codes set used_at = ${Date.now()}, code_plain = '' where phone = ${data.phone}`;
    await ensurePrivacyColumns(sql);
    const members = await sql<{ role: string; user_code: string | null }>`
      select role, user_code from members where phone = ${data.phone} limit 1
    `;
    if (!members[0] || (members[0].role !== "customer" && members[0].role !== "captain")) throw new Error("لا يوجد حساب مسجّل بهذا الرقم.");
    const open = await sql<{ id: number }>`
      select id from privacy_requests
      where phone = ${data.phone} and kind = 'delete' and status in ('asked', 'held')
      limit 1
    `;
    if (open[0]) return { ok: true as const, pending: true as const };
    const userCode = String(members[0].user_code ?? "");
    await sql`
      insert into privacy_requests (phone, kind, note, created_at, status, who, scope, user_code, retained)
      values (${data.phone}, ${"delete"}, ${data.reason}, ${Date.now()}, ${"asked"}, ${members[0].role}, ${data.scope}, ${userCode}, ${""})
    `;
    await writePrivacyAudit(sql, 0, userCode, "requested-web", "user");
    return { ok: true as const, pending: false as const };
  });

export const eraseSignedAccount = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const row = (input ?? {}) as { phone?: string; deviceKey?: string };
    const deviceKey = String(row.deviceKey ?? "");
    if (!/^[A-Za-z0-9_-]{43,128}$/.test(deviceKey)) throw new Error("تعذر تثبيت هذا الجهاز.");
    return { phone: cleanPhone(row.phone), deviceKey };
  })
  .handler(async ({ data }) => {
    const { accountPhone } = await import("@/lib/account-session.server");
    const { requireActor } = await import("@/lib/access.server");
    const current = await accountPhone();
    if (!current || current !== data.phone) throw new Error("سجل الدخول أولاً.");
    await requireActor(data.deviceKey, data.phone);
    await wipeAccount(data.phone);
    return { ok: true as const };
  });

export const eraseAccount = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const row = (input ?? {}) as { phone?: string; code?: string; deviceKey?: string };
    const code = String(row.code ?? "").replace(/\s/g, "");
    const deviceKey = String(row.deviceKey ?? "");
    if (!/^\d{6}$/.test(code)) throw new Error("اكتب رمز التحقق.");
    if (!/^[A-Za-z0-9_-]{43,128}$/.test(deviceKey)) throw new Error("تعذر تثبيت هذا الجهاز.");
    return { phone: cleanPhone(row.phone), code, deviceKey };
  })
  .handler(async ({ data }) => {
    const { requireActor } = await import("@/lib/access.server");
    await requireActor(data.deviceKey, data.phone);
    if (data.phone === (await ownerHandset())) throw new Error("رقم حرفة ومحفظته لا يُحذفان من التطبيق.");
    const sql = await db();
    const rows = await sql<{ code_hash: string; expires_at: number; used_at: number | null; attempts: number }>`
      select code_hash, expires_at, used_at, attempts from delete_codes where phone = ${data.phone} limit 1
    `;
    const row = rows[0];
    if (!row || row.used_at || Number(row.expires_at) < Date.now()) throw new Error("الرمز غير صالح أو انتهت مدته.");
    if (Number(row.attempts) >= MAX_TRIES) throw new Error("محاولات كثيرة. حاول لاحقاً.");
    if (!sameHash(row.code_hash, hashValue(data.code))) {
      await sql`update delete_codes set attempts = attempts + 1 where phone = ${data.phone}`;
      throw new Error("الرمز غير صحيح.");
    }
    await sql`update delete_codes set used_at = ${Date.now()}, code_plain = '' where phone = ${data.phone}`;
    await wipeAccount(data.phone);
    return { ok: true as const };
  });

async function wipeAccount(phone: string, options?: { keepSession?: boolean; quiet?: boolean }) {
  if (phone === (await ownerHandset())) throw new Error("رقم حرفة ومحفظته لا يُحذفان من التطبيق.");
  const sql = await db();
  const renewTitle = "حدّث معلوماتك";
  const renewBody = "حُذفت معلوماتك من حرفة. حدّثها وأعد إرسال الاستمارة إلى فريق حرفة حتى يُفتح التطبيق من جديد.";
  await sql`
    insert into admin_notices (id, phone, title, body, created_at)
    values (${`renew-${phone}`.slice(0, 80)}, ${phone}, ${renewTitle}, ${renewBody}, ${Date.now()})
    on conflict (id) do update set title = excluded.title, body = excluded.body, created_at = excluded.created_at
  `.catch(() => undefined);
  const { alertPhoneList } = await import("@/lib/push-dispatch.server");
  await alertPhoneList([phone], { title: renewTitle, body: renewBody, url: "/settings", tag: "harfaa-renew" }).catch(() => undefined);
  await sql`
    delete from job_messages
    where job_id in (select id from live_jobs where phone = ${phone} or owner_phone = ${phone})
  `.catch(() => undefined);
  await sql`delete from live_jobs where phone = ${phone} or owner_phone = ${phone}`.catch(() => undefined);
  await sql`delete from captain_files where phone = ${phone}`.catch(() => undefined);
  await sql`delete from vehicle_papers where phone = ${phone}`.catch(() => undefined);
  await sql`delete from captain_rank where phone = ${phone}`.catch(() => undefined);
  await sql`delete from members where phone = ${phone}`.catch(() => undefined);
  await sql`delete from push_subs where phone = ${phone}`.catch(() => undefined);
  await sql`delete from wallet_receipts where phone = ${phone}`.catch(() => undefined);
  await sql`delete from captain_wallet where phone = ${phone}`.catch(() => undefined);
  await sql`delete from wallet_charges where phone = ${phone}`.catch(() => undefined);
  await sql`delete from wallet_logs where phone = ${phone}`.catch(() => undefined);
  await sql`delete from zaincash_orders where user_id = ${phone}`.catch(() => undefined);
  await sql`delete from zaincash_payments where user_id = ${phone}`.catch(() => undefined);
  await sql`delete from delete_keys where phone = ${phone}`.catch(() => undefined);
  await sql`update account_sessions set revoked_at = ${Date.now()} where phone = ${phone}`.catch(() => undefined);
  await sql`delete from account_sessions where phone = ${phone}`.catch(() => undefined);
  await sql`delete from account_devices where phone = ${phone}`.catch(() => undefined);
  await sql`update signed_devices set revoked_at = ${Date.now()} where phone = ${phone}`.catch(() => undefined);
  await sql`delete from delete_codes where phone = ${phone}`.catch(() => undefined);
  if (!options?.quiet) {
    await sql`
      insert into privacy_requests (phone, kind, note, created_at)
      values (${phone}, ${"delete"}, ${"حذف حساب من التطبيق"}, ${Date.now()})
    `.catch(() => undefined);
  }
  if (!options?.keepSession) {
    const { clearSessionCookie } = await import("@/lib/access.server");
    clearSessionCookie();
    deleteCookie(SESSION_COOKIE, { path: "/" });
  }
}

const PUBLIC_CODE = /^(CAP|CUS)-[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/;

async function ensureDeleteExtras(sql: Awaited<ReturnType<typeof db>>) {
  await ensurePrivacyColumns(sql);
  await sql`alter table privacy_requests add column if not exists code_hash text not null default ''`;
  await sql`alter table privacy_requests add column if not exists code_expires bigint not null default 0`;
  await sql`alter table privacy_requests add column if not exists code_attempts int not null default 0`;
  await sql`alter table privacy_requests add column if not exists code_used_at bigint not null default 0`;
  await sql`alter table privacy_requests add column if not exists finished_by text not null default ''`;
}

async function accountByPublicCode(sql: Awaited<ReturnType<typeof db>>, code: string) {
  const links = await sql<{ phone: string; role: string; public_code: string }>`
    select phone, role, public_code from identity_links where public_code = ${code} limit 1
  `.catch(() => [] as { phone: string; role: string; public_code: string }[]);
  let phone = links[0]?.phone ?? "";
  let role = links[0]?.role ?? "";
  let publicCode = links[0]?.public_code ?? "";
  if (!phone) {
    const named = await sql<{ phone: string; role: string; user_code: string }>`
      select phone, role, coalesce(user_code, '') as user_code
      from members
      where user_code = ${code} and trashed_at is null
      limit 1
    `.catch(() => [] as { phone: string; role: string; user_code: string }[]);
    phone = named[0]?.phone ?? "";
    role = named[0]?.role ?? "";
    publicCode = named[0]?.user_code ?? "";
  }
  if (!/^07\d{9}$/.test(phone) || (role !== "customer" && role !== "captain")) return null;
  const live = await sql<{ role: string }>`
    select role from members
    where phone = ${phone} and trashed_at is null and role in ('customer', 'captain')
    limit 1
  `.catch(() => [] as { role: string }[]);
  if (!live[0]) return null;
  return { phone, role: live[0].role === "captain" ? "captain" as const : "customer" as const, publicCode: publicCode || code };
}

function ticketView(row: {
  status: string;
  user_code: string;
  who: string;
  code_expires: number;
  code_attempts: number;
  finished_by: string;
  finished_at: number;
  created_at: number;
} | undefined) {
  if (!row) return null;
  const expires = Number(row.code_expires) || 0;
  const status = row.status === "coded" && expires > 0 && expires < Date.now() ? "expired" : row.status || "asked";
  return {
    status,
    userCode: row.user_code || "",
    role: row.who === "captain" ? "captain" : "customer",
    expiresAt: expires,
    attempts: Number(row.code_attempts) || 0,
    finishedBy: row.finished_by || "",
    finishedAt: Number(row.finished_at) || 0,
    createdAt: Number(row.created_at) || 0,
  };
}

async function resolveDeleteSubject(sql: Awaited<ReturnType<typeof db>>, deviceKey: string, userCode: string) {
  if (/^[A-Za-z0-9_-]{43,128}$/.test(deviceKey)) {
    const { requireActor } = await import("@/lib/access.server");
    const actor = await requireActor(deviceKey);
    if (!/^07\d{9}$/.test(actor.phone)) throw new Error("لا يُقبل طلب بلا حساب مسجّل.");
    if (actor.role !== "customer" && actor.role !== "captain") throw new Error("رقم حرفة لا يُطلب حذفه من التطبيق.");
    if (actor.phone === (await ownerHandset())) throw new Error("رقم حرفة لا يُطلب حذفه من التطبيق.");
    const { ensurePersonCode } = await import("@/lib/identity-dossier.server");
    const publicCode = await ensurePersonCode(sql, actor.phone, actor.role);
    return { phone: actor.phone, role: actor.role as "customer" | "captain", publicCode };
  }
  const code = userCode.trim().toUpperCase();
  if (!PUBLIC_CODE.test(code)) throw new Error("أدخل الرمز التعريفي لحساب مسجّل وفعّال، أو افتح الصفحة من داخل التطبيق.");
  const found = await accountByPublicCode(sql, code);
  if (!found) throw new Error("الرمز لا يطابق حساباً مسجّلاً وفعّالاً.");
  if (found.phone === (await ownerHandset())) throw new Error("رقم حرفة لا يُطلب حذفه من التطبيق.");
  return found;
}

export const submitDeleteForm = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const row = (input ?? {}) as { deviceKey?: string; userCode?: string; reason?: string };
    const reason = String(row.reason ?? "").replace(/\s+/g, " ").trim();
    if (reason.length < 3 || reason.length > 180) throw new Error("اكتب سبب الحذف.");
    return {
      deviceKey: String(row.deviceKey ?? ""),
      userCode: String(row.userCode ?? "").trim().toUpperCase(),
      reason,
    };
  })
  .handler(async ({ data }) => {
    const sql = await db();
    await ensureDeleteExtras(sql);
    const subject = await resolveDeleteSubject(sql, data.deviceKey, data.userCode);
    if (!subject.phone || !subject.publicCode) throw new Error("لا يُقبل طلب بلا حساب مسجّل.");
    const open = await sql<{ id: number }>`
      select id from privacy_requests
      where phone = ${subject.phone} and kind = 'delete' and status in ('asked', 'coded', 'expired', 'held')
      limit 1
    `;
    if (open[0]) return { ok: true as const, pending: true as const, userCode: subject.publicCode };
    await sql`
      insert into privacy_requests (phone, kind, note, created_at, status, who, scope, user_code, retained, finished_by)
      values (${subject.phone}, ${"delete"}, ${data.reason}, ${Date.now()}, ${"asked"}, ${subject.role}, ${"account"}, ${subject.publicCode}, ${""}, ${""})
    `;
    await writePrivacyAudit(sql, 0, subject.publicCode, "requested", subject.role);
    return { ok: true as const, pending: false as const, userCode: subject.publicCode };
  });

export const readDeleteTicket = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const row = (input ?? {}) as { deviceKey?: string; userCode?: string };
    return { deviceKey: String(row.deviceKey ?? ""), userCode: String(row.userCode ?? "").trim().toUpperCase() };
  })
  .handler(async ({ data }) => {
    const sql = await db();
    await ensureDeleteExtras(sql);
    let phone = "";
    if (/^[A-Za-z0-9_-]{43,128}$/.test(data.deviceKey)) {
      try {
        const { requireActor } = await import("@/lib/access.server");
        phone = (await requireActor(data.deviceKey)).phone;
      } catch {
        phone = "";
      }
    }
    if (!phone && PUBLIC_CODE.test(data.userCode)) {
      phone = (await accountByPublicCode(sql, data.userCode))?.phone ?? "";
      if (!phone) {
        const links = await sql<{ phone: string }>`
          select phone from identity_links where public_code = ${data.userCode} limit 1
        `.catch(() => [] as { phone: string }[]);
        phone = links[0]?.phone ?? "";
      }
    }
    if (!/^07\d{9}$/.test(phone)) return { ticket: null };
    await sql`
      update privacy_requests
      set status = 'expired'
      where phone = ${phone} and kind = 'delete' and status = 'coded' and code_expires > 0 and code_expires < ${Date.now()} and finished_at = 0
    `;
    const rows = await sql<{
      status: string;
      user_code: string;
      who: string;
      code_expires: number;
      code_attempts: number;
      finished_by: string;
      finished_at: number;
      created_at: number;
    }>`
      select status, user_code, who, code_expires, code_attempts, finished_by, finished_at, created_at
      from privacy_requests
      where phone = ${phone} and kind = 'delete'
      order by created_at desc
      limit 1
    `;
    return { ticket: ticketView(rows[0]) };
  });

export const confirmDeleteCode = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const row = (input ?? {}) as { deviceKey?: string; userCode?: string; code?: string };
    const code = String(row.code ?? "").replace(/\D/g, "");
    if (!/^\d{6}$/.test(code)) throw new Error("اكتب رمز التحقق المكوّن من 6 أرقام.");
    return { deviceKey: String(row.deviceKey ?? ""), userCode: String(row.userCode ?? "").trim().toUpperCase(), code };
  })
  .handler(async ({ data }) => {
    const sql = await db();
    await ensureDeleteExtras(sql);
    const subject = await resolveDeleteSubject(sql, data.deviceKey, data.userCode);
    const rows = await sql<{
      id: number;
      status: string;
      code_hash: string;
      code_expires: number;
      code_attempts: number;
      finished_at: number;
      finished_by: string;
      user_code: string;
    }>`
      select id, status, code_hash, code_expires, code_attempts, finished_at, finished_by, user_code
      from privacy_requests
      where phone = ${subject.phone} and kind = 'delete'
      order by created_at desc
      limit 1
    `;
    const row = rows[0];
    if (!row) throw new Error("لا توجد استمارة حذف لهذا الحساب.");
    if (row.finished_by === "team" || row.status === "team_deleted") return { ok: true as const, by: "team" as const };
    if (row.finished_by === "user" || row.status === "user_deleted") return { ok: true as const, by: "user" as const };
    const now = Date.now();
    if (row.status !== "coded" || !row.code_hash || Number(row.code_expires) < now) {
      if (row.status === "coded") {
        await sql`update privacy_requests set status = 'expired', code_hash = '' where id = ${row.id} and status = 'coded'`;
      }
      throw new Error("الرمز غير صالح أو انتهت مدته. اطلب رمزاً جديداً من فريق حرفة.");
    }
    if (Number(row.code_attempts) >= MAX_TRIES) {
      await sql`update privacy_requests set status = 'expired', code_hash = '' where id = ${row.id} and finished_at = 0`;
      throw new Error("أُبطل الرمز بعد خمس محاولات خاطئة.");
    }
    if (!sameHash(row.code_hash, hashValue(data.code))) {
      const attempts = Number(row.code_attempts) + 1;
      if (attempts >= MAX_TRIES) {
        await sql`update privacy_requests set code_attempts = ${attempts}, status = 'expired', code_hash = '' where id = ${row.id} and finished_at = 0`;
        throw new Error("أُبطل الرمز بعد خمس محاولات خاطئة.");
      }
      await sql`update privacy_requests set code_attempts = ${attempts} where id = ${row.id} and status = 'coded'`;
      throw new Error("الرمز غير صحيح.");
    }
    const won = await sql<{ id: number }>`
      update privacy_requests
      set status = 'user_deleted', finished_at = ${now}, finished_by = 'user', code_used_at = ${now}, code_hash = ''
      where id = ${row.id} and status = 'coded' and finished_at = 0
      returning id
    `;
    if (!won[0]) return { ok: true as const, by: "team" as const };
    await writePrivacyAudit(sql, Number(row.id), row.user_code || subject.publicCode, "deleted-by-user", "user");
    await wipeAccount(subject.phone, { quiet: true });
    return { ok: true as const, by: "user" as const };
  });

export async function purgeAccountPhone(phone: string) {
  await wipeAccount(phone, { keepSession: true, quiet: true });
}
