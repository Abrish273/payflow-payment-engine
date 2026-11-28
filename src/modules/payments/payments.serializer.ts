
function serializeAttempt(attempt: any) {
  return {
    ...attempt,
  };
}

export function serializePayment(payment: any) {
  return {
    ...payment,
    amountMinor: Number(payment.amountMinor),
    refundedAmountMinor: Number(payment.refundedAmountMinor),
    reservedRefundMinor: Number(payment.reservedRefundMinor),
    attempts: payment.attempts?.map(serializeAttempt),
  };
}
