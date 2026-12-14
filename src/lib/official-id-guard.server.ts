import { createHash } from "node:crypto";
import type { Sql } from "./db.ts";
import { toIraqiPhone } from "./phone.ts";
import {
  evaluateOfficialIdPolicy,
  type OfficialIdRecordStatus,
  type OfficialIdStatusView,
} from "./official-id-guard.ts";

export type OwnerOfficialIdItem = {
  phone: string;
  name: string;
  harfaaCode: string;
  role: "customer" | "captain" | "owner";
  status: OfficialIdRecordStatus;
  phase: OfficialIdStatusView["phase"];
  teamAllowed: boolean;
  teamAllowedNote: string;
  rejectionReason: string;
  nationalIdDecrypted: string;
  nationalIdMasked: string;
  hasImage: boolean;
  imageSignedUrl: string;
  imageSignedExpiresAt: number;
  registeredAt: number;
  deadlineAt: number;
  remainingMs: number;
  submittedAt: number;
  reviewedAt: number;
  updatedAt: number;
  blocked: boolean;
};

export async function ensureOfficialNationalIdSchema(_sql: Sql): Promise<void> {
  return;
}

export async function readOfficialIdStatusServer(
  sql: Sql,
  phoneRaw: string,
  roleHint?: "customer" | "captain" | "owner",
  nowMs = Date.now(),
): Promise<OfficialIdStatusView> {
  const phone = toIraqiPhone(phoneRaw);
  if (!phone) throw new Error("رقم الهاتف غير صالح.");

  const memberRows = await sql<{ role: string; created_at: number }>`
    select role, created_at from members where phone = ${phone} limit 1
  `.catch(() => []);
  const registeredAt = Number(memberRows[0]?.created_at ?? 0) || nowMs;
  const resolvedRole: "customer" | "captain" | "owner" =
    roleHint === "owner" || memberRows[0]?.role === "owner"
      ? "owner"
      : roleHint === "captain" || memberRows[0]?.role === "captain"
        ? "captain"
        : "customer";

  const foreignRows = await sql<{ nationality_type: string; verification_status: string }>`
    select nationality_type, verification_status from user_verifications
    where phone = ${phone}
    limit 1
  `.catch(() => []);
  const isForeignResident =
    foreignRows[0]?.nationality_type === "foreign" &&
    foreignRows[0]?.verification_status === "approved";

  return evaluateOfficialIdPolicy({
    phone,
    role: resolvedRole,
    registeredAt,
    nowMs,
    status: "approved",
    teamAllowed: true,
    isForeignResident,
  });
}

export async function assertOfficialNationalIdAllowedServer(
  sql: Sql,
  phoneRaw: string,
  roleHint?: "customer" | "captain" | "owner",
  nowMs = Date.now(),
): Promise<OfficialIdStatusView> {
  return readOfficialIdStatusServer(sql, phoneRaw, roleHint, nowMs);
}

export async function hasCaptainOfficialIdOrTeamBypassServer(
  _sql: Sql,
  _phoneRaw: string,
  _nowMs = Date.now(),
): Promise<boolean> {
  return true;
}

export async function attachCaptainNationalIdDuringRegistrationServer(
  _sql: Sql,
  _input: {
    phone: string;
    deviceHash: string;
    nationalId?: string;
    nationalIdImagePath?: string;
    nowMs?: number;
  },
): Promise<{ masked: string }> {
  return { masked: "" };
}

async function verifyAuthenticatedOwnerOfPhone(
  phoneRaw: string,
  deviceKey: string,
): Promise<{ phone: string; role: "customer" | "captain" | "owner"; deviceHash: string }> {
  const clean = toIraqiPhone(phoneRaw);
  const { readActor, openCaptain, openCustomer, requireActor } = await import("@/lib/access.server");
  const session = await readActor().catch(() => null);
  const deviceHash = deviceKey ? createHash("sha256").update(deviceKey).digest("hex") : "";

  if (session?.phone && (!clean || session.phone === clean)) {
    return {
      phone: session.phone,
      role: session.role,
      deviceHash: session.deviceHash || deviceHash,
    };
  }
  if (!clean) throw new Error("يرجى تسجيل الدخول بحسابك أولاً.");
  if (!deviceKey) throw new Error("تعذر التحقق من جلسة جهازك.");

  try {
    const cust = await openCustomer(clean, deviceKey);
    return { phone: cust.phone, role: cust.role, deviceHash: cust.deviceHash };
  } catch {
    try {
      const cap = await openCaptain(clean, deviceKey);
      return { phone: cap.phone, role: cap.role, deviceHash: cap.deviceHash };
    } catch {
      const act = await requireActor(deviceKey, clean);
      return { phone: act.phone, role: act.role, deviceHash: act.deviceHash };
    }
  }
}

export async function readMyOfficialIdStatusServer(input: {
  phone: string;
  deviceKey: string;
}): Promise<OfficialIdStatusView> {
  const actor = await verifyAuthenticatedOwnerOfPhone(input.phone, input.deviceKey);
  const { getSql } = await import("@/lib/db");
  const sql = await getSql();
  return readOfficialIdStatusServer(sql, actor.phone, actor.role);
}

export async function submitMyOfficialNationalIdServer(_input: {
  phone: string;
  deviceKey: string;
  nationalId?: string;
  nationalIdImagePath?: string;
}): Promise<OfficialIdStatusView> {
  throw new Error("تم إيقاف نظام الرقم الوطني واستبداله بالرمز التعريفي التلقائي للمستخدم.");
}

export async function listOwnerOfficialIdsServer(): Promise<OwnerOfficialIdItem[]> {
  const { requireOwner } = await import("@/lib/owner-guard.server");
  await requireOwner("official-ids");
  return [];
}

export async function decideOwnerOfficialIdServer(_input: {
  phone: string;
  action: "allow_team" | "revoke_team" | "approve" | "reject";
  note?: string;
}): Promise<{ ok: true }> {
  const { requireOwner } = await import("@/lib/owner-guard.server");
  await requireOwner("official-ids");
  return { ok: true as const };
}
