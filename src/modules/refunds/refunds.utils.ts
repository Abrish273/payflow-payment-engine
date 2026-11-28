
import { randomBytes } from "node:crypto";

export function generateRefundReference(): string {
  return `RF-${randomBytes(8).toString("hex").toUpperCase()}`;
}
