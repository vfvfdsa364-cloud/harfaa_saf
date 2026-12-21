import { randomUUID } from "node:crypto";
import { MIN_USER_WITHDRAW, spendableBalance, userWithdrawDecision, userWithdrawNote, type UserPayoutMethod } from "@/lib/user-payout";

type Sql = Awaited<ReturnType<typeof import("@/lib/db").getSql>>;

type Request = {
  phone: string;
  wallet: string;
  method: UserPayoutMethod;
  clientKey: string;
  deviceKey: string;
  amount: number;
};

async function roleOf(sql: Sql, phone: string) {
  const rows = await sql<{ role: string }>`select role from members where phone = ${phone} limit 1`;
  return rows[0]?.role ?? "";
}

export async function withdrawOwnBalance(data: Request) {
  const wallet = data.wallet.replace(/\s/g, "");
  if (!/^07\d{9}$/.test(wallet)) throw new Error("أدخل رقم محفظة استلام صحيح يبدأ بـ 07. لا يُستخدم رقم الهاتف تلقائياً.");
  if (wallet === data.phone.replace(/\s/g, "")) throw new Error("رقم محفظة السحب يجب أن يُكتب صراحة، ولا يُؤخذ من رقم هاتف الكابتن.");
  if (!Number.isFinite(data.amount) || data.amount <= 0) throw new Error("مبلغ السحب يجب أن يكون أكبر من صفر.");
  const { getSql, withTransaction } = await import("@/lib/db");
  const sql = await getSql();
  const role = await roleOf(sql, data.phone);
  if (role === "customer") {
    const { verifyCustomerActor } = await import("@/lib/customer-wallet.server");
    const actor = await verifyCustomerActor(data.phone, data.deviceKey);
    if (actor.phone !== data.phone) throw new Error("هذه المحفظة لصاحب الحساب فقط.");
    return withTransaction((tx) => withdrawCustomer(tx, data));
  }
  if (role !== "captain" && role !== "owner") throw new Error("سجّل دخولك أولاً");
  const { openCaptain } = await import("@/lib/access.server");
  const actor = await openCaptain(data.phone, data.deviceKey);
  if (actor.phone !== data.phone || (actor.role !== "captain" && actor.role !== "owner")) {
    throw new Error("هذه المحفظة لصاحب الحساب فقط.");
  }
  return withTransaction((tx) => withdrawCaptain(tx, data));
}

async function ensurePayoutRequests(sql: Sql) {
  await sql`
    create table if not exists payout_requests (
      id text primary key,
      phone text not null,
      role text not null,
      amount integer not null,
      method text not null,
      wallet text not null,
      status text not null,
      note text not null default '',
      created_at bigint not null,
      decided_at bigint not null default 0
    )
  `;
}

async function queuePayout(sql: Sql, data: Request, role: "customer" | "captain") {
  await ensurePayoutRequests(sql);
  const id = `user-${data.clientKey}`;
  const existing = await sql<{ id: string; status: string }>`select id, status from payout_requests where id = ${id} limit 1`;
  if (existing[0]) return { ok: true as const, duplicate: true as const, status: existing[0].status };
  const now = Date.now();
  await sql`
    insert into payout_requests (id, phone, role, amount, method, wallet, status, note, created_at)
    values (${id}, ${data.phone}, ${role}, ${data.amount}, ${data.method}, ${data.wallet}, ${"PENDING"}, ${userWithdrawNote(data.method)}, ${now})
  `;
  return { ok: true as const, duplicate: false as const, status: "PENDING" as const };
}

