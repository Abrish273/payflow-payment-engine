
import { PaymentMethod, PaymentProvider } from "../../generated/prisma/client";

export interface ProviderPaymentRequest {
  paymentId: string;
  reference: string;
  amountMinor: bigint;
  currency: string;
  paymentMethod: PaymentMethod;
  customerId?: string | null;
  customerEmail?: string | null;
  description?: string | null;
}

export interface ProviderPaymentResult {
  status: "SUCCEEDED" | "FAILED" | "PENDING";
  providerReference?: string;
  errorCode?: string;
  errorMessage?: string;
}

export interface ProviderStatusCheckRequest {
  paymentId: string;
  reference: string;
  providerReference?: string | null;
}

export interface ProviderStatusCheckResult {
  status: "SUCCEEDED" | "FAILED" | "PENDING" | "UNKNOWN";
  providerReference?: string;
  errorCode?: string;
  errorMessage?: string;
}

export interface ProviderCapabilities {
  supportedMethods: PaymentMethod[];
  supportedCurrencies: string[];
}

export interface ProviderInfo {
  name: PaymentProvider;
  displayName: string;
  capabilities: ProviderCapabilities;
}


export interface ProviderRefundRequest {
  refundId: string;
  refundReference: string;
  paymentId: string;
  providerPaymentReference?: string | null;
  amountMinor: bigint;
  currency: string;
  reason?: string | null;
}

export interface ProviderRefundResult {
  status: "SUCCEEDED" | "FAILED" | "PENDING";
  providerReference?: string;
  errorCode?: string;
  errorMessage?: string;
}
