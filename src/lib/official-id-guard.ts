export const OFFICIAL_ID_GRACE_MS = 3 * 24 * 60 * 60 * 1000; // 3 days (72 hours)

export type OfficialIdRecordStatus = "pending" | "submitted" | "approved" | "rejected";

export type OfficialIdPhase =
  | "COMPLETED"
  | "TEAM_ALLOWED"
  | "GRACE_PERIOD"
  | "CAPTAIN_ID_REQUIRED"
  | "BLOCKED_EXPIRED"
  | "CUSTOMER_EXEMPT"
  | "FOREIGN_EXEMPT";

export type OfficialIdStatusView = {
  phone: string;
  role: "customer" | "captain" | "owner";
  phase: OfficialIdPhase;
  status: OfficialIdRecordStatus;
  teamAllowed: boolean;
  teamAllowedNote: string;
  rejectionReason: string;
  registeredAt: number;
  deadlineAt: number;
  remainingMs: number;
  remainingDays: number;
  remainingHours: number;
  canUseOrders: boolean;
  blocked: boolean;
  showWarning: boolean;
  warningTitle: string;
  warningBody: string;
  maskedNationalId: string;
  hasImage: boolean;
  submittedAt: number;
  reviewedAt: number;
};

export type EvaluateOfficialIdInput = {
  phone: string;
  role: "customer" | "captain" | "owner";
  registeredAt: number;
  nowMs?: number;
  status?: OfficialIdRecordStatus;
  hasNationalIdNumber?: boolean;
  hasNationalIdImage?: boolean;
  maskedNationalId?: string;
  teamAllowed?: boolean;
  teamAllowedNote?: string;
  rejectionReason?: string;
  submittedAt?: number;
  reviewedAt?: number;
  isForeignResident?: boolean;
  legacyCaptainApproved?: boolean;
};

export function formatGraceRemainingArabic(remainingMs: number): string {
  const safe = Math.max(0, remainingMs);
  if (safe === 0) return "انتهت المهلة";
  const totalHours = Math.max(1, Math.ceil(safe / (60 * 60 * 1000)));
  const days = Math.floor(totalHours / 24);
  const hours = totalHours % 24;
  if (days >= 2 && hours > 0) return `${days} أيام و ${hours} ساعة`;
  if (days >= 2) return `${days} أيام`;
  if (days === 1 && hours > 0) return `يوم واحد و ${hours} ساعة`;
  if (days === 1) return "يوم واحد";
  if (hours === 1) return "ساعة واحدة";
  if (hours === 2) return "ساعتان";
  if (hours <= 10) return `${hours} ساعات`;
  return `${hours} ساعة`;
}

export function evaluateOfficialIdPolicy(input: EvaluateOfficialIdInput): OfficialIdStatusView {
  const nowMs = Number.isFinite(input.nowMs) ? Number(input.nowMs) : Date.now();
  const registeredAt = Number(input.registeredAt) > 0 ? Number(input.registeredAt) : nowMs;
  const phase: OfficialIdPhase = input.isForeignResident
    ? "FOREIGN_EXEMPT"
    : input.role === "customer"
      ? "CUSTOMER_EXEMPT"
      : "COMPLETED";

  return {
    phone: input.phone,
    role: input.role,
    phase,
    status: "approved",
    teamAllowed: true,
    teamAllowedNote: "",
    rejectionReason: "",
    registeredAt,
    deadlineAt: registeredAt + OFFICIAL_ID_GRACE_MS,
    remainingMs: 0,
    remainingDays: 0,
    remainingHours: 0,
    canUseOrders: true,
    blocked: false,
    showWarning: false,
    warningTitle: "",
    warningBody: "",
    maskedNationalId: "",
    hasImage: false,
    submittedAt: Number(input.submittedAt ?? 0),
    reviewedAt: Number(input.reviewedAt ?? 0),
  };
}