async function withdrawCustomer(sql: Sql, data: Request) {
  const { ensureFinanceTables } = await import("@/lib/customer-wallet.server");
  await ensureFinanceTables(sql);
  await sql`alter table customer_wallet add column if not exists pending integer not null default 0`;
  await ensurePayoutRequests(sql);
  const id = `user-${data.clientKey}`;
  const existing = await sql<{ id: string; status: string }>`select id, status from payout_requests where id = ${id} limit 1`;
  await sql`select phone from customer_wallet where phone = ${data.phone} for update`;
  const rows = await sql<{ balance: number; pending: number }>`select balance, pending from customer_wallet where phone = ${data.phone} limit 1`;
  if (!rows[0]) throw new Error("لا يوجد رصيد لهذا الحساب.");
  const pending = Number(rows[0].pending) || 0;
  const balance = Number(rows[0].balance) || 0;
  if (existing[0]) return { ok: true as const, duplicate: true as const, status: existing[0].status, spendable: spendableBalance(balance, pending), balance, pending };
  const decision = userWithdrawDecision(spendableBalance(balance, pending), data.amount);
  if (!decision.ok) {
    throw new Error(
      decision.reason === "over"
        ? "المبلغ أكبر من رصيدك القابل للسحب."
        : decision.reason === "zero"
          ? "مبلغ السحب يجب أن يكون أكبر من صفر."
          : `الحد الأدنى للسحب ${MIN_USER_WITHDRAW} دينار.`,
    );
  }
  const now = Date.now();
  const held = await sql<{ balance: number; pending: number }>`
    update customer_wallet
    set pending = pending + ${decision.amount}, updated_at = ${now}
    where phone = ${data.phone} and balance - pending >= ${decision.amount}
    returning balance, pending
  `;
  if (!held[0]) throw new Error("المبلغ أكبر من رصيدك القابل للسحب.");
  await queuePayout(sql, data, "customer");
  return { ok: true as const, duplicate: false as const, status: "PENDING" as const, spendable: spendableBalance(Number(held[0].balance), Number(held[0].pending)), balance: Number(held[0].balance), pending: Number(held[0].pending) };
}

async function withdrawCaptain(sql: Sql, data: Request) {
  await sql`alter table captain_wallet add column if not exists pending integer not null default 0`;
  await ensurePayoutRequests(sql);
  const id = `user-${data.clientKey}`;
  const existing = await sql<{ id: string; status: string }>`select id, status from payout_requests where id = ${id} limit 1`;
  await sql`select phone from captain_wallet where phone = ${data.phone} for update`;
  const rows = await sql<{ balance: number; pending: number }>`
    select balance, pending from captain_wallet where phone = ${data.phone} limit 1
  `;
  if (!rows[0]) throw new Error("لا يوجد رصيد لهذا الحساب.");
  const pending = Number(rows[0].pending) || 0;
  const balance = Number(rows[0].balance) || 0;
  if (existing[0]) return { ok: true as const, duplicate: true as const, status: existing[0].status, spendable: spendableBalance(balance, pending), balance, pending };
  const decision = userWithdrawDecision(spendableBalance(balance, pending), data.amount);
  if (!decision.ok) {
    throw new Error(
      decision.reason === "over"
        ? "المبلغ أكبر من رصيدك القابل للسحب."
        : decision.reason === "zero"
          ? "مبلغ السحب يجب أن يكون أكبر من صفر."
          : `الحد الأدنى للسحب ${MIN_USER_WITHDRAW} دينار.`,
    );
  }
  const now = Date.now();
  const held = await sql<{ balance: number; pending: number }>`
    update captain_wallet
    set pending = pending + ${decision.amount}, updated_at = ${now}
    where phone = ${data.phone} and balance - pending >= ${decision.amount}
    returning balance, pending
  `;
  if (!held[0]) throw new Error("المبلغ أكبر من رصيدك القابل للسحب.");
  await queuePayout(sql, data, "captain");
  return {
    ok: true as const,
    duplicate: false as const,
    status: "PENDING" as const,
    spendable: spendableBalance(Number(held[0].balance), Number(held[0].pending)),
    balance: Number(held[0].balance),
    pending: Number(held[0].pending),
  };
}

