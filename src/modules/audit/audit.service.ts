import { Prisma } from "../../generated/prisma/client";
import { prisma } from "../../infrastructure/database/prisma";

export interface AuditInput {
  actorId?: string;
  actorType: "ADMIN" | "MERCHANT" | "SYSTEM";
  action: string;
  resourceType: string;
  resourceId: string;
  requestId?: string;
  ipAddress?: string;
  metadata?: Record<string, unknown>;
}

export const auditService = {
  async record(input: AuditInput) {
    return prisma.auditLog.create({
      data: {
        actorId: input.actorId,
        actorType: input.actorType,
        action: input.action,
        resourceType: input.resourceType,
        resourceId: input.resourceId,
        requestId: input.requestId,
        ipAddress: input.ipAddress,
        metadata: input.metadata as Prisma.InputJsonValue | undefined,
      },
    });
  },
};
