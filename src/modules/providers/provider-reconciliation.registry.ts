import { PaymentProvider } from "../../generated/prisma/client";
import { MockProviderReconciliationAdapter } from "./mock-provider-reconciliation.adapter";
import type { ProviderReconciliationAdapter } from "./provider-reconciliation.types";

const mockReconciliationAdapter = new MockProviderReconciliationAdapter();

const adapters: Record<PaymentProvider, ProviderReconciliationAdapter> = {
  MOCK_TELEBIRR: mockReconciliationAdapter,
  MOCK_BANK: mockReconciliationAdapter,
  MOCK_CARD: mockReconciliationAdapter,
};

export const providerReconciliationRegistry = {
  get(provider: string): ProviderReconciliationAdapter {
    const adapter = adapters[provider as PaymentProvider];

    if (!adapter) {
      throw new Error(`Reconciliation adapter not registered for ${provider}`);
    }

    return adapter;
  },
};