export async function listPayoutRequests() {
  const { requireOwner } = await import("@/lib/owner-guard.server");
  const sql = await requireOwner("payouts");
  await ensurePayoutRequests(sql);
  const rows = await sql<{ id: string; phone: string; role: string; amount: number; method: string; wallet: string; status: string; created_at: number }>`
    select id, phone, role, amount, method, wallet, status, created_at
    from payout_requests
    order by created_at desc
    limit 40
  `;
  return rows.map((row) => ({
    id: row.id,
    phone: row.phone,
    role: row.role,
    amount: Number(row.amount),
    method: row.method,
    wallet: row.wallet,
    status: row.status,
    createdAt: Number(row.created_at),
  }));
}

export async function decidePayoutRequest(id: string, approve: boolean) {
  const { requireOwner } = await import("@/lib/owner-guard.server");
  const { withTransaction } = await import("@/lib/db");
  await requireOwner("payouts");
  return withTransaction(async (sql) => {
    await ensurePayoutRequests(sql);
    const rows = await sql<{ id: string; phone: string; role: string; amount: number; method: string; wallet: string; status: string }>`
      select id, phone, role, amount, method, wallet, status from payout_requests where id = ${id} limit 1
    `;
    const row = rows[0];
    if (!row || row.status !== "PENDING") throw new Error("طلب السحب ليس بانتظار الموافقة.");
    const now = Date.now();
    const amount = Number(row.amount);
    if (!approve) {
      const rejected = await sql<{ id: string }>`
        update payout_requests set status = ${"REJECTED"}, decided_at = ${now} where id = ${row.id} and status = ${"PENDING"} returning id
      `;
      if (!rejected[0]) throw new Error("طلب السحب تغيّر.");
      if (row.role === "customer") {
        await sql`update customer_wallet set pending = greatest(0, pending - ${amount}), updated_at = ${now} where phone = ${row.phone}`;
      } else {
        await sql`update captain_wallet set pending = greatest(0, pending - ${amount}), updated_at = ${now} where phone = ${row.phone}`;
      }
      return { ok: true as const, status: "REJECTED" as const };
    }
    if (row.role === "customer") {
      const taken = await sql<{ balance: number }>`
        update customer_wallet
        set balance = balance - ${amount}, pending = greatest(0, pending - ${amount}), updated_at = ${now}
        where phone = ${row.phone} and balance >= ${amount} and pending >= ${amount}
        returning balance
      `;
      if (!taken[0]) throw new Error("الرصيد لم يعد يكفي لتنفيذ السحب.");
      await sql`
        insert into customer_wallet_tx (id, phone, amount, kind, counter_phone, job_id, reference, note, created_at)
        values (${`ctx-${randomUUID().slice(0, 16)}`}, ${row.phone}, ${-amount}, ${"WITHDRAW"}, ${row.wallet}, ${""}, ${row.id}, ${userWithdrawNote(row.method as UserPayoutMethod)}, ${now})
      `;
    } else {
      await sql`
        create table if not exists wallet_logs (
          id text primary key,
          phone text not null,
          amount integer not null,
          kind text not null,
          reference text not null unique,
          created_at bigint not null
        )
      `;
      await sql`alter table wallet_logs add column if not exists note text not null default ''`;
      await sql`alter table wallet_logs add column if not exists wallet text not null default ''`;
      const taken = await sql<{ balance: number }>`
        update captain_wallet
        set balance = balance - ${amount}, pending = greatest(0, pending - ${amount}), updated_at = ${now}
        where phone = ${row.phone} and balance >= ${amount} and pending >= ${amount}
        returning balance
      `;
      if (!taken[0]) throw new Error("الرصيد لم يعد يكفي لتنفيذ السحب.");
      await sql`
        insert into wallet_logs (id, phone, amount, kind, reference, created_at, note, wallet)
        values (${row.id}, ${row.phone}, ${amount}, ${"USER_WITHDRAW"}, ${row.id}, ${now}, ${userWithdrawNote(row.method as UserPayoutMethod)}, ${row.wallet})
      `;
    }
    const approved = await sql<{ id: string }>`
      update payout_requests set status = ${"APPROVED"}, decided_at = ${now} where id = ${row.id} and status = ${"PENDING"} returning id
    `;
    if (!approved[0]) throw new Error("طلب السحب تغيّر.");
    return { ok: true as const, status: "APPROVED" as const };
  });
}
