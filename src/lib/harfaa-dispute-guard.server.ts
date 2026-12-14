import type { Sql } from "@/lib/db";

export async function logDisputeServer(_data: { orderId: string; reason: string; role: string }) {
  return { ok: true, timestamp: Date.now() };
}

export async function assertOrderParticipant(sql: Sql, orderId: string, actorPhone: string) {
  const cleanPhone = String(actorPhone ?? "").replace(/\s/g, "");
  if (!cleanPhone) throw new Error("رقم الهاتف غير صالح.");
  const rows = await sql<{ phone: string; owner_phone: string | null; maker_id: string | null }>`
    select phone, owner_phone, payload->>'makerId' as maker_id
    from live_jobs
    where id = ${orderId}
    limit 1
  `.catch(() => []);
  const row = rows[0];
  if (!row) return;
  const participants = [row.phone, row.owner_phone ?? "", row.maker_id ?? ""]
    .map((p) => String(p ?? "").replace(/\s/g, ""))
    .filter(Boolean);
  if (participants.length > 0 && !participants.includes(cleanPhone)) {
    throw new Error("غير مصرح لك بالوصول إلى نزاع هذا الطلب.");
  }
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
      and status in ('open', 'under_review', 'frozen')
    limit 1
  `.catch(() => []);
  if (openDisputes.length > 0) {
    throw new Error("لا يمكن إغلاق الطلب لوجود نزاع مفتوح قيد المراجعة.");
  }
}
