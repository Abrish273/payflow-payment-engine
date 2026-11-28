
import { PaymentProvider } from "../../generated/prisma/client";
import { PaymentProviderAdapter } from "./providers.interface";

import { MockTelebirrAdapter } from "./adapters/mock-telebirr.adapter";
import { MockBankAdapter } from "./adapters/mock-bank.adapter";
import { MockCardAdapter } from "./adapters/mock-card.adapter";

const adapters: Record<PaymentProvider, PaymentProviderAdapter> = {
  MOCK_TELEBIRR: new MockTelebirrAdapter(),
  MOCK_BANK: new MockBankAdapter(),
  MOCK_CARD: new MockCardAdapter(),
};

export const providersRegistry = {
  get(provider: PaymentProvider): PaymentProviderAdapter {
    const adapter = adapters[provider];

    if (!adapter) {
      throw new Error(`Provider ${provider} is not registered`);
    }

    return adapter;
  },

  getAll(): PaymentProviderAdapter[] {
    return Object.values(adapters);
  },
};
