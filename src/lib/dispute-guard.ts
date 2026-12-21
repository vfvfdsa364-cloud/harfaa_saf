import { createServerFn } from "@tanstack/react-start";
import { randomUUID } from "node:crypto";
import { calculateDisputeEntitlements } from "@/lib/harfaa-dispute-guard";

const STAGES = new Set([
  "NEW",
  "EVIDENCE_PENDING",
  "UNDER_REVIEW",
  "AMICABLE_SETTLEMENT",
  "AWAITING_CUSTOMER",
  "AWAITING_CAPTAIN",
  "ADMIN_DECISION",
  "RESOLVED",
  "REJECTED",
  "APPEALED",
  "CLOSED",
]);

function stageOf(value: string) {
  const raw = String(value ?? "").trim();
  if (raw === "resolved") return "RESOLVED";
  if (raw === "rejected") return "REJECTED";
  if (!STAGES.has(raw)) throw new Error("حالة النزاع غير معروفة.");
  return raw;
}

async function creditCaptainOnce(sql: { <T = Record<string, unknown>>(strings: TemplateStringsArray, ...values: unknown[]): Promise<T[]> }, phone: string, amount: number, reference: string, note: string) {
  const clean = phone.replace(/\s/g, "");
  const value = Math.max(0, Math.round(amount));
  if (!/^07\d{9}$/.test(clean) || value <= 0) return false;
  const now = Date.now();
  await sql`
    insert into captain_wallet (phone, balance, updated_at)
    values (${clean}, ${0}, ${now})
    on conflict (phone) do nothing
  `;
  const seen = await sql<{ id: string }>`select id from wallet_logs where reference = ${reference} limit 1`;
  if (seen[0]) return false;
  await sql`
    insert into wallet_logs (id, phone, amount, kind, reference, created_at, note)
    values (${`dsp-${randomUUID().slice(0, 12)}`}, ${clean}, ${value}, ${"DISPUTE"}, ${reference}, ${now}, ${note.slice(0, 160)})
  `;
  await sql`update captain_wallet set balance = balance + ${value}, updated_at = ${now} where phone = ${clean}`;
  return true;
}

async function creditCustomerOnce(sql: { <T = Record<string, unknown>>(strings: TemplateStringsArray, ...values: unknown[]): Promise<T[]> }, phone: string, amount: number, reference: string, note: string) {
  const clean = phone.replace(/\s/g, "");
  const value = Math.max(0, Math.round(amount));
  if (!/^07\d{9}$/.test(clean) || value <= 0) return false;
  const now = Date.now();
  await sql`
    insert into customer_wallet (phone, balance, updated_at)
    values (${clean}, ${0}, ${now})
    on conflict (phone) do nothing
  `;
  const seen = await sql<{ id: string }>`select id from customer_wallet_tx where reference = ${reference} limit 1`;
  if (seen[0]) return false;
  await sql`
    insert into customer_wallet_tx (id, phone, amount, kind, counter_phone, job_id, reference, note, created_at)
    values (${`dcr-${randomUUID().slice(0, 12)}`}, ${clean}, ${value}, ${"DISPUTE_REFUND"}, ${""}, ${""}, ${reference}, ${note.slice(0, 160)}, ${now})
  `;
  await sql`update customer_wallet set balance = balance + ${value}, updated_at = ${now} where phone = ${clean}`;
  return true;
}

async function audit(sql: { <T = Record<string, unknown>>(strings: TemplateStringsArray, ...values: unknown[]): Promise<T[]> }, disputeId: string, action: string, details: string) {
  await sql`
    insert into dispute_audit_log (id, dispute_id, actor_role, actor_phone, action, details, created_at)
    values (${`aud-${randomUUID().slice(0, 12)}`}, ${disputeId}, ${"owner"}, ${"owner"}, ${action}, ${details.slice(0, 400)}, ${Date.now()})
  `;
}

