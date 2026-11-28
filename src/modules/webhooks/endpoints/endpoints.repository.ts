import { prisma } from "../../../infrastructure/database/prisma";

export const webhookEndpointsRepository = {
  create(data: {
    merchantId: string;
    url: string;
    description?: string;
    secret: string;
    subscribedEvents: string[];
  }) {
    return prisma.webhookEndpoint.create({
      data,
    });
  },

  findByMerchant(merchantId: string) {
    return prisma.webhookEndpoint.findMany({
      where: { merchantId },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        url: true,
        description: true,
        subscribedEvents: true,
        status: true,
        createdAt: true,
        updatedAt: true,
      },
    });
  },

  findById(merchantId: string, id: string) {
    return prisma.webhookEndpoint.findFirst({
      where: { id, merchantId },
      select: {
        id: true,
        url: true,
        description: true,
        subscribedEvents: true,
        status: true,
        createdAt: true,
        updatedAt: true,
      },
    });
  },

  update(
    merchantId: string,
    id: string,
    data: {
      url?: string;
      description?: string;
      subscribedEvents?: string[];
      status?: "ACTIVE" | "DISABLED";
    },
  ) {
    return prisma.webhookEndpoint.updateMany({
      where: { id, merchantId },
      data,
    });
  },

  delete(merchantId: string, id: string) {
    return prisma.webhookEndpoint.deleteMany({
      where: { id, merchantId },
    });
  },
};
