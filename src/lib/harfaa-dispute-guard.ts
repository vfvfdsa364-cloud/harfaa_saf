export type DisputeStatus =
  | "NEW"
  | "UNDER_REVIEW"
  | "AWAITING_CUSTOMER"
  | "AWAITING_CAPTAIN"
  | "EVIDENCE_PENDING"
  | "AMICABLE_SETTLEMENT"
  | "CLOSED"
  | "APPEALED"
  | "resolved"
  | "rejected"
  | string;

export type DisputeCaseView = {
  id: string;
  orderId: string;
  caseNumber: string;
  status: DisputeStatus;
  reason: string;
  reasonLabel: string;
  summary: string;
  role: "customer" | "captain";
  openedBy: "customer" | "captain";
  customerPhone: string;
  captainPhone: string;
  tradeId: string;
  cityId: string;
  quote: number;
  agreedQuote: number;
  paidOnline?: boolean;
  paidOnlineAmount?: number;
  evidence: Array<any>;
  messages: Array<any>;
  appeals: Array<any>;
  orderStageSnapshot?: string;
  reasonCode?: string;
  settlementProposalNote?: string;
  settlementCaptainAmount?: number;
  settlementCustomerRefund?: number;
  settlementCommissionAmount?: number;
  attendanceFee?: number;
  approvedMaterialsCost?: number;
  materialsApprovedByCustomer?: boolean;
  completedWorkValue?: number;
  provenDefectValue?: number;
  claimedExtraAmount?: number;
  extraApprovedByCustomer?: boolean;
  adminNote?: string;
  createdAt: number;
  updatedAt: number;
};

export const TERMINAL_DISPUTE_STATUSES: {
  includes(status: string): boolean;
  has(status: string): boolean;
} = {
  includes: (s) => ["CLOSED", "resolved", "rejected"].includes(s),
  has: (s) => ["CLOSED", "resolved", "rejected"].includes(s),
};

export const DISPUTE_STATUS_META: Record<string, { label: string; cls: string; tone: string }> = {
  NEW: { label: "جديد", cls: "bg-[#C89612] text-white", tone: "bg-[#C89612]/15 text-[#8c6500]" },
  UNDER_REVIEW: { label: "قيد المراجعة", cls: "bg-[#123a66] text-white", tone: "bg-[#123a66]/15 text-[#123a66]" },
  AWAITING_CUSTOMER: { label: "بانتظار الزبون", cls: "bg-[#7a2c0c] text-white", tone: "bg-[#7a2c0c]/15 text-[#7a2c0c]" },
  AWAITING_CAPTAIN: { label: "بانتظار الكابتن", cls: "bg-[#7a2c0c] text-white", tone: "bg-[#7a2c0c]/15 text-[#7a2c0c]" },
  EVIDENCE_PENDING: { label: "بانتظار الأدلة", cls: "bg-[#7a2c0c] text-white", tone: "bg-[#7a2c0c]/15 text-[#7a2c0c]" },
  AMICABLE_SETTLEMENT: { label: "قيد التسوية", cls: "bg-[#146c36] text-white", tone: "bg-[#146c36]/15 text-[#146c36]" },
  CLOSED: { label: "مغلق", cls: "bg-[#146c36] text-white", tone: "bg-[#146c36]/15 text-[#146c36]" },
  APPEALED: { label: "مستأنف", cls: "bg-[#123a66] text-white", tone: "bg-[#123a66]/15 text-[#123a66]" },
  resolved: { label: "محسوم", cls: "bg-[#146c36] text-white", tone: "bg-[#146c36]/15 text-[#146c36]" },
  rejected: { label: "مرفوض", cls: "bg-[#9f1d1d] text-white", tone: "bg-[#9f1d1d]/15 text-[#9f1d1d]" },
};