export const readOwnerDisputeCenter = createServerFn({ method: "POST" })
  .validator(() => ({}))
  .handler(async () => {
    const { requireOwner } = await import("@/lib/owner-guard.server");
    const sql = await requireOwner("disputes");
    const rows = await sql<{
      id: string;
      case_number: string;
      order_id: string;
      customer_phone: string;
      captain_phone: string;
      opened_by: string;
      reason_code: string;
      reason_label: string;
      summary: string;
      status: string;
      order_stage_snapshot: string;
      trade_id: string;
      city_id: string;
      agreed_quote: number;
      paid_online: boolean;
      paid_online_amount: number;
      settlement_proposal_note: string;
      settlement_captain_amount: number;
      settlement_customer_refund: number;
      settlement_commission_amount: number;
      attendance_fee: number;
      approved_materials_cost: number;
      materials_approved_by_customer: boolean;
      completed_work_value: number;
      proven_defect_value: number;
      claimed_extra_amount: number;
      extra_approved_by_customer: boolean;
      admin_note: string;
      final_captain_amount: number;
      final_customer_refund: number;
      created_at: number;
      updated_at: number;
    }>`
      select id, case_number, order_id, customer_phone, captain_phone, opened_by, reason_code, reason_label, summary, status,
        order_stage_snapshot, trade_id, city_id, agreed_quote, paid_online, paid_online_amount,
        settlement_proposal_note, settlement_captain_amount, settlement_customer_refund, settlement_commission_amount,
        attendance_fee, approved_materials_cost, materials_approved_by_customer, completed_work_value, proven_defect_value,
        claimed_extra_amount, extra_approved_by_customer, admin_note, final_captain_amount, final_customer_refund, created_at, updated_at
      from dispute_cases
      order by updated_at desc
      limit 80
    `.catch(() => []);
    const cases = rows.map((row) => ({
      id: row.id,
      orderId: row.order_id,
      caseNumber: row.case_number,
      status: row.status,
      reason: row.reason_label,
      reasonLabel: row.reason_label,
      summary: row.summary,
      role: row.opened_by === "captain" ? "captain" as const : "customer" as const,
      openedBy: row.opened_by === "captain" ? "captain" as const : "customer" as const,
      customerPhone: row.customer_phone,
      captainPhone: row.captain_phone,
      tradeId: row.trade_id,
      cityId: row.city_id,
      quote: Number(row.agreed_quote) || 0,
      agreedQuote: Number(row.agreed_quote) || 0,
      paidOnline: Boolean(row.paid_online),
      paidOnlineAmount: Number(row.paid_online_amount) || 0,
      evidence: [] as Array<{ id: string; title: string; submittedByRole: string; createdAt: number; description: string; dataUrl: string; mimeType: string; fileName: string }>,
      messages: [] as Array<{ id: string; senderRole: string; visibility: string; body: string }>,
      appeals: [] as Array<{ id: string; appellantRole: string; reason: string; status: string }>,
      orderStageSnapshot: row.order_stage_snapshot,
      reasonCode: row.reason_code,
      settlementProposalNote: row.settlement_proposal_note,
      settlementCaptainAmount: Number(row.settlement_captain_amount) || 0,
      settlementCustomerRefund: Number(row.settlement_customer_refund) || 0,
      settlementCommissionAmount: Number(row.settlement_commission_amount) || 0,
      attendanceFee: Number(row.attendance_fee) || 0,
      approvedMaterialsCost: Number(row.approved_materials_cost) || 0,
      materialsApprovedByCustomer: Boolean(row.materials_approved_by_customer),
      completedWorkValue: Number(row.completed_work_value) || 0,
      provenDefectValue: Number(row.proven_defect_value) || 0,
      claimedExtraAmount: Number(row.claimed_extra_amount) || 0,
      extraApprovedByCustomer: Boolean(row.extra_approved_by_customer),
      adminNote: row.admin_note,
      createdAt: Number(row.created_at) || 0,
      updatedAt: Number(row.updated_at) || 0,
    }));
    const evidence = await sql<{ id: string; dispute_id: string; title: string; submitted_by_role: string; created_at: number; description: string; data_url: string; mime_type: string; file_name: string }>`
      select id, dispute_id, title, submitted_by_role, created_at, description, data_url, mime_type, file_name
      from dispute_evidence order by created_at desc limit 80
    `.catch(() => []);
    for (const item of evidence) {
      const found = cases.find((row) => row.id === item.dispute_id);
      if (found) {
        found.evidence.push({
          id: item.id,
          title: item.title,
          submittedByRole: item.submitted_by_role,
          createdAt: Number(item.created_at) || 0,
          description: item.description || "",
          dataUrl: item.data_url || "",
          mimeType: item.mime_type || "",
          fileName: item.file_name || "",
        });
      }
    }
    const messageRows = await sql<{ id: string; dispute_id: string; sender_role: string; visibility: string; body: string }>`
      select id, dispute_id, sender_role, visibility, body from dispute_messages order by created_at desc limit 120
    `.catch(() => []);
    for (const item of messageRows) {
      const found = cases.find((row) => row.id === item.dispute_id);
      if (found) found.messages.push({ id: item.id, senderRole: item.sender_role, visibility: item.visibility, body: item.body });
    }
    const appealRows = await sql<{ id: string; dispute_id: string; appellant_role: string; reason: string; status: string }>`
      select id, dispute_id, appellant_role, reason, status from dispute_appeals order by created_at desc limit 40
    `.catch(() => []);
    for (const item of appealRows) {
      const found = cases.find((row) => row.id === item.dispute_id);
      if (found) found.appeals.push({ id: item.id, appellantRole: item.appellant_role, reason: item.reason, status: item.status });
    }
    const decisionRows = await sql<{ id: string; dispute_id: string; decision_type: string; reasoning: string; captain_due: number; customer_refund: number; harfaa_commission: number; execution_mode: string; created_at: number }>`
      select id, dispute_id, decision_type, reasoning, captain_due, customer_refund, harfaa_commission, execution_mode, created_at
      from dispute_decisions order by created_at desc limit 40
    `.catch(() => []);
    const decisions = decisionRows.map((row) => ({
      id: row.id,
      disputeId: row.dispute_id,
      caseNumber: cases.find((item) => item.id === row.dispute_id)?.caseNumber ?? "",
      decisionType: row.decision_type,
      reasoning: row.reasoning,
      captainDue: Number(row.captain_due) || 0,
      customerRefund: Number(row.customer_refund) || 0,
      harfaaCommission: Number(row.harfaa_commission) || 0,
      executionMode: row.execution_mode,
      createdAt: Number(row.created_at) || 0,
    }));
    const auditRows = await sql<{ id: string; dispute_id: string; actor_role: string; action: string; details: string; created_at: number }>`
      select id, dispute_id, actor_role, action, details, created_at from dispute_audit_log order by created_at desc limit 40
    `.catch(() => []);
    const auditTrail = auditRows.map((row) => ({
      id: row.id,
      disputeId: row.dispute_id,
      caseNumber: cases.find((item) => item.id === row.dispute_id)?.caseNumber ?? "",
      actorRole: row.actor_role,
      action: row.action,
      details: row.details,
      createdAt: Number(row.created_at) || 0,
    }));
    const policyRows = await sql<{
      block_order_closure_on_open_dispute: boolean;
      allow_duplicate_only_after_closed: boolean;
      require_evidence_for_compensation: boolean;
      auto_escalate_hours: number;
      require_owner_approval_for_payout: boolean;
    }>`
      select block_order_closure_on_open_dispute, allow_duplicate_only_after_closed, require_evidence_for_compensation,
        auto_escalate_hours, require_owner_approval_for_payout
      from dispute_policy_settings where id = 1 limit 1
    `.catch(() => []);
    const policy = policyRows[0];
    const open = cases.filter((row) => !["RESOLVED", "CLOSED", "REJECTED"].includes(String(row.status))).length;
    return {
      stats: {
        total: cases.length,
        open,
        resolved: cases.filter((row) => row.status === "RESOLVED" || row.status === "CLOSED").length,
        newCount: cases.filter((row) => row.status === "NEW").length,
        underReviewCount: cases.filter((row) => row.status === "UNDER_REVIEW").length,
        resolvedCount: cases.filter((row) => row.status === "RESOLVED" || row.status === "CLOSED").length,
        awaitingCustomerCount: cases.filter((row) => row.status === "AWAITING_CUSTOMER").length,
        awaitingCaptainCount: cases.filter((row) => row.status === "AWAITING_CAPTAIN").length,
        totalCaptainComp: cases.reduce((sum, row) => sum + (Number(rows.find((item) => item.id === row.id)?.final_captain_amount) || 0), 0),
        totalCustomerRefunds: cases.reduce((sum, row) => sum + (Number(rows.find((item) => item.id === row.id)?.final_customer_refund) || 0), 0),
      },
      cases,
      newCases: cases.filter((row) => row.status === "NEW"),
      reviewCases: cases.filter((row) => row.status === "UNDER_REVIEW" || row.status === "ADMIN_DECISION"),
      awaitCustomerCases: cases.filter((row) => row.status === "AWAITING_CUSTOMER"),
      awaitCaptainCases: cases.filter((row) => row.status === "AWAITING_CAPTAIN"),
      settlementCases: cases.filter((row) => row.status === "AMICABLE_SETTLEMENT"),
      resolvedCases: cases.filter((row) => row.status === "RESOLVED" || row.status === "CLOSED" || row.status === "REJECTED"),
      decisions,
      decisionsHistory: decisions,
      auditTrail,
      policy: {
        blockOrderClosureOnOpenDispute: policy?.block_order_closure_on_open_dispute !== false,
        allowDuplicateOnlyAfterClosed: policy?.allow_duplicate_only_after_closed !== false,
        requireEvidenceForCompensation: policy?.require_evidence_for_compensation !== false,
        requireOwnerApprovalForPayout: policy?.require_owner_approval_for_payout !== false,
        autoEscalateHours: Number(policy?.auto_escalate_hours) || 24,
        autoRefundLimit: 50000,
        maxReviewDays: 7,
      },
    };
  });

