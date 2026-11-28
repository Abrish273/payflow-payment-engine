
import { prisma } from "../../infrastructure/database/prisma";
import { AppError } from "../../common/errors/app-error";
import { generateApiKey, type ApiKeyEnvironment } from "./api-key.utils";

export const apiKeysService = {
  async create(
    merchantId: string,
    name: string,
    environment: ApiKeyEnvironment,
  ) {
    const generated = generateApiKey(environment);

    const apiKey = await prisma.apiKey.create({
      data: {
        merchantId,
        name,
        keyPrefix: generated.keyPrefix,
        keyHash: generated.keyHash,
        environment: generated.environment,
      },
    });

    // The raw key is returned only once.
    return {
      id: apiKey.id,
      name: apiKey.name,
      prefix: apiKey.keyPrefix,
      environment: apiKey.environment,
      createdAt: apiKey.createdAt,
      apiKey: generated.rawKey,
    };
  },

  async list(merchantId: string) {
    return prisma.apiKey.findMany({
      where: { merchantId },
      select: {
        id: true,
        name: true,
        keyPrefix: true,
        environment: true,
        createdAt: true,
        lastUsedAt: true,
        expiresAt: true,
        revokedAt: true,
      },
      orderBy: { createdAt: "desc" },
    });
  },

  async revoke(merchantId: string, keyId: string) {
    const key = await prisma.apiKey.findFirst({
      where: {
        id: keyId,
        merchantId,
      },
    });

    if (!key) {
      throw new AppError(
        "API key not found",
        404,
        "API_KEY_NOT_FOUND",
      );
    }

    if (key.revokedAt) {
      throw new AppError(
        "API key has already been revoked",
        409,
        "API_KEY_ALREADY_REVOKED",
      );
    }

    return prisma.apiKey.update({
      where: { id: key.id },
      data: {
        revokedAt: new Date(),
      },
      select: {
        id: true,
        name: true,
        keyPrefix: true,
        revokedAt: true,
      },
    });
  },
};
