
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
    const providerReference = `CARD-${request.reference}`;

    await prisma.mockProviderTransaction.upsert({
      where: { paymentReference: request.reference },
      update: {
        providerReference,
        status: "SUCCEEDED",
        amountMinor: request.amountMinor,
        currency: request.currency,
      },
      create: {
        provider: PaymentProvider.MOCK_CARD,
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
      providerReference: `CARD-REF-${request.refundReference}`,
    };
  }
}
