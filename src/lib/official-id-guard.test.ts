import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { PGlite } from "@electric-sql/pglite";
import type { Sql } from "./db.ts";
import {
  evaluateOfficialIdPolicy,
  formatGraceRemainingArabic,
} from "./official-id-guard.ts";
import {
  assertOfficialNationalIdAllowedServer,
  ensureOfficialNationalIdSchema,
  hasCaptainOfficialIdOrTeamBypassServer,
  readOfficialIdStatusServer,
} from "./official-id-guard.server.ts";
import {
  backfillMissingHarfaaCodesServer,
  ensureHarfaaCodeSchema,
  ensureMemberHarfaaCodeServer,
  getHarfaaCodesMapServer,
  USER_CODE_RE,
} from "./harfaa-code.server.ts";

function wrapPglite(pg: PGlite): Sql {
  const sql = (async <T = Record<string, unknown>>(
    strings: TemplateStringsArray,
    ...values: unknown[]
  ): Promise<T[]> => {
    let text = strings[0];
    for (let i = 0; i < values.length; i += 1) {
      text += `$${i + 1}${strings[i + 1]}`;
    }
    const res = await pg.query<T>(text, values);
    return res.rows;
  }) as unknown as Sql;
  sql.query = async <T = Record<string, unknown>>(text: string, params: unknown[] = []) => {
    const res = await pg.query<T>(text, params);
    return res.rows;
  };
  return sql;
}

async function setupUserCodeDb() {
  const pg = new PGlite({
    parsers: {
      20: Number,
    },
  });
  await pg.waitReady;
  await pg.exec(`
    create table if not exists members (
      phone text primary key,
      name text not null default '',
      role text not null default 'customer',
      created_at bigint not null default 0,
      trashed_at bigint
    );
    create table if not exists desk_codes (
      id text primary key,
      phone text not null,
      purpose text not null default 'customer',
      created_at bigint not null default 0,
      rejected_at bigint
    );
    create table if not exists captain_identity_forms (
      phone text primary key,
      status text not null default 'NEEDS_REVIEW',
      national_id text default ''
    );
  `);
  const sql = wrapPglite(pg);
  await ensureOfficialNationalIdSchema(sql);
  await ensureHarfaaCodeSchema(sql);
  return { pg, sql };
}

test("evaluateOfficialIdPolicy never blocks orders now that National ID is removed", () => {
  const regAt = Date.UTC(2026, 11, 1, 10, 0, 0);

  for (const role of ["customer", "captain", "owner"] as const) {
    const view = evaluateOfficialIdPolicy({
      phone: "07701234567",
      role,
      registeredAt: regAt,
      nowMs: regAt + 60_000,
    });
    assert.equal(view.canUseOrders, true);
    assert.equal(view.blocked, false);
    assert.equal(view.showWarning, false);
    assert.equal(view.maskedNationalId, "");
  }

  assert.equal(formatGraceRemainingArabic(0), "انتهت المهلة");
});

test("Server guard allows captains and customers without requiring National ID", async () => {
  const { pg, sql } = await setupUserCodeDb();
  try {
    const regAt = Date.UTC(2026, 11, 1, 8, 0, 0);
    await sql`
      insert into members (phone, name, role, created_at)
      values ('07719998877', 'علي حسن', 'customer', ${regAt}),
             ('07721112233', 'سعد كريم', 'captain', ${regAt})
    `;

    const custStatus = await readOfficialIdStatusServer(sql, "07719998877", "customer", regAt + 1000);
    assert.equal(custStatus.blocked, false);
    assert.equal(custStatus.canUseOrders, true);

    const capStatus = await assertOfficialNationalIdAllowedServer(sql, "07721112233", "captain", regAt + 1000);
    assert.equal(capStatus.blocked, false);
    assert.equal(capStatus.canUseOrders, true);
    assert.equal(await hasCaptainOfficialIdOrTeamBypassServer(sql, "07721112233", regAt + 1000), true);
  } finally {
    await pg.close();
  }
});

