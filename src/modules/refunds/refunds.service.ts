import { PaymentProvider } from "../../generated/prisma/client";
import { refundsRepository } from "./refunds.repository";
import { providerRefundsService } from "../providers/providers.refunds.service";
import { CreateRefundInput, ListRefundsInput } from "./refunds.validation";
import { AppError } from "../../common/errors/app-error";

export const refundsService = {
  async create(
    merchantId: string,
    paymentId: string,
    input: CreateRefundInput
  ) {
    const reservation = await refundsRepository.reserveRefund({
      paymentId,
      merchantId,
      amountMinor: BigInt(input.amountMinor),
      reason: input.reason,
    });

    const { refund, attempt, payment } = reservation;

    try {
      const result = await providerRefundsService.initiate(
        payment.provider as PaymentProvider,
        {
          refundId: refund.id,
          refundReference: refund.reference,
          paymentId: payment.id,
          providerPaymentReference: payment.reference,
          amountMinor: refund.amountMinor,
          currency: refund.currency,
          reason: refund.reason,
        }
      );

      return await refundsRepository.finalizeRefund({
        refundId: refund.id,
        attemptId: attempt.id,
        status: result.status,
        providerReference: result.providerReference,
        errorCode: result.errorCode,
        errorMessage: result.errorMessage,
      });
    } catch (_error) {
      // A thrown error may mean the provider outcome is unknown.
      // Do not release the reserved amount or mark it failed blindly.
      await refundsRepository.finalizeRefund({
        refundId: refund.id,
        attemptId: attempt.id,
        status: "PENDING",
        errorCode: "PROVIDER_OUTCOME_UNKNOWN",
        errorMessage: "Refund outcome requires reconciliation",
      });

      throw new AppError(
        "Refund outcome is being verified",
        503,
        "REFUND_OUTCOME_UNKNOWN"
      );
    }
  },

  async getById(refundId: string, merchantId: string) {
    const refund = await refundsRepository.findById(
      refundId,
      merchantId
    );

    if (!refund) {
      throw new AppError(
        "Refund not found",
        404,
        "REFUND_NOT_FOUND"
      );
    }

    return refund;
  },

  async getByReference(reference: string, merchantId: string) {
    const refund = await refundsRepository.findByReference(
      reference,
      merchantId
    );

    if (!refund) {
      throw new AppError(
        "Refund not found",
        404,
        "REFUND_NOT_FOUND"
      );
    }

    return refund;
  },

  async list(merchantId: string, filters: ListRefundsInput) {
    const [data, total] = await refundsRepository.list({
      merchantId,
      ...filters,
    });

    return {
      data,
      pagination: {
        page: filters.page,
        limit: filters.limit,
        total,
        totalPages: Math.ceil(total / filters.limit),
      },
    };
  },
};
