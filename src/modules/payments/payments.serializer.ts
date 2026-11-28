
function serializeAttempt(attempt: any) {
  return {
    ...attempt,
  };
}

export function serializePayment(payment: any) {
  return {
    ...payment,
    amountMinor: Number(payment.amountMinor),
    attempts: payment.attempts?.map(serializeAttempt),
  };
}
