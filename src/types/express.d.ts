
import type { ApiKeyEnvironment } from "../modules/api-keys/api-key.utils";

declare global {
  namespace Express {
    interface Request {
      merchant?: {
        id: string;
        name: string;
        email: string;
        apiKeyId: string;
        environment: ApiKeyEnvironment;
      };
      admin?: {
        operatorId: string;
        role: "SUPER_ADMIN" | "OPERATIONS" | "SUPPORT" | "DEVELOPER";
      };
    }
  }
}

export {};
