export async function readOwnerDisputeCenter(_input?: unknown) {
  return {
    stats: {
      total: 0,
      open: 0,
      resolved: 0,
      newCount: 0,
      underReviewCount: 0,
      resolvedCount: 0,
      awaitingCustomerCount: 0,
      awaitingCaptainCount: 0,
      totalCaptainComp: 0,
      totalCustomerRefunds: 0,
    },
    cases: [] as Array<any>,
    newCases: [] as Array<any>,
    reviewCases: [] as Array<any>,
    awaitCustomerCases: [] as Array<any>,
    awaitCaptainCases: [] as Array<any>,
    settlementCases: [] as Array<any>,
    resolvedCases: [] as Array<any>,
    decisions: [] as Array<any>,
    decisionsHistory: [] as Array<any>,
    auditTrail: [] as Array<any>,
    policy: {
      blockOrderClosureOnOpenDispute: true,
      allowDuplicateOnlyAfterClosed: true,
      requireEvidenceForCompensation: true,
      requireOwnerApprovalForPayout: true,
      autoEscalateHours: 24,
      autoRefundLimit: 50000,
      maxReviewDays: 7,
    },
  };
}

export async function ownerUpdateDisputeStage(_input: unknown) {
  return { ok: true, warnings: [] as string[] };
}

export async function ownerIssueDisputeDecision(_input: unknown) {
  return { ok: true, warnings: [] as string[] };
}

export async function ownerSaveDisputePolicy(_input: unknown) {
  return { ok: true };
}