export const ownerUpdateDisputeStage = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const row = (input ?? {}) as { disputeId?: string; status?: string; note?: string; settlementProposalNote?: string; settlementCaptainAmount?: number; settlementCustomerRefund?: number; settlementCommissionAmount?: number };
    const disputeId = String(row.disputeId ?? "").slice(0, 80);
    if (disputeId.length < 4) throw new Error("القضية غير موجودة");
    return {
      disputeId,
      status: stageOf(String(row.status ?? "")),
      note: String(row.note ?? "").slice(0, 400),
      settlementProposalNote: String(row.settlementProposalNote ?? "").slice(0, 400),
      settlementCaptainAmount: Math.max(0, Math.round(Number(row.settlementCaptainAmount) || 0)),
      settlementCustomerRefund: Math.max(0, Math.round(Number(row.settlementCustomerRefund) || 0)),
      settlementCommissionAmount: Math.max(0, Math.round(Number(row.settlementCommissionAmount) || 0)),
    };
  })
  .handler(async ({ data }) => {
    const { requireOwner } = await import("@/lib/owner-guard.server");
    const sql = await requireOwner("disputes");
    const now = Date.now();
    const taken = await sql<{ id: string }>`
      update dispute_cases
      set status = ${data.status},
        settlement_proposal_note = case when ${data.settlementProposalNote} <> '' then ${data.settlementProposalNote} else settlement_proposal_note end,
        settlement_captain_amount = case when ${data.settlementCaptainAmount} > 0 then ${data.settlementCaptainAmount} else settlement_captain_amount end,
        settlement_customer_refund = case when ${data.settlementCustomerRefund} > 0 then ${data.settlementCustomerRefund} else settlement_customer_refund end,
        settlement_commission_amount = case when ${data.settlementCommissionAmount} > 0 then ${data.settlementCommissionAmount} else settlement_commission_amount end,
        updated_at = ${now}
      where id = ${data.disputeId}
      returning id
    `;
    if (!taken[0]) throw new Error("القضية غير موجودة");
    await audit(sql, data.disputeId, "STAGE", `${data.status} ${data.note}`.trim());
    return { ok: true as const, warnings: [] as string[] };
  });

