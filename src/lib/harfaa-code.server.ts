import { createHash, randomInt } from "node:crypto";
import type { Sql } from "./db.ts";
import { oncePerDb } from "./db-once.ts";
import { toIraqiPhone } from "./phone.ts";

export type HarfaaMemberRole = "captain" | "customer";

const CODE_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
const CODE_LENGTH = 6;
export const USER_CODE_RE = /^HRF-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{6}$/;
const schemaReady = new WeakMap<object, Promise<void>>();

export function generateCandidateHarfaaCode(_role?: HarfaaMemberRole): string {
  let body = "";
  for (let i = 0; i < CODE_LENGTH; i += 1) {
    body += CODE_ALPHABET[randomInt(0, CODE_ALPHABET.length)];
  }
  return `HRF-${body}`;
}

export async function ensureHarfaaCodeSchema(sql: Sql): Promise<void> {
  await oncePerDb(schemaReady, sql, async () => {
    await sql`
      create table if not exists harfaa_member_codes (
        phone text not null,
        role text not null,
        code text not null unique,
        created_at bigint not null,
        primary key (phone, role)
      )
    `;
    await sql`create index if not exists harfaa_member_codes_code_idx on harfaa_member_codes (code)`;
    await sql`create index if not exists harfaa_member_codes_role_created_idx on harfaa_member_codes (role, created_at desc)`;
    await sql`alter table members add column if not exists user_code text`.catch(() => undefined);
    await sql`
      create unique index if not exists members_user_code_uidx
      on members (user_code)
      where user_code is not null and user_code <> ''
    `.catch(() => undefined);
  });
}

async function syncCodeToMemberAndDesk(
  sql: Sql,
  phone: string,
  role: HarfaaMemberRole,
  code: string,
  nowMs: number,
): Promise<void> {
  await sql`
    update members
    set user_code = ${code}
    where phone = ${phone}
      and (user_code is null or user_code = '' or user_code !~ '^HRF-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{6}$')
  `.catch(() => undefined);

  await sql`
    insert into harfaa_member_codes (phone, role, code, created_at)
    values (${phone}, ${role}, ${code}, ${nowMs})
    on conflict (phone, role) do update set
      code = case
        when harfaa_member_codes.code !~ '^HRF-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{6}$'
        then excluded.code
        else harfaa_member_codes.code
      end
  `.catch(() => undefined);
}

