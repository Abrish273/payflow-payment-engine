import { prisma } from "../../infrastructure/database/prisma";
import type {
  ProviderPaymentStatus,
  ProviderReconciliationAdapter,
  ProviderStatusResult,
} from "./provider-reconciliation.types";

const ALLOWED_STATUSES = new Set<ProviderPaymentStatus>([
  "SUCCEEDED",
  "FAILED",
  "PENDING",
  "NOT_FOUND",
  "UNKNOWN",
]);

export class MockProviderReconciliationAdapter
  implements ProviderReconciliationAdapter
{
  async getPaymentStatus(input: {
    paymentReference: string;
    providerReference?: string;
  }): Promise<ProviderStatusResult> {
    const result = await prisma.mockProviderTransaction.findUnique({
      where: { paymentReference: input.paymentReference },
    });

    if (!result) {
      return { status: "NOT_FOUND" };
    }

    const status: ProviderPaymentStatus = ALLOWED_STATUSES.has(
      result.status as ProviderPaymentStatus,
    )
      ? (result.status as ProviderPaymentStatus)
      : "UNKNOWN";

    return {
      status,
      providerReference: result.providerReference,
      amountMinor: result.amountMinor,
      currency: result.currency,
      rawResponse: result.rawResponse ?? {
        reference: result.paymentReference,
        providerReference: result.providerReference,
        status: result.status,
      },
    };
  }
}
