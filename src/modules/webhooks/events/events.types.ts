export type PayFlowEventType =
  | "payment.succeeded"
  | "payment.failed"
  | "payment.pending"
  | "refund.succeeded"
  | "refund.failed";

export interface PayFlowWebhookPayload {
  id: string;
  type: PayFlowEventType;
  createdAt: string;
  data: Record<string, unknown>;
}
