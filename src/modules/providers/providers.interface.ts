
import {
  ProviderPaymentRequest,
  ProviderPaymentResult,
  ProviderInfo,
} from "./providers.types";

export interface PaymentProviderAdapter {
  getInfo(): ProviderInfo;

  initiatePayment(
    request: ProviderPaymentRequest
  ): Promise<ProviderPaymentResult>;
}
