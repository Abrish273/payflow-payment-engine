import { PaymentProvider, PaymentStatus } from "../../generated/prisma/client";

export interface ReconciliationCandidate {
  paymentId: string;
  merchantId: string;
  reference: string;
  amountMinor: bigint;
  currency: string;
  provider: PaymentProvider;
  status: PaymentStatus;
  updatedAt: Date;
  latestAttemptId?: string;
  latestAttemptStatus?: string;
  providerReference?: string | null;
}

export interface ReconciliationRecord {
  paymentId: string;
  outcome: "SUCCEEDED" | "FAILED" | "STILL_PENDING" | "ESCALATED";
  attempts: number;
  error?: string;
}

export interface ReconciliationRunSummary {
  scanned: number;
  resolved: number;
  stillPending: number;
  escalated: number;
  results: ReconciliationRecord[];
}
