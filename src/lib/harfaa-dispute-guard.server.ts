import type { Sql } from "@/lib/db";

export async function logDisputeServer(_data: { orderId: string; reason: string; role: string }) {
  return { ok: true, timestamp: Date.now() };
}

export async function assertOrderParticipant(sql: Sql, orderId: string, actorPhone: string) {
  const cleanPhone = String(actorPhone ?? "").replace(/\s/g, "");
  if (!cleanPhone) throw new Error("رقم الهاتف غير صالح.");
  const rows = await sql<{ phone: string; owner_phone: string | null; payload: string }>`
    select phone, owner_phone, payload from live_jobs where id = ${orderId} limit 1
  `;
  const row = rows[0];
  if (!row) return { customerPhone: "", captainPhone: "" };
  let maker = "";
  try {
    const payload = JSON.parse(row.payload || "{}") as { makerId?: string };
    maker = String(payload.makerId ?? "").replace(/\s/g, "");
  } catch {
    maker = "";
  }
  const customerPhone = String(row.owner_phone || row.phone || "").replace(/\s/g, "");
  const participants = [row.phone, row.owner_phone ?? "", maker]
    .map((phone) => String(phone ?? "").replace(/\s/g, ""))
    .filter(Boolean);
  if (participants.length > 0 && !participants.includes(cleanPhone)) {
    throw new Error("غير مصرح لك بالوصول إلى نزاع هذا الطلب.");
  }
  return { customerPhone, captainPhone: maker };
}

export async function assertOrderCanCloseServer(tx: Sql, orderId: string) {
  const exists = await tx<{ name: string | null }>`select to_regclass('public.dispute_cases') as name`.catch(
    () => [],
  );
  if (!exists[0]?.name) return;
  const openDisputes = await tx<{ id: string }>`
    select id
    from dispute_cases
    where order_id = ${orderId}
      and blocks_order_closure = true
      and status not in ('RESOLVED', 'CLOSED', 'REJECTED')
    limit 1
  `;
  if (openDisputes.length > 0) {
    throw new Error("لا يمكن إغلاق الطلب لوجود نزاع مفتوح قيد المراجعة.");
  }
}

export async function attemptModifyLockedEvidenceServer(sql: Sql, evidenceId: string, actorPhone: string) {
  const rows = await sql<{ id: string; dispute_id: string; locked: boolean; approved_at: number }>`
    select id, dispute_id, locked, approved_at from dispute_evidence where id = ${evidenceId} limit 1
  `;
  const row = rows[0];
  if (!row) throw new Error("الدليل غير موجود.");
  if (row.locked || Number(row.approved_at) > 0) {
    await sql`
      insert into dispute_audit_log (id, dispute_id, actor_role, actor_phone, action, details, created_at)
      values (${`blk-${row.id}`}, ${row.dispute_id}, ${"customer"}, ${actorPhone}, ${"BLOCKED_EVIDENCE_MUTATION"}, ${"محاولة تعديل دليل محمي"}, ${Date.now()})
    `;
    throw new Error("هذه الأدلة محمية ولا يمكن تعديلها أو حذفها.");
  }
}
