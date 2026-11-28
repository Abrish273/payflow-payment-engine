import { PaymentProvider } from "../../generated/prisma/client";
import { providersRegistry } from "./providers.registry";
import { ProviderRefundRequest } from "./providers.types";

export const providerRefundsService = {
  async initiate(
    provider: PaymentProvider,
    request: ProviderRefundRequest
  ) {
    const adapter = providersRegistry.get(provider);

    return adapter.initiateRefund(request);
  },
};
