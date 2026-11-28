import dotenv from "dotenv";
import Joi from "joi";

dotenv.config();

export interface Env {
  NODE_ENV: "development" | "test" | "production";
  PORT: number;
  API_PREFIX: string;
  DATABASE_URL: string;
  REDIS_URL: string;
  LOG_LEVEL: "fatal" | "error" | "warn" | "info" | "debug" | "trace" | "silent";
}

export const envSchema = Joi.object<Env>({
  NODE_ENV: Joi.string()
    .valid("development", "test", "production")
    .default("development"),

  PORT: Joi.number().integer().min(1).max(65535).default(3000),

  API_PREFIX: Joi.string()
    .trim()
    .pattern(/^\/.*/, "leading slash")
    .default("/api/v1")
    .messages({
      "string.pattern.name": "API_PREFIX must start with '/'",
    }),

  DATABASE_URL: Joi.string()
    .trim()
    .uri({ scheme: ["postgresql", "postgres"] })
    .required()
    .messages({
      "any.required": "DATABASE_URL is required",
      "string.empty": "DATABASE_URL is required",
      "string.uriCustomScheme":
        "DATABASE_URL must be a valid PostgreSQL connection string",
    }),

  REDIS_URL: Joi.string()
    .trim()
    .uri({ scheme: ["redis", "rediss"] })
    .required()
    .messages({
      "any.required": "REDIS_URL is required",
      "string.empty": "REDIS_URL is required",
      "string.uriCustomScheme":
        "REDIS_URL must be a valid Redis connection string",
    }),

  LOG_LEVEL: Joi.string()
    .valid("fatal", "error", "warn", "info", "debug", "trace", "silent")
    .default("info"),
});

export function validateEnv(rawEnv: NodeJS.ProcessEnv = process.env): Env {
  const { error, value } = envSchema.validate(rawEnv, {
    abortEarly: false,
    stripUnknown: true,
    convert: true,
  });

  if (error) {
    const details = error.details.map((detail) => detail.message);
    console.error("Invalid environment configuration:", details);
    throw new Error(
      `Invalid environment configuration: ${details.join("; ")}`,
    );
  }

  return value;
}

function loadEnv(): Env {
  try {
    return validateEnv(process.env);
  } catch {
    process.exit(1);
  }
}

export const env = loadEnv();
