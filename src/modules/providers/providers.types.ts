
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

export interface ProviderCapabilities {
  supportedMethods: PaymentMethod[];
  supportedCurrencies: string[];
}

export interface ProviderInfo {
  name: PaymentProvider;
  displayName: string;
  capabilities: ProviderCapabilities;
}
