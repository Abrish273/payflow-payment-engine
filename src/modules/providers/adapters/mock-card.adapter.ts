
import { PaymentMethod, PaymentProvider } from "../../../generated/prisma/client";
import { PaymentProviderAdapter } from "../providers.interface";
import {
  ProviderPaymentRequest,
  ProviderPaymentResult,
  ProviderRefundRequest,
  ProviderRefundResult,
  ProviderInfo,
} from "../providers.types";

export class MockCardAdapter implements PaymentProviderAdapter {
  getInfo(): ProviderInfo {
    return {
      name: PaymentProvider.MOCK_CARD,
      displayName: "Mock Card Provider",
      capabilities: {
        supportedMethods: [PaymentMethod.CARD],
        supportedCurrencies: ["ETB", "USD"],
      },
    };
  }

  async initiatePayment(
    request: ProviderPaymentRequest
  ): Promise<ProviderPaymentResult> {
    return {
      status: "SUCCEEDED",
      providerReference: `CARD-${request.reference}`,
    };
  }

  async initiateRefund(
    request: ProviderRefundRequest
  ): Promise<ProviderRefundResult> {
    return {
      status: "SUCCEEDED",
      providerReference: `CARD-REF-${request.refundReference}`,
    };
  }
}
