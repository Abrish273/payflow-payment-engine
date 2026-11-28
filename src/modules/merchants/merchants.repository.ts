
import { prisma } from "../../infrastructure/database/prisma";

export const merchantsRepository = {
  findById(id: string) {
    return prisma.merchant.findUnique({
      where: { id },
    });
  },

  findByEmail(email: string) {
    return prisma.merchant.findUnique({
      where: { email },
    });
  },

  create(data: {
    name: string;
    email: string;
  }) {
    return prisma.merchant.create({
      data: {
        name: data.name,
        email: data.email,
      },
    });
  },
};
