export const PAYMENT_PROCESSING_REQUESTED =
  "PAYMENT_PROCESSING_REQUESTED" as const;

export interface PaymentProcessingRequestedPayload {
  paymentId: string;
}
