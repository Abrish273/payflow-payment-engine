import { Router } from "express";
import { adminAuth } from "../../common/middleware/admin-auth.middleware";
import { requireRole } from "../../common/middleware/require-role.middleware";
import { reconciliationController } from "./reconciliation.controller";

const router = Router();

router.use(adminAuth);

router.get(
  "/",
  requireRole("SUPER_ADMIN", "OPERATIONS", "SUPPORT"),
  reconciliationController.listCases,
);
router.get(
  "/summary",
  requireRole("SUPER_ADMIN", "OPERATIONS", "SUPPORT"),
  reconciliationController.summary,
);
router.get(
  "/:id",
  requireRole("SUPER_ADMIN", "OPERATIONS", "SUPPORT"),
  reconciliationController.getCaseById,
);
router.post(
  "/:id/run",
  requireRole("SUPER_ADMIN", "OPERATIONS"),
  reconciliationController.runInquiry,
);
router.post(
  "/:id/review",
  requireRole("SUPER_ADMIN", "OPERATIONS"),
  reconciliationController.manualReview,
);

export default router;
