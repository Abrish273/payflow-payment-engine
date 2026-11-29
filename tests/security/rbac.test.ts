import { describe, expect, it, vi } from "vitest";
import { Request, Response } from "express";
import { requireRole } from "../../src/common/middleware/require-role.middleware";

describe("RBAC requireRole middleware", () => {
  it("rejects unauthenticated requests with 401", () => {
    const middleware = requireRole("SUPER_ADMIN", "OPERATIONS");
    const req = {} as Request;
    const res = {} as Response;
    const next = vi.fn();

    expect(() => middleware(req, res, next)).toThrow(/Authentication required/i);
    expect(next).not.toHaveBeenCalled();
  });

  it("rejects unauthorized role with 403", () => {
    const middleware = requireRole("SUPER_ADMIN", "OPERATIONS");
    const req = {
      admin: { operatorId: "op-1", role: "SUPPORT" },
    } as Request;
    const res = {} as Response;
    const next = vi.fn();

    expect(() => middleware(req, res, next)).toThrow(/Insufficient permissions/i);
    expect(next).not.toHaveBeenCalled();
  });

  it("allows authorized role", () => {
    const middleware = requireRole("SUPER_ADMIN", "OPERATIONS");
    const req = {
      admin: { operatorId: "op-2", role: "OPERATIONS" },
    } as Request;
    const res = {} as Response;
    const next = vi.fn();

    middleware(req, res, next);
    expect(next).toHaveBeenCalledTimes(1);
  });
});
