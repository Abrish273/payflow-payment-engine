import { timingSafeEqual } from "node:crypto";
import { NextFunction, Request, Response } from "express";
import { env } from "../../config/env";
import { AppError } from "../errors/app-error";

export function adminAuth(req: Request, _res: Response, next: NextFunction) {
  const authorization = req.headers.authorization;

  if (!authorization?.startsWith("Bearer ")) {
    throw new AppError(
      "Missing admin authorization token",
      401,
      "ADMIN_AUTH_REQUIRED",
    );
  }

  const token = authorization.slice(7).trim();
  const expected = Buffer.from(env.ADMIN_API_KEY);
  const actual = Buffer.from(token);

  if (
    expected.length !== actual.length ||
    !timingSafeEqual(expected, actual)
  ) {
    throw new AppError("Invalid admin token", 403, "ADMIN_FORBIDDEN");
  }

  const operatorHeader = req.header("X-Operator-Id")?.trim();
  req.admin = {
    operatorId: operatorHeader || "admin-operator",
    role: "SUPER_ADMIN",
  };

  next();
}
