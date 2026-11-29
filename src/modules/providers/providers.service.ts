import { PaymentProvider } from "../../generated/prisma/client";
import { AppError } from "../../common/errors/app-error";
import { ProviderCircuitBreaker } from "./circuit-breaker";
import { providersRegistry } from "./providers.registry";
import {
  ProviderPaymentRequest,
  ProviderStatusCheckRequest,
  ProviderStatusCheckResult,
} from "./providers.types";
import {
  ListProvidersQuery,
  providerNameSchema,
  providerPaymentRequestSchema,
} from "./providers.validation";

const circuitBreakers = new Map<PaymentProvider, ProviderCircuitBreaker>();

function getCircuitBreaker(provider: PaymentProvider): ProviderCircuitBreaker {
  let breaker = circuitBreakers.get(provider);
  if (!breaker) {
    breaker = new ProviderCircuitBreaker(provider, {
      failureThreshold: 5,
      openDurationMs: 30_000,
      halfOpenMaxRequests: 2,
    });
    circuitBreakers.set(provider, breaker);
  }
  return breaker;
}

export const providersService = {
  getProviderInfo(filters?: ListProvidersQuery) {
    let providers = providersRegistry
      .getAll()
      .map((adapter) => adapter.getInfo());

    if (filters?.paymentMethod) {
      providers = providers.filter((info) =>
        info.capabilities.supportedMethods.includes(filters.paymentMethod!),
      );
    }

    if (filters?.currency) {
      providers = providers.filter((info) =>
        info.capabilities.supportedCurrencies.includes(filters.currency!),
      );
    }

    return providers;
  },

  async initiate(
    provider: PaymentProvider,
    request: ProviderPaymentRequest,
  ) {
    const { error: providerError } = providerNameSchema.validate(provider);
    if (providerError) {
      throw new AppError(
        providerError.message,
        400,
        "INVALID_PROVIDER",
      );
    }

    const { error: requestError } = providerPaymentRequestSchema.validate(
      request,
      { abortEarly: false },
    );
    if (requestError) {
      throw new AppError(
        requestError.details.map((detail) => detail.message).join("; "),
        400,
        "VALIDATION_ERROR",
      );
    }

    const adapter = providersRegistry.get(provider);
    const info = adapter.getInfo();

    if (
      !info.capabilities.supportedMethods.includes(request.paymentMethod)
    ) {
      throw new AppError(
        `${info.displayName} does not support ${request.paymentMethod}`,
        400,
        "UNSUPPORTED_PAYMENT_METHOD",
      );
    }

    if (!info.capabilities.supportedCurrencies.includes(request.currency)) {
      throw new AppError(
        `${info.displayName} does not support ${request.currency}`,
        400,
        "UNSUPPORTED_CURRENCY",
      );
    }

    const breaker = getCircuitBreaker(provider);
    return breaker.execute(() => adapter.initiatePayment(request));
  },

  async checkPaymentStatus(
    provider: PaymentProvider,
    request: ProviderStatusCheckRequest,
  ): Promise<ProviderStatusCheckResult> {
    const adapter = providersRegistry.get(provider);

    if (!adapter.checkPaymentStatus) {
      return {
        status: "UNKNOWN",
        errorCode: "STATUS_CHECK_NOT_SUPPORTED",
        errorMessage: `Provider ${provider} does not support status checks`,
      };
    }

    return adapter.checkPaymentStatus(request);
  },
};
