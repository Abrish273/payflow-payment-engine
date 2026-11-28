
import { PaymentMethod, PaymentProvider } from "../../../generated/prisma/client";
import { PaymentProviderAdapter } from "../providers.interface";
import {
  ProviderPaymentRequest,
  ProviderPaymentResult,
  ProviderRefundRequest,
  ProviderRefundResult,
  ProviderInfo,
} from "../providers.types";

export class MockBankAdapter implements PaymentProviderAdapter {
  getInfo(): ProviderInfo {
    return {
      name: PaymentProvider.MOCK_BANK,
      displayName: "Mock Bank",
      capabilities: {
        supportedMethods: [PaymentMethod.BANK_TRANSFER],
        supportedCurrencies: ["ETB"],
      },
    };
  }

  async initiatePayment(
    request: ProviderPaymentRequest
  ): Promise<ProviderPaymentResult> {
    return {
      status: "SUCCEEDED",
      providerReference: `BNK-${request.reference}`,
    };
  }

  async initiateRefund(
    request: ProviderRefundRequest
  ): Promise<ProviderRefundResult> {
    return {
      status: "SUCCEEDED",
      providerReference: `BNK-REF-${request.refundReference}`,
    };
  }
}
