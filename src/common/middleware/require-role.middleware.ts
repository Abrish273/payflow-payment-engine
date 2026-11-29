import { NextFunction, Request, Response } from "express";
import { AppError } from "../errors/app-error";

export type AdminRole = "SUPER_ADMIN" | "OPERATIONS" | "SUPPORT" | "DEVELOPER";

export function requireRole(...allowedRoles: AdminRole[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    const admin = req.admin;

    if (!admin) {
      throw new AppError(
        "Authentication required",
        401,
        "ADMIN_AUTH_REQUIRED",
      );
    }

    if (!allowedRoles.includes(admin.role)) {
      throw new AppError(
        "Insufficient permissions",
        403,
        "INSUFFICIENT_PERMISSIONS",
      );
    }

    next();
  };
}
