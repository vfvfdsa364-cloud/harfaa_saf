import { createServerFn } from "@tanstack/react-start";
import { classifyAdminNoticeTone } from "@/lib/admin-notice-tone";

function clean(value: unknown, max: number) {
  return String(value ?? "")
    .replace(/[<>]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

function phoneOf(input: unknown) {
  const phone = String((input as { phone?: string } | null)?.phone ?? "").replace(/\s/g, "");
  const deviceKey = String((input as { deviceKey?: string } | null)?.deviceKey ?? "");
  if (!/^07\d{9}$/.test(phone)) throw new Error("رقم غير صالح");
  if (!/^[A-Za-z0-9_-]{43,128}$/.test(deviceKey)) throw new Error("تعذر تثبيت هذا الجهاز.");
  return { phone, deviceKey };
}

async function ensureNoticesTable(sql: Awaited<ReturnType<typeof import("@/lib/db").getSql>>) {
  await sql`
    create table if not exists admin_notices (
      id text primary key,
      phone text not null,
      title text not null,
      body text not null,
      created_at bigint not null,
      tone text not null default ''
    )
  `.catch(() => undefined);
  await sql`alter table admin_notices add column if not exists tone text not null default ''`.catch(() => undefined);
}

async function verifyNoticeActor(phone: string, deviceKey: string) {
  const { readActor, requireActor } = await import("@/lib/access.server");
  const session = await readActor().catch(() => null);
  if (session && session.phone === phone) return session;
  return requireActor(deviceKey, phone);
}

export const listNotices = createServerFn({ method: "POST" })
  .validator((input: unknown) => phoneOf(input))
  .handler(async ({ data }) => {
    const actor = await verifyNoticeActor(data.phone, data.deviceKey);
    const { getSql } = await import("@/lib/db");
    const sql = await getSql();
    await ensureNoticesTable(sql);
    const rows = await sql<{ id: string; title: string; body: string; created_at: number; tone?: string | null }>`
      select id, title, body, created_at, coalesce(tone, '') as tone
      from admin_notices
      where phone = ${actor.phone}
      order by created_at desc
      limit 20
    `.catch(() => []);
    return rows.map((row) => ({
      id: row.id,
      title: row.title,
      body: row.body,
      at: Number(row.created_at),
      tone: classifyAdminNoticeTone({ id: row.id, title: row.title, body: row.body, tone: row.tone }),
    }));
  });

export const saveOrderNotice = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const who = phoneOf(input);
    const title = clean((input as { title?: string } | null)?.title, 80);
    const body = clean((input as { body?: string } | null)?.body, 400);
    if (title.length < 2 || body.length < 2) throw new Error("الرسالة ناقصة");
    return { ...who, title, body };
  })
  .handler(async ({ data }) => {
    const actor = await verifyNoticeActor(data.phone, data.deviceKey);
    const { getSql } = await import("@/lib/db");
    const sql = await getSql();
    const now = Date.now();
    const id = `why-${actor.phone}`.slice(0, 80);
    const tone = classifyAdminNoticeTone({ id, title: data.title, body: data.body });
    await ensureNoticesTable(sql);
    await sql`
      insert into admin_notices (id, phone, title, body, created_at, tone)
      values (${id}, ${actor.phone}, ${data.title}, ${data.body}, ${now}, ${tone})
      on conflict (id) do update set
        title = excluded.title,
        body = excluded.body,
        created_at = excluded.created_at,
        tone = excluded.tone
    `;
    return { ok: true as const };
  });

export const deleteNotice = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const who = phoneOf(input);
    const id = String((input as { id?: string } | null)?.id ?? "").trim().slice(0, 120);
    if (!id) throw new Error("الرسالة غير محددة");
    return { ...who, id };
  })
  .handler(async ({ data }) => {
    const actor = await verifyNoticeActor(data.phone, data.deviceKey);
    const { getSql } = await import("@/lib/db");
    const sql = await getSql();
    await ensureNoticesTable(sql);
    await sql`delete from admin_notices where id = ${data.id} and phone = ${actor.phone}`;
    return { ok: true as const };
  });

export const clearNotices = createServerFn({ method: "POST" })
  .validator((input: unknown) => phoneOf(input))
  .handler(async ({ data }) => {
    const actor = await verifyNoticeActor(data.phone, data.deviceKey);
    const { getSql } = await import("@/lib/db");
    const sql = await getSql();
    await ensureNoticesTable(sql);
    await sql`delete from admin_notices where phone = ${actor.phone}`;
    return { ok: true as const };
  });