export const ownerIssueDisputeDecision = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const row = (input ?? {}) as Record<string, unknown>;
    const disputeId = String(row.disputeId ?? "").slice(0, 80);
    const outcome = row.outcome === "REJECTED" ? "REJECTED" : "RESOLVED";
    const reasoning = String(row.reasoning ?? "").trim();
    if (disputeId.length < 4) throw new Error("القضية غير موجودة");
    if (reasoning.length < 5) throw new Error("اكتب سبب القرار.");
    return {
      disputeId,
      outcome,
      reasoning: reasoning.slice(0, 800),
      attendanceFee: Math.max(0, Math.round(Number(row.attendanceFee) || 0)),
      approvedMaterialsCost: Math.max(0, Math.round(Number(row.approvedMaterialsCost) || 0)),
      materialsApprovedByCustomer: Boolean(row.materialsApprovedByCustomer),
      completedWorkValue: Math.max(0, Math.round(Number(row.completedWorkValue) || 0)),
      provenDefectValue: Math.max(0, Math.round(Number(row.provenDefectValue) || 0)),
      extraAmount: Math.max(0, Math.round(Number(row.extraAmount) || 0)),
      extraApprovedByCustomer: Boolean(row.extraApprovedByCustomer),
      adminNote: String(row.adminNote ?? "").slice(0, 400),
    };
  })
  .handler(async ({ data }) => {
    const { requireOwner } = await import("@/lib/owner-guard.server");
    const { withTransaction } = await import("@/lib/db");
    await requireOwner("disputes");
    return withTransaction(async (sql) => {
      const rows = await sql<{
        id: string;
        order_id: string;
        status: string;
        customer_phone: string;
        captain_phone: string;
        agreed_quote: number;
        paid_online: boolean;
        paid_online_amount: number;
        order_stage_snapshot: string;
        reason_code: string;
      }>`
        select id, order_id, status, customer_phone, captain_phone, agreed_quote, paid_online, paid_online_amount, order_stage_snapshot, reason_code
        from dispute_cases where id = ${data.disputeId} limit 1
      `;
      const dispute = rows[0];
      if (!dispute) throw new Error("القضية غير موجودة");
      if (["RESOLVED", "CLOSED", "REJECTED"].includes(dispute.status)) throw new Error("القضية محسومة مسبقاً. لا يُعاد الدفع.");
      const evidence = await sql<{ id: string }>`select id from dispute_evidence where dispute_id = ${dispute.id} limit 1`;
      const calc = calculateDisputeEntitlements({
        agreedQuote: Number(dispute.agreed_quote) || 0,
        attendanceFee: data.attendanceFee,
        requestedMaterialsCost: data.approvedMaterialsCost,
        materialsApprovedByCustomer: data.materialsApprovedByCustomer,
        completedWorkValue: data.completedWorkValue,
        provenDefectValue: data.provenDefectValue,
        requestedExtraAmount: data.extraAmount,
        extraApprovedByCustomer: data.extraApprovedByCustomer,
        paidOnline: Boolean(dispute.paid_online),
        paidOnlineAmount: Number(dispute.paid_online_amount) || 0,
        hasEvidence: Boolean(evidence[0]),
        requireEvidenceForCompensation: true,
        captainArrived: ["arrived", "work", "pay"].includes(dispute.order_stage_snapshot) || dispute.reason_code === "CANCELLED_AFTER_ARRIVAL",
        customerCancelledAfterArrival: dispute.reason_code === "CANCELLED_AFTER_ARRIVAL",
        decisionOutcome: data.outcome === "REJECTED" ? "REJECTED" : "SETTLE",
      });
      const now = Date.now();
      const mode = data.outcome === "REJECTED" ? "NO_TRANSFER" : calc.executionMode;
      if (mode === "WALLET_LEDGER") {
        await sql`
          create table if not exists wallet_logs (
            id text primary key,
            phone text not null,
            amount integer not null,
            kind text not null,
            reference text not null unique,
            created_at bigint not null,
            note text not null default ''
          )
        `;
        await sql`alter table wallet_logs add column if not exists note text not null default ''`;
        if (calc.captainDue > 0) {
          await creditCaptainOnce(sql, dispute.captain_phone, calc.captainDue, `dispute-cap-${dispute.id}`, "تسوية نزاع للكابتن");
        }
        if (calc.customerRefund > 0) {
          await creditCustomerOnce(sql, dispute.customer_phone, calc.customerRefund, `dispute-cus-${dispute.id}`, "استرداد نزاع للزبون");
        }
      }
      await sql`
        insert into dispute_decisions (
          id, dispute_id, decision_type, decided_by, reasoning,
          attendance_fee, approved_materials_cost, completed_work_value, proven_defect_value,
          captain_due, customer_refund, harfaa_commission, execution_mode, executed_at, created_at
        ) values (
          ${`dec-${randomUUID().slice(0, 12)}`}, ${dispute.id}, ${"ADMIN_DECISION"}, ${"owner"}, ${data.reasoning},
          ${calc.attendanceDue}, ${calc.approvedMaterialsDue}, ${calc.completedWorkDue}, ${calc.provenDefectDeduction},
          ${calc.captainDue}, ${calc.customerRefund}, ${calc.harfaaCommission}, ${mode}, ${mode === "WALLET_LEDGER" ? now : 0}, ${now}
        )
      `;
      const payout = mode === "WALLET_LEDGER" ? "CREDITED_WALLET" : "MANUAL_REVIEW";
      await sql`
        insert into captain_compensation (
          id, dispute_id, order_id, captain_phone, attendance_fee, approved_materials_cost, completed_work_value,
          proven_defect_value, net_due, commission_due, payout_status, reference, created_at, settled_at
        ) values (
          ${`cmp-${dispute.id}`}, ${dispute.id}, ${dispute.order_id}, ${dispute.captain_phone}, ${calc.attendanceDue}, ${calc.approvedMaterialsDue},
          ${calc.completedWorkDue}, ${calc.provenDefectDeduction}, ${mode === "NO_TRANSFER" ? 0 : calc.captainDue}, ${calc.harfaaCommission},
          ${mode === "NO_TRANSFER" ? "NONE" : payout}, ${`dispute-cap-${dispute.id}`}, ${now}, ${mode === "WALLET_LEDGER" ? now : 0}
        )
        on conflict (dispute_id) do nothing
      `;
      await sql`
        insert into customer_refunds (id, dispute_id, order_id, customer_phone, amount, refund_status, reference, created_at, settled_at)
        values (
          ${`crf-${dispute.id}`}, ${dispute.id}, ${dispute.order_id}, ${dispute.customer_phone},
          ${mode === "NO_TRANSFER" ? 0 : calc.customerRefund}, ${mode === "NO_TRANSFER" ? "NONE" : payout},
          ${`dispute-cus-${dispute.id}`}, ${now}, ${mode === "WALLET_LEDGER" ? now : 0}
        )
        on conflict (dispute_id) do nothing
      `;
      await sql`
        update dispute_cases
        set status = ${data.outcome === "REJECTED" ? "REJECTED" : "RESOLVED"},
          blocks_order_closure = false,
          final_captain_amount = ${mode === "NO_TRANSFER" ? 0 : calc.captainDue},
          final_customer_refund = ${mode === "NO_TRANSFER" ? 0 : calc.customerRefund},
          final_commission_amount = ${calc.harfaaCommission},
          admin_note = ${data.adminNote},
          updated_at = ${now},
          closed_at = ${now}
        where id = ${dispute.id}
      `;
      await audit(sql, dispute.id, mode === "NO_TRANSFER" ? "REJECT" : "DECIDE", `${mode} كابتن ${calc.captainDue} زبون ${calc.customerRefund} عمولة ${calc.harfaaCommission}. ${data.reasoning}`);
      return { ok: true as const, warnings: calc.warnings };
    });
  });

