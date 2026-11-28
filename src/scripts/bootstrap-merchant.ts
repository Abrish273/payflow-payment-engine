
import { prisma } from "../infrastructure/database/prisma";
import { generateApiKey } from "../modules/api-keys/api-key.utils";

async function bootstrap() {
  const email = "demo@payflow.dev";
  const name = "PayFlow Demo Merchant";

  let merchant = await prisma.merchant.findUnique({
    where: { email },
  });

  if (!merchant) {
    merchant = await prisma.merchant.create({
      data: { name, email },
    });
  }

  const existingKey = await prisma.apiKey.findFirst({
    where: {
      merchantId: merchant.id,
      name: "Initial Test Key",
      revokedAt: null,
    },
  });

  if (existingKey) {
    console.log("Merchant already bootstrapped.");
    console.log("Existing API key cannot be displayed again.");
    return;
  }

  const generated = generateApiKey("TEST");

  await prisma.apiKey.create({
    data: {
      merchantId: merchant.id,
      name: "Initial Test Key",
      keyPrefix: generated.keyPrefix,
      keyHash: generated.keyHash,
      environment: generated.environment,
    },
  });

  console.log("Merchant created/verified:");
  console.log(`ID: ${merchant.id}`);
  console.log(`Name: ${merchant.name}`);
  console.log(`Email: ${merchant.email}`);
  console.log("");
  console.log("INITIAL TEST API KEY (save it securely):");
  console.log(generated.rawKey);
}

bootstrap()
  .catch((error) => {
    console.error("Bootstrap failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
