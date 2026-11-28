
import { PaymentMethod, PaymentProvider } from "../../../generated/prisma/client";
import { PaymentProviderAdapter } from "../providers.interface";
import {
  ProviderPaymentRequest,
  ProviderPaymentResult,
  ProviderRefundRequest,
  ProviderRefundResult,
  ProviderInfo,
} from "../providers.types";

export class MockTelebirrAdapter implements PaymentProviderAdapter {
  getInfo(): ProviderInfo {
    return {
      name: PaymentProvider.MOCK_TELEBIRR,
      displayName: "Mock Telebirr",
      capabilities: {
        supportedMethods: [PaymentMethod.MOBILE_MONEY],
        supportedCurrencies: ["ETB"],
      },
    };
  }

  async initiatePayment(
    request: ProviderPaymentRequest
  ): Promise<ProviderPaymentResult> {
    // Simulate provider processing.
    // No real payment or external API call occurs.

    return {
      status: "SUCCEEDED",
      providerReference: `TEL-${request.reference}`,
    };
  }

  async initiateRefund(
    request: ProviderRefundRequest
  ): Promise<ProviderRefundResult> {
    return {
      status: "SUCCEEDED",
      providerReference: `TEL-REF-${request.refundReference}`,
    };
  }
}
