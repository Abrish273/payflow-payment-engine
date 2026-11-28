
import { Router } from "express";

import { apiKeyAuth } from "../api-keys/api-key-auth.middleware";
import {
  getCurrentMerchant,
  getMerchantProfile,
} from "./merchants.controller";

import {
  createApiKey,
  listApiKeys,
  revokeApiKey,
} from "../api-keys/api-keys.controller";

export const merchantsRouter = Router();

// All routes require valid merchant API key.
merchantsRouter.use(apiKeyAuth);

merchantsRouter.get("/me", getCurrentMerchant);
merchantsRouter.get("/profile", getMerchantProfile);

// API key management.
merchantsRouter.post("/api-keys", createApiKey);
merchantsRouter.get("/api-keys", listApiKeys);
merchantsRouter.delete("/api-keys/:keyId", revokeApiKey);