export function calculateDisputeEntitlements(input: unknown) {
  const row = (input ?? {}) as {
    completedWorkValue?: number;
    provenDefectValue?: number;
    attendanceFee?: number;
    requestedMaterialsCost?: number;
    materialsApprovedByCustomer?: boolean;
    requestedExtraAmount?: number;
    extraApprovedByCustomer?: boolean;
    paidOnline?: boolean;
    paidOnlineAmount?: number;
    hasEvidence?: boolean;
    requireEvidenceForCompensation?: boolean;
    captainArrived?: boolean;
    customerCancelledAfterArrival?: boolean;
    decisionOutcome?: string;
  };
  const warnings: string[] = [];
  const requireEvidence = row.requireEvidenceForCompensation !== false;
  const blocked = requireEvidence && !row.hasEvidence;
  if (blocked) warnings.push("لا تعويض بلا دليل.");
  const completed = Math.max(0, Math.round(Number(row.completedWorkValue) || 0));
  const defectRaw = Math.max(0, Math.round(Number(row.provenDefectValue) || 0));
  const provenDefectDeduction = blocked ? 0 : Math.min(defectRaw, completed);
  const completedNet = Math.max(0, completed - provenDefectDeduction);
  const attendanceRequested = Math.max(0, Math.round(Number(row.attendanceFee) || 0));
  const attendanceDue =
    !blocked && row.captainArrived && (row.customerCancelledAfterArrival || completed <= 0) ? attendanceRequested : 0;
  const materialsRequested = Math.max(0, Math.round(Number(row.requestedMaterialsCost) || 0));
  const approvedMaterialsDue = !blocked && row.materialsApprovedByCustomer ? materialsRequested : 0;
  if (materialsRequested > 0 && !row.materialsApprovedByCustomer) warnings.push("لا تُحتسب المواد بلا موافقة الزبون.");
  const extraRequested = Math.max(0, Math.round(Number(row.requestedExtraAmount) || 0));
  const extraDue = !blocked && row.extraApprovedByCustomer ? extraRequested : 0;
  if (extraRequested > 0 && !row.extraApprovedByCustomer) warnings.push("لا تُحتسب الزيادة بلا موافقة الزبون.");
  const captainDue = completedNet + attendanceDue + approvedMaterialsDue + extraDue;
  const paid = Boolean(row.paidOnline);
  const paidAmount = Math.max(0, Math.round(Number(row.paidOnlineAmount) || 0));
  const customerRefund = paid ? Math.max(0, paidAmount - captainDue) : 0;
  const harfaaCommission = completedNet > 0 ? Math.round(completedNet * 0.1) : 0;
  const executionMode = row.decisionOutcome === "REJECTED" ? "NO_TRANSFER" : paid ? "WALLET_LEDGER" : "MANUAL_REVIEW";
  return {
    customerShare: customerRefund,
    captainShare: captainDue,
    refund: customerRefund,
    payout: captainDue,
    captainDue,
    customerRefund,
    harfaaCommission,
    executionMode,
    warnings,
    provenDefectDeduction,
    attendanceDue,
    completedWorkDue: completed,
    approvedMaterialsDue,
    extraDue,
  };
}

const CUSTOMER_REASONS = new Set(["QUALITY_ISSUE", "UNAGREED_CHARGE", "PROPERTY_DAMAGE", "CAPTAIN_LEFT_EARLY"]);
const CAPTAIN_REASONS = new Set(["CANCELLED_AFTER_ARRIVAL", "ATTENDANCE_NOT_PAID", "MATERIALS_NOT_REIMBURSED", "CUSTOMER_REFUSED_PAY"]);
const OPEN_DISPUTE_STATUSES = new Set([
  "NEW",
  "EVIDENCE_PENDING",
  "UNDER_REVIEW",
  "AMICABLE_SETTLEMENT",
  "AWAITING_CUSTOMER",
  "AWAITING_CAPTAIN",
  "ADMIN_DECISION",
  "APPEALED",
]);

export const DISPUTE_STATUSES = [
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
];

export function isValidReasonCode(role: string, code: string) {
  if (role === "customer") return CUSTOMER_REASONS.has(code);
  if (role === "captain") return CAPTAIN_REASONS.has(code);
  return false;
}

export function isDuplicateOpenDispute(rows: Array<{ status?: string }>, allowAfterClosed: boolean) {
  return rows.some((row) => {
    const status = String(row.status ?? "");
    if (OPEN_DISPUTE_STATUSES.has(status)) return true;
    if (!allowAfterClosed && ["CLOSED", "RESOLVED", "REJECTED", "resolved", "rejected"].includes(status)) return true;
    return false;
  });
}

export function canCloseOrderWithDisputes(
  rows: Array<{ status?: string; blocksOrderClosure?: boolean }>,
  policyBlocks: boolean,
) {
  if (!policyBlocks) return true;
  return !rows.some((row) => row.blocksOrderClosure === true && OPEN_DISPUTE_STATUSES.has(String(row.status ?? "")));
}

export function sanitizeDisputeForViewer<T extends {
  summary?: string;
  reason?: string;
  reasonLabel?: string;
  openedBy?: string;
  adminNote?: string;
  messages?: Array<{ visibility?: string }>;
  auditLogs?: unknown;
}>(row: T, role: string) {
  const messages = (row.messages ?? []).filter((item) => {
    const vis = item.visibility;
    if (role === "owner" || vis === "parties" || vis == null) return true;
    if (role === "customer" && vis === "customer_private") return true;
    if (role === "captain" && vis === "captain_private") return true;
    return false;
  });
  const hideStory = role !== "owner" && row.openedBy !== role;
  return {
    ...row,
    summary: hideStory ? `تصنيف النزاع: ${row.reasonLabel || row.reason || "نزاع"}` : row.summary,
    adminNote: role === "owner" ? row.adminNote : "",
    messages,
    auditLogs: role === "owner" ? row.auditLogs : undefined,
  };
}
