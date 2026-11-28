export function serializeRefund(refund: any) {
  return {
    ...refund,
    amountMinor: Number(refund.amountMinor),
  };
}