export const ownerSaveDisputePolicy = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const row = (input ?? {}) as Record<string, unknown>;
    return {
      block: Boolean(row.blockOrderClosureOnOpenDispute),
      dup: Boolean(row.allowDuplicateOnlyAfterClosed),
      evidence: Boolean(row.requireEvidenceForCompensation),
      hours: Math.min(168, Math.max(1, Math.round(Number(row.autoEscalateHours) || 24))),
      ownerPay: Boolean(row.requireOwnerApprovalForPayout),
    };
  })
  .handler(async ({ data }) => {
    const { requireOwner } = await import("@/lib/owner-guard.server");
    const sql = await requireOwner("disputes");
    await sql`
      insert into dispute_policy_settings (
        id, block_order_closure_on_open_dispute, allow_duplicate_only_after_closed,
        require_evidence_for_compensation, auto_escalate_hours, require_owner_approval_for_payout, updated_at
      ) values (1, ${data.block}, ${data.dup}, ${data.evidence}, ${data.hours}, ${data.ownerPay}, ${Date.now()})
      on conflict (id) do update set
        block_order_closure_on_open_dispute = excluded.block_order_closure_on_open_dispute,
        allow_duplicate_only_after_closed = excluded.allow_duplicate_only_after_closed,
        require_evidence_for_compensation = excluded.require_evidence_for_compensation,
        auto_escalate_hours = excluded.auto_escalate_hours,
        require_owner_approval_for_payout = excluded.require_owner_approval_for_payout,
        updated_at = excluded.updated_at
    `;
    return { ok: true as const };
  });
