import crypto from "node:crypto";
import { Prisma } from "../../../generated/prisma/client";
import type { PayFlowEventType } from "./events.types";

export const webhookEventsService = {
  async createDeliveries(
    tx: Prisma.TransactionClient,
    merchantId: string,
    eventType: PayFlowEventType,
    payload: Record<string, unknown>,
  ) {
    const endpoints = await tx.webhookEndpoint.findMany({
      where: {
        merchantId,
        status: "ACTIVE",
        subscribedEvents: {
          has: eventType,
        },
      },
      select: { id: true },
    });

    const event = await tx.webhookEvent.create({
      data: {
        eventType,
        aggregateId: String(payload.id),
        payload: {
          id: crypto.randomUUID(),
          type: eventType,
          createdAt: new Date().toISOString(),
          data: payload,
        } as Prisma.InputJsonValue,
        deliveries: {
          create: endpoints.map((endpoint) => ({
            endpointId: endpoint.id,
          })),
        },
      },
      include: { deliveries: true },
    });

    return event;
  },
};
