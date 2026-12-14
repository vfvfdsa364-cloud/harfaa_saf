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

export function calculateDisputeEntitlements(_caseData: unknown) {
  return {
    customerShare: 0,
    captainShare: 0,
    refund: 0,
    payout: 0,
    captainDue: 0,
    customerRefund: 0,
    harfaaCommission: 0,
    executionMode: "standard",
    warnings: [] as string[],
  };
}
