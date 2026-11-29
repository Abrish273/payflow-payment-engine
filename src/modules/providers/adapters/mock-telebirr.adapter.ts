
import { PaymentMethod, PaymentProvider } from "../../../generated/prisma/client";
import { prisma } from "../../../infrastructure/database/prisma";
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
    // Simulate provider processing and persist in the mock provider store.
    const providerReference = `TEL-${request.reference}`;

    await prisma.mockProviderTransaction.upsert({
      where: { paymentReference: request.reference },
      update: {
        providerReference,
        status: "SUCCEEDED",
        amountMinor: request.amountMinor,
        currency: request.currency,
      },
      create: {
        provider: PaymentProvider.MOCK_TELEBIRR,
        paymentReference: request.reference,
        providerReference,
        status: "SUCCEEDED",
        amountMinor: request.amountMinor,
        currency: request.currency,
        rawResponse: {
          reference: request.reference,
          providerReference,
          status: "SUCCEEDED",
        },
      },
    });

    return {
      status: "SUCCEEDED",
      providerReference,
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
