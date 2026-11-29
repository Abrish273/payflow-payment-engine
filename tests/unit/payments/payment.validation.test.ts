import { describe, expect, it } from "vitest";
import { createPaymentSchema } from "../../../src/modules/payments/payments.validation";

describe("Create payment validation", () => {
  it("accepts a valid payment", () => {
    const result = createPaymentSchema.validate({
      amountMinor: 150000,
      currency: "ETB",
      paymentMethod: "MOBILE_MONEY",
      provider: "MOCK_TELEBIRR",
    });

    expect(result.error).toBeUndefined();
  });

  it("rejects zero amount", () => {
    const result = createPaymentSchema.validate({
      amountMinor: 0,
      currency: "ETB",
      paymentMethod: "MOBILE_MONEY",
      provider: "MOCK_TELEBIRR",
    });

    expect(result.error).toBeDefined();
  });

  it("rejects negative amount", () => {
    const result = createPaymentSchema.validate({
      amountMinor: -100,
      currency: "ETB",
      paymentMethod: "MOBILE_MONEY",
      provider: "MOCK_TELEBIRR",
    });

    expect(result.error).toBeDefined();
  });

  it("rejects invalid currency code", () => {
    const result = createPaymentSchema.validate({
      amountMinor: 1000,
      currency: "etb",
      paymentMethod: "MOBILE_MONEY",
      provider: "MOCK_TELEBIRR",
    });

    expect(result.error).toBeDefined();
  });
});