export async function ensureMemberHarfaaCodeServer(
  sql: Sql,
  phoneRaw: string,
  role: HarfaaMemberRole = "customer",
  nowMs = Date.now(),
): Promise<string> {
  const phone = toIraqiPhone(phoneRaw);
  if (!phone) throw new Error("رقم الهاتف غير صالح.");
  const cleanRole: HarfaaMemberRole = role === "captain" ? "captain" : "customer";

  await ensureHarfaaCodeSchema(sql);

  const memberRow = await sql<{ user_code: string | null }>`
    select user_code from members
    where phone = ${phone}
    limit 1
  `.catch(() => []);
  const memberCode = String(memberRow[0]?.user_code ?? "").trim();
  if (USER_CODE_RE.test(memberCode)) {
    await syncCodeToMemberAndDesk(sql, phone, cleanRole, memberCode, nowMs);
    return memberCode;
  }

  const existing = await sql<{ code: string }>`
    select code from harfaa_member_codes
    where phone = ${phone} and role = ${cleanRole}
    limit 1
  `.catch(() => []);
  const existingCode = String(existing[0]?.code ?? "").trim();
  if (USER_CODE_RE.test(existingCode)) {
    const takenByOther = await sql<{ phone: string }>`
      select phone from members where user_code = ${existingCode} and phone <> ${phone} limit 1
    `.catch(() => []);
    if (!takenByOther[0]) {
      await syncCodeToMemberAndDesk(sql, phone, cleanRole, existingCode, nowMs);
      return existingCode;
    }
  }

  for (let attempt = 0; attempt < 15; attempt += 1) {
    const candidate = generateCandidateHarfaaCode(cleanRole);
    try {
      const collisionMember = await sql<{ phone: string }>`
        select phone from members where user_code = ${candidate} limit 1
      `.catch(() => []);
      if (collisionMember[0]) continue;

      const collisionCode = await sql<{ phone: string }>`
        select phone from harfaa_member_codes where code = ${candidate} limit 1
      `.catch(() => []);
      if (collisionCode[0]) continue;

      await sql`
        update members
        set user_code = ${candidate}
        where phone = ${phone}
          and (user_code is null or user_code = '' or user_code !~ '^HRF-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{6}$')
      `.catch(() => undefined);

      await sql`
        insert into harfaa_member_codes (phone, role, code, created_at)
        values (${phone}, ${cleanRole}, ${candidate}, ${nowMs})
        on conflict (phone, role) do update set
          code = case
            when harfaa_member_codes.code !~ '^HRF-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{6}$'
            then excluded.code
            else harfaa_member_codes.code
          end
      `;

      const freshMember = await sql<{ user_code: string | null }>`
        select user_code from members where phone = ${phone} limit 1
      `.catch(() => []);
      const finalMemberCode = String(freshMember[0]?.user_code ?? "").trim();
      if (USER_CODE_RE.test(finalMemberCode)) return finalMemberCode;

      const freshDesk = await sql<{ code: string }>`
        select code from harfaa_member_codes where phone = ${phone} and role = ${cleanRole} limit 1
      `.catch(() => []);
      const finalDeskCode = String(freshDesk[0]?.code ?? "").trim();
      if (USER_CODE_RE.test(finalDeskCode)) return finalDeskCode;

      return candidate;
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      if (/unique|duplicate|23505/i.test(msg)) {
        const currentMember = await sql<{ user_code: string | null }>`
          select user_code from members where phone = ${phone} limit 1
        `.catch(() => []);
        const foundMemberCode = String(currentMember[0]?.user_code ?? "").trim();
        if (USER_CODE_RE.test(foundMemberCode)) return foundMemberCode;
        continue;
      }
      throw error;
    }
  }

  throw new Error("تعذر توليد الرمز التعريفي حالياً.");
}

export async function backfillMissingHarfaaCodesServer(
  sql: Sql,
  nowMs = Date.now(),
): Promise<void> {
  await ensureHarfaaCodeSchema(sql);

  const missingMembers = await sql<{ phone: string; role: string; created_at: number }>`
    select m.phone, m.role, m.created_at
    from members m
    left join harfaa_member_codes c
      on c.phone = m.phone and c.role = m.role
    where m.trashed_at is null
      and m.role in ('captain', 'customer', 'owner')
      and (
        m.user_code is null
        or m.user_code = ''
        or m.user_code !~ '^HRF-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{6}$'
        or c.code is null
        or c.code !~ '^HRF-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{6}$'
      )
    limit 500
  `.catch(() => []);

  for (const row of missingMembers) {
    const role: HarfaaMemberRole = row.role === "captain" ? "captain" : "customer";
    await ensureMemberHarfaaCodeServer(
      sql,
      row.phone,
      role,
      Number(row.created_at) > 0 ? Number(row.created_at) : nowMs,
    ).catch(() => undefined);
  }

  const missingDesks = await sql<{ phone: string; purpose: string; created_at: number }>`
    select d.phone, d.purpose, d.created_at
    from desk_codes d
    left join harfaa_member_codes c
      on c.phone = d.phone and c.role = d.purpose
    where d.purpose in ('captain', 'customer')
      and coalesce(d.rejected_at, 0) <= 0
      and (c.code is null or c.code !~ '^HRF-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{6}$')
    limit 500
  `.catch(() => []);

  for (const row of missingDesks) {
    const role: HarfaaMemberRole = row.purpose === "captain" ? "captain" : "customer";
    await ensureMemberHarfaaCodeServer(
      sql,
      row.phone,
      role,
      Number(row.created_at) > 0 ? Number(row.created_at) : nowMs,
    ).catch(() => undefined);
  }
}

