import {
  ProviderPaymentRequest,
  ProviderPaymentResult,
  ProviderStatusCheckRequest,
  ProviderStatusCheckResult,
  ProviderRefundRequest,
  ProviderRefundResult,
  ProviderInfo,
} from "./providers.types";

export interface PaymentProviderAdapter {
  getInfo(): ProviderInfo;

  initiatePayment(
    request: ProviderPaymentRequest
  ): Promise<ProviderPaymentResult>;

  checkPaymentStatus?(
    request: ProviderStatusCheckRequest
  ): Promise<ProviderStatusCheckResult>;

  initiateRefund(
    request: ProviderRefundRequest
  ): Promise<ProviderRefundResult>;
}