test("Unified HRF-XXXXXX user_code generates uniquely, backfills members, and upgrades legacy codes", async () => {
  const { pg, sql } = await setupUserCodeDb();
  try {
    await sql`
      insert into members (phone, name, role, created_at)
      values ('07730001122', 'كابتن أحمد', 'captain', 1000),
             ('07830004455', 'زبون كريم', 'customer', 2000),
             ('07741112233', 'عضو سابق', 'captain', 3000)
    `;
    // Simulate legacy role-prefixed code
    await sql`
      insert into harfaa_member_codes (phone, role, code, created_at)
      values ('07741112233', 'captain', 'HRF-K-OLD123', 3000)
    `;

    const capCode1 = await ensureMemberHarfaaCodeServer(sql, "07730001122", "captain", 1000);
    const capCode2 = await ensureMemberHarfaaCodeServer(sql, "07730001122", "captain", 2000);
    assert.match(capCode1, USER_CODE_RE);
    assert.equal(capCode1, capCode2);

    const custCode1 = await ensureMemberHarfaaCodeServer(sql, "07830004455", "customer", 2000);
    assert.match(custCode1, USER_CODE_RE);
    assert.notEqual(capCode1, custCode1);

    await backfillMissingHarfaaCodesServer(sql, 5000);
    const map = await getHarfaaCodesMapServer(sql);

    assert.match(map.get("07741112233:captain") ?? "", USER_CODE_RE);
    assert.equal(map.get("07730001122"), capCode1);
    assert.equal(map.get("07830004455"), custCode1);

    const memberRows = await sql<{ phone: string; user_code: string }>`
      select phone, user_code from members order by phone
    `;
    assert.equal(memberRows.length, 3);
    const codes = new Set(memberRows.map((r) => r.user_code));
    assert.equal(codes.size, 3);
    for (const row of memberRows) {
      assert.match(row.user_code, USER_CODE_RE);
    }
  } finally {
    await pg.close();
  }
});

test("National ID system is completely removed from UI & upload routes, replaced by read-only user_code", () => {
  const migrationSql = readFileSync(new URL("../../migrations/0050_user_code_and_remove_national_id.sql", import.meta.url), "utf8");
  assert.match(migrationSql, /add column if not exists user_code/i);
  assert.match(migrationSql, /members_user_code_uidx/i);
  assert.match(migrationSql, /drop not null/i);

  const uploadApiSrc = readFileSync(new URL("../routes/api.verification-upload.ts", import.meta.url), "utf8");
  assert.doesNotMatch(uploadApiSrc, /national_id/);
  assert.match(uploadApiSrc, /passport/);
  assert.match(uploadApiSrc, /residency/);
  assert.match(uploadApiSrc, /selfie/);

  const captainRegUi = readFileSync(new URL("../captain/register.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(captainRegUi, /captainNationalId|skipNationalId|الرقم الوطني|البطاقة الوطنية/);
  assert.match(captainRegUi, /captainHarfaaCode/);
  assert.match(captainRegUi, /NationalityVerificationFields/);

  const regDialogUi = readFileSync(new URL("../components/register-dialog.tsx", import.meta.url), "utf8");
  assert.match(regDialogUi, /customerHarfaaCode/);
  assert.match(regDialogUi, /الرمز التعريفي/);

  const captainHomeUi = readFileSync(new URL("../captain/home.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(captainHomeUi, /OfficialIdWarningBanner|الرقم الوطني|maskedNid/);
  assert.match(captainHomeUi, /readMyHarfaaCode/);

  const profileUi = readFileSync(new URL("../components/user-profile-panel.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(profileUi, /maskNationalId|الرقم الوطني|nationalId/);
  assert.match(profileUi, /الرمز التعريفي/);

  const settingsUi = readFileSync(new URL("../routes/settings.tsx", import.meta.url), "utf8");
  assert.match(settingsUi, /readMyHarfaaCode/);
  assert.match(settingsUi, /الرمز التعريفي/);

  const ownerIdentityUi = readFileSync(new URL("../components/owner-identity-desk.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(ownerIdentityUi, /الرقم الوطني|revealNationalId|ownerCorrectNationalId/);
  assert.match(ownerIdentityUi, /userCode/);
});