export async function getHarfaaCodesMapServer(sql: Sql): Promise<Map<string, string>> {
  await ensureHarfaaCodeSchema(sql);
  const map = new Map<string, string>();

  const deskRows = await sql<{ phone: string; role: string; code: string }>`
    select phone, role, code
    from harfaa_member_codes
    order by created_at desc
    limit 3000
  `.catch(() => []);
  for (const row of deskRows) {
    const cleanPhone = toIraqiPhone(row.phone) || String(row.phone ?? "").replace(/\s/g, "");
    const cleanRole: HarfaaMemberRole = row.role === "captain" ? "captain" : "customer";
    const code = String(row.code ?? "").trim();
    if (cleanPhone && code) {
      map.set(`${cleanPhone}:${cleanRole}`, code);
    }
  }

  const memberRows = await sql<{ phone: string; role: string; user_code: string | null }>`
    select phone, role, user_code
    from members
    where user_code is not null and user_code <> ''
    limit 3000
  `.catch(() => []);
  for (const row of memberRows) {
    const cleanPhone = toIraqiPhone(row.phone) || String(row.phone ?? "").replace(/\s/g, "");
    const cleanRole: HarfaaMemberRole = row.role === "captain" ? "captain" : "customer";
    const code = String(row.user_code ?? "").trim();
    if (cleanPhone && USER_CODE_RE.test(code)) {
      map.set(`${cleanPhone}:${cleanRole}`, code);
      map.set(cleanPhone, code);
    }
  }

  return map;
}

export async function readMyHarfaaCodeServer(input: {
  phone: string;
  role: HarfaaMemberRole;
  deviceKey: string;
}): Promise<{
  phone: string;
  role: HarfaaMemberRole;
  code: string;
  userCode: string;
}> {
  const cleanPhone = toIraqiPhone(input.phone);
  const cleanRole: HarfaaMemberRole = input.role === "captain" ? "captain" : "customer";
  const deviceKey = String(input.deviceKey ?? "").trim();
  const deviceHash = deviceKey ? createHash("sha256").update(deviceKey).digest("hex") : "";

  const { readActor, openCaptain, openCustomer, requireActor, deskReady } = await import(
    "@/lib/access.server"
  );
  const { getSql } = await import("@/lib/db");
  const sql = await getSql();

  let verifiedPhone = "";
  const session = await readActor().catch(() => null);
  if (session?.phone && (!cleanPhone || session.phone === cleanPhone)) {
    verifiedPhone = session.phone;
  } else if (cleanPhone && deviceKey) {
    try {
      const act =
        cleanRole === "captain"
          ? await openCaptain(cleanPhone, deviceKey)
          : await openCustomer(cleanPhone, deviceKey);
      verifiedPhone = act.phone;
    } catch {
      try {
        const act = await requireActor(deviceKey, cleanPhone);
        verifiedPhone = act.phone;
      } catch {
        await deskReady(sql);
        const deskRows = await sql<{ phone: string }>`
          select phone from desk_codes
          where phone = ${cleanPhone}
            and purpose = ${cleanRole}
            and device_hash = ${deviceHash}
            and coalesce(rejected_at, 0) <= 0
          limit 1
        `.catch(() => []);
        if (deskRows[0]?.phone) {
          verifiedPhone = deskRows[0].phone;
        }
      }
    }
  }

  if (!verifiedPhone) {
    throw new Error("يرجى تسجيل الدخول بحسابك أولاً.");
  }

  const code = await ensureMemberHarfaaCodeServer(sql, verifiedPhone, cleanRole);

  return {
    phone: verifiedPhone,
    role: cleanRole,
    code,
    userCode: code,
  };
}
