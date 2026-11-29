export type ProviderPaymentStatus =
  | "SUCCEEDED"
  | "FAILED"
  | "PENDING"
  | "NOT_FOUND"
  | "UNKNOWN";

export interface ProviderStatusResult {
  status: ProviderPaymentStatus;
  providerReference?: string;
  amountMinor?: bigint;
  currency?: string;
  rawResponse?: unknown;
}

export interface ProviderReconciliationAdapter {
  getPaymentStatus(input: {
    paymentReference: string;
    providerReference?: string;
  }): Promise<ProviderStatusResult>;
}
